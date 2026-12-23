import type { Command } from '../types.js';
import { parseArgs } from '../../utils/args.js';
import { resolve } from '../../utils/path.js';
import { BOLD, BLUE, CYAN, RESET } from '../../utils/colors.js';
import { VFSError } from '../../kernel/vfs/index.js';
import { wallClock } from '../../utils/tz.js';

const spec = {
  long: { type: 'boolean' as const, short: 'l' },
  all: { type: 'boolean' as const, short: 'a' },
  one: { type: 'boolean' as const, short: '1' },
  human: { type: 'boolean' as const, short: 'h' },
  time: { type: 'boolean' as const, short: 't' },
  reverse: { type: 'boolean' as const, short: 'r' },
  directory: { type: 'boolean' as const, short: 'd' },
  almostAll: { type: 'boolean' as const, short: 'A' },
  classify: { type: 'boolean' as const, short: 'F' },
};

function formatMode(mode: number, type: string): string {
  const d = type === 'directory' ? 'd' : type === 'symlink' ? 'l' : '-';
  const perms = [
    (mode & 0o400) ? 'r' : '-',
    (mode & 0o200) ? 'w' : '-',
    (mode & 0o100) ? 'x' : '-',
    (mode & 0o040) ? 'r' : '-',
    (mode & 0o020) ? 'w' : '-',
    (mode & 0o010) ? 'x' : '-',
    (mode & 0o004) ? 'r' : '-',
    (mode & 0o002) ? 'w' : '-',
    (mode & 0o001) ? 'x' : '-',
  ].join('');
  return d + perms;
}

function formatDate(ts: number, now: number, tz: string | undefined): string {
  const d = wallClock(tz, ts);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const mon = months[d.getUTCMonth()];
  const day = String(d.getUTCDate()).padStart(2, ' ');
  // GNU ls: 半年より古いものは時刻の代わりに年
  if (Math.abs(now - ts) > 182 * 86_400_000) return `${mon} ${day}  ${d.getUTCFullYear()}`;
  const hour = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mon} ${day} ${hour}:${min}`;
}

interface LsEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink';
  size: number;
  mtime: number;
  mode: number;
  owner?: string;
  /** シンボリックリンクの指す先と、その先の種類 (無ければ dangling) */
  target?: string;
  targetType?: 'file' | 'directory' | 'dangling';
}

const DANGLING = '\x1b[40;31;01m';
/** classify: -F (ディレクトリに /、実行できるファイルに *、リンクに @) */
function displayName(entry: LsEntry, tty: boolean, classify = false): string {
  const mark = !classify ? '' : entry.type === 'directory' ? '/' : entry.type === 'symlink' ? '@' : entry.mode & 0o111 ? '*' : '';
  if (!tty) return entry.name + mark;
  if (entry.type === 'directory') return `${BOLD}${BLUE}${entry.name}${RESET}${mark}`;
  if (entry.type === 'symlink') return `${entry.targetType === 'dangling' ? DANGLING : BOLD + CYAN}${entry.name}${RESET}${mark}`;
  return entry.name + mark;
}

/** ls -l のリンクの「名前 -> 指す先」。指す先は、ディレクトリなら青、無ければ赤 */
function linkName(entry: LsEntry, tty: boolean, classify = false): string {
  if (entry.type !== 'symlink') return displayName(entry, tty, classify);
  const target = !tty ? entry.target : entry.targetType === 'directory' ? `${BOLD}${BLUE}${entry.target}${RESET}` : entry.targetType === 'dangling' ? `${DANGLING}${entry.target}${RESET}` : entry.target;
  return `${displayName(entry, tty)} -> ${target}`;
}

function withLink(entry: LsEntry, path: string, ctx: import('../types.js').CommandContext): LsEntry {
  if (entry.type !== 'symlink') return entry;
  let targetType: LsEntry['targetType'] = 'dangling';
  try {
    targetType = ctx.vfs.stat(path).type === 'directory' ? 'directory' : 'file';
  } catch {
    // 指す先が無い
  }
  return { ...entry, target: ctx.vfs.readlink(path), targetType };
}

/* ls -l (GNU と同じく、列の幅をそろえる。ディレクトリの大きさは 4096) */
function longLines(entries: LsEntry[], ctx: import('../types.js').CommandContext, human: boolean, classify: boolean): string {
  const user = ctx.env.USER || 'user';
  const now = Math.max(...entries.map((e) => e.mtime), 0);
  const size = (e: LsEntry) => {
    const n = e.type === 'directory' ? 4096 : e.size;
    if (!human || n < 1024) return String(n);
    const units = ['K', 'M', 'G'];
    let v = n;
    let u = -1;
    while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
    return (v < 10 ? Math.ceil(v * 10) / 10 : Math.ceil(v)).toString() + units[u];
  };
  const w = Math.max(...entries.map((e) => size(e).length));
  const ow = Math.max(...entries.map((e) => (e.owner ?? user).length));
  return entries
    .map((e) => `${formatMode(e.mode, e.type)} ${e.type === 'directory' ? 2 : 1} ${(e.owner ?? user).padEnd(ow)} ${(e.owner ?? user).padEnd(ow)} ${size(e).padStart(w)} ${formatDate(e.mtime, now, ctx.env.TZ)} ${linkName(e, !!ctx.tty, classify)}\n`)
    .join('');
}

/** 名前の順 (-t なら新しい順、-r で逆)。ディレクトリの中も、引数に並べたファイルも (GNU ls) */
function order<T extends { name: string; mtime: number }>(entries: T[], flags: Record<string, string | boolean>): T[] {
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (flags.time) entries.sort((a, b) => b.mtime - a.mtime);
  if (flags.reverse) entries.reverse();
  return entries;
}

function listDirectory(
  path: string, flags: Record<string, string | boolean>, ctx: import('../types.js').CommandContext,
): LsEntry[] {
  const entries: LsEntry[] = ctx.vfs.readdirStat(path).map((e) => withLink(e as LsEntry, path === '/' ? `/${e.name}` : `${path}/${e.name}`, ctx));
  const filtered = (flags.all as boolean)
    ? [{ ...ctx.vfs.stat(path), name: '.' }, { ...ctx.vfs.stat(resolve(path, '..')), name: '..' }, ...entries]
    : flags.almostAll ? entries : entries.filter((e) => !e.name.startsWith('.'));
  return order(filtered, flags);
}

function show(entries: LsEntry[], flags: Record<string, string | boolean>, ctx: import('../types.js').CommandContext, total: boolean): void {
  if (flags.long) {
    if (total) ctx.stdout.write(`total ${entries.reduce((n, e) => n + (e.type === 'directory' ? 4 : e.type === 'symlink' ? 0 : Math.ceil(e.size / 4096) * 4), 0)}\n`);
    if (entries.length) ctx.stdout.write(longLines(entries, ctx, !!flags.human, !!flags.classify));
  } else if (flags.one || !ctx.tty) {
    for (const e of entries) ctx.stdout.write(displayName(e, !!ctx.tty, !!flags.classify) + '\n');
  } else if (entries.length) {
    ctx.stdout.write(entries.map((e) => displayName(e, true, !!flags.classify)).join('  ') + '\n');
  }
}

const command: Command = async (ctx) => {
  const { flags, positional } = parseArgs(ctx.args, spec);
  const targets = positional.length > 0 ? positional : [ctx.cwd];

  let exitCode = 0;
  const fileEntries: LsEntry[] = [];
  const dirTargets: string[] = [];

  // First pass: separate files from directories
  for (const target of targets) {
    const targetPath = resolve(ctx.cwd, target);
    try {
      // 引数のリンクは、-l / -d ならリンクそのもの、そうでなければ指す先がディレクトリのときだけ中身を出す
      const link = ctx.vfs.lstat(targetPath);
      const follow = link.type === 'symlink' && (target.endsWith('/') || (!flags.long && !flags.directory));
      const intoDir = follow && ctx.vfs.exists(targetPath) && ctx.vfs.stat(targetPath).type === 'directory';
      if (link.type === 'directory' ? flags.directory : !intoDir) {
        fileEntries.push(withLink({ name: target, type: link.type, size: link.size, mtime: link.mtime, mode: link.mode, owner: link.owner }, targetPath, ctx));
      } else {
        dirTargets.push(target);
      }
    } catch (e) {
      if (e instanceof VFSError) {
        ctx.stderr.write(`ls: cannot access '${target}': No such file or directory\n`);
        exitCode = 2;
      } else {
        throw e;
      }
    }
  }

  if (fileEntries.length > 0) show(order(fileEntries, flags), flags, ctx, false);

  for (let i = 0; i < dirTargets.length; i++) {
    const target = dirTargets[i];
    const targetPath = resolve(ctx.cwd, target);
    if (dirTargets.length > 1 || fileEntries.length > 0 || exitCode) {
      if (fileEntries.length > 0 || i > 0) ctx.stdout.write('\n');
      ctx.stdout.write(`${target}:\n`);
    }
    show(listDirectory(targetPath, flags, ctx), flags, ctx, true);
  }

  return exitCode;
};

export default command;
