/* ファイルの持ち主・モード・リンクまわりのコマンド。Lifo の ls は -l -a -1 しか無く、
   持ち主も常に user user だったので作り直している */
import { now as clockNow } from '../clock';
import type { Meta } from '../lifoAdapter';
import { applyMode, modeString } from '../perm';
import type { LinuxRuntime } from '../runtime';
import { MANPAGES } from '../manpages';
import { parseWhen } from '../sys';
import { readLine } from './script';
import { fail, human, isoDate, lsDate, out, parse, width, type Ctx } from './util';

/* -i の「上書きしますか」。答えは標準入力から読む（画面なら打った行、パイプならその行、何も無ければ「いいえ」） */
export async function ask(rt: LinuxRuntime, ctx: Ctx, prompt: string): Promise<boolean> {
  const stdin = ctx.stdin as unknown as { read?: () => Promise<string | null> } | undefined;
  let line: string | null;
  if (stdin && typeof stdin.read === 'function') { ctx.stderr.write(prompt); line = await readLine(stdin as { read(): Promise<string | null> }); ctx.stderr.write('\n'); }
  else line = rt.isInteractive() ? await rt.readLine(ctx, prompt, true) : (ctx.stderr.write(prompt + '\n'), null);
  return /^\s*y/i.test(line ?? '');
}

const parentOf = (abs: string) => abs.slice(0, abs.lastIndexOf('/')) || '/';
const baseOf = (p: string) => p.replace(/\/+$/, '').split('/').pop() || '/';
const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
/* VFS のエラー（EACCES: '/x': permission denied）から理由だけを取り出す（Permission denied） */
const vfsMessage = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^[A-Z]+: '[^']*': (.)/, (_, c: string) => c.toUpperCase());
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/* Ubuntu の既定の色（LS_COLORS） */
function paint(name: string, m: Meta): string {
  let c = '';
  if (m.rdev) c = '40;33;01';
  else if (m.type === 'symlink') c = '01;36';
  else if (m.type === 'directory') c = m.mode & 0o1000 && m.mode & 0o002 ? '30;42' : '01;34';
  else if (m.mode & 0o4000) c = '37;41';
  else if (m.mode & 0o2000) c = '30;43';
  else if (m.mode & 0o111) c = '01;32';
  return c ? `\x1b[${c}m${name}\x1b[0m` : name;
}

const classify = (m: Meta) => (m.type === 'directory' ? '/' : m.type === 'symlink' ? '@' : m.mode & 0o111 ? '*' : '');

interface Item { name: string; meta: Meta }

/* GNU ls の名前の見せ方。画面に出すときは shell-escape（空白などがあれば '…'、改行などの制御文字は $'\n'）、
   -b は \ でエスケープ、-Q は "…"、-N とパイプの先はそのまま */
type Quoting = 'literal' | 'shell' | 'escape' | 'c';
const CTRL = /[\x00-\x1f\x7f]/;
const ctrlCode = (c: string) => ({ '\n': '\\n', '\t': '\\t', '\r': '\\r' }[c] ?? '\\' + c.charCodeAt(0).toString(8).padStart(3, '0'));
export function quoteName(name: string, style: Quoting): string {
  if (style === 'literal') return name;
  if (style === 'escape') return name.replace(/[\\ ]/g, '\\$&').replace(/[\x00-\x1f\x7f]/g, ctrlCode);
  if (style === 'c') return `"${name.replace(/["\\]/g, '\\$&').replace(/[\x00-\x1f\x7f]/g, ctrlCode)}"`;
  if (CTRL.test(name)) {
    return name.split(/([\x00-\x1f\x7f]+)/).filter(Boolean)
      .map((part) => (CTRL.test(part) ? `$'${[...part].map(ctrlCode).join('')}'` : `'${part.replace(/'/g, "'\\''")}'`)).join('');
  }
  if (!/[\s!"$&'()*;<=>?[\\\]^`{|}]/.test(name) && !/^[#~]/.test(name)) return name;
  if (!name.includes("'")) return `'${name}'`;
  return /["$`\\!]/.test(name) ? `'${name.replace(/'/g, "'\\''")}'` : `"${name}"`;
}

function ls(rt: LinuxRuntime, ctx: Ctx): number {
  const { flags: f, operands } = parse(ctx.args);
  const long = f.has('l') || ctx.args.includes('--full-time'), tty = rt.isTty(ctx);
  const style: Quoting = f.has('N') ? 'literal' : f.has('b') ? 'escape' : f.has('Q') ? 'c' : tty ? 'shell' : 'literal';
  const q = (name: string) => quoteName(name, style);
  /* 囲んだ名前が1つでもあれば、囲まない名前の頭に空白を1つ入れて、桁をそろえる（GNU と同じ） */
  let pad = '';
  const size = (n: number) => (f.has('h') ? human(n) : String(n));
  /* --time-style=full-iso・long-iso・iso と --full-time */
  const ts = ctx.args.includes('--full-time') ? 'full-iso' : ctx.args.find((x) => x.startsWith('--time-style='))?.slice(13).replace(/^\+?posix-/, '');
  const when = (ms: number) => ts === 'full-iso' ? isoDate(ms) : ts === 'long-iso' ? isoDate(ms).slice(0, 16)
    : ts === 'iso' ? (Math.abs(clockNow() - ms) < 182 * 86400e3 ? isoDate(ms).slice(5, 16) : `${isoDate(ms).slice(0, 10)} `) : lsDate(ms);
  const show = (it: Item) => {
    const name = q(it.name);
    let s = (name === it.name ? pad : '') + (tty ? paint(name, it.meta) : name);
    if (f.has('F')) s += classify(it.meta);
    if (long && it.meta.type === 'symlink') s += ` -> ${q(it.meta.target ?? '')}`;
    return s;
  };

  const sortItems = (items: Item[]) => {
    items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    if (f.has('t')) items.sort((a, b) => b.meta.mtime - a.meta.mtime);
    if (f.has('S')) items.sort((a, b) => b.meta.size - a.meta.size);
    if (f.has('r')) items.reverse();
    return items;
  };

  const block = (items: Item[], withTotal: boolean): string => {
    if (!items.length) return withTotal && long ? 'total 0\n' : '';
    pad = style === 'shell' && items.some((i) => q(i.name) !== i.name) ? ' ' : '';
    if (long) {
      const w = (fn: (m: Meta) => string) => Math.max(...items.map((i) => fn(i.meta).length));
      /* 装置は大きさの代わりに装置番号（8, 16）。番号の桁は、並んだ装置のあいだでそろえる */
      const wmaj = w((m) => (m.rdev ? String(m.rdev.major) : '')), wmin = w((m) => (m.rdev ? String(m.rdev.minor) : ''));
      const sizeCell = (m: Meta) => (m.rdev ? `${String(m.rdev.major).padStart(wmaj)}, ${String(m.rdev.minor).padStart(wmin)}` : size(m.size));
      const wl = w((m) => String(m.nlink)), wo = w((m) => m.owner), wg = w((m) => m.group), ws = w(sizeCell), wi = w((m) => String(m.ino));
      let text = '';
      if (withTotal) {
        const kb = items.reduce((t, i) => t + (i.meta.type === 'symlink' ? 0 : i.meta.type === 'directory' ? 4 : Math.ceil(i.meta.size / 4096) * 4), 0);
        text += `total ${f.has('h') ? human(kb * 1024) : kb}\n`;
      }
      for (const it of items) {
        const m = it.meta;
        text += (f.has('i') ? String(m.ino).padStart(wi) + ' ' : '')
          + `${modeString(m)} ${String(m.nlink).padStart(wl)} ${m.owner.padEnd(wo)} ${m.group.padEnd(wg)} ${sizeCell(m).padStart(ws)} ${when(m.mtime)} ${show(it)}\n`;
      }
      return text;
    }
    const cells = items.map((it) => (f.has('i') ? `${it.meta.ino} ` : '') + show(it));
    const plain = items.map((it) => (f.has('i') ? `${it.meta.ino} ` : '') + (q(it.name) === it.name ? pad : '') + q(it.name) + (f.has('F') ? classify(it.meta) : ''));
    /* 画面に出すときは列に並べる。パイプやリダイレクトの先には1行に1つ（ls | wc -l が数えられるように） */
    if (!tty || f.has('1')) return cells.join('\n') + '\n';
    const colW = Math.max(...plain.map(width)) + 2;
    const cols = Math.max(1, Math.floor(rt.viewport().cols / colW));
    const rows = Math.ceil(cells.length / cols);
    let text = '';
    for (let r = 0; r < rows; r++) {
      const row: string[] = [];
      for (let c = 0; c < cols; c++) {
        const i = c * rows + r;
        if (i >= cells.length) break;
        const last = c === cols - 1 || i + rows >= cells.length;
        row.push(last ? cells[i] : cells[i] + ' '.repeat(Math.max(0, colW - width(plain[i]))));
      }
      text += row.join('') + '\n';
    }
    return text;
  };

  const listDir = (shown: string, abs: string): { text: string; subdirs: Array<[string, string]> } | null => {
    try {
      ctx.vfs.readdir(abs);   // 読む権限を確かめるだけ
    } catch (e) {
      fail(ctx, `ls: cannot open directory '${shown}': ${vfsMessage(e)}`, 2);
      return null;
    }
    let items: Item[] = rt.adapter.entries(abs).map((e) => ({ name: e.name, meta: e.meta }));
    if (!f.has('a') && !f.has('A')) items = items.filter((i) => !i.name.startsWith('.'));
    if (f.has('a') && !f.has('A')) {
      items.push({ name: '.', meta: rt.adapter.meta(abs)! }, { name: '..', meta: rt.adapter.meta(parentOf(abs))! });
    }
    sortItems(items);
    const subdirs = items.filter((i) => i.meta.type === 'directory' && i.name !== '.' && i.name !== '..')
      .map((i): [string, string] => [join(shown, i.name), join(abs, i.name)]);
    return { text: block(items, true), subdirs };
  };

  let code = 0;
  const files: Item[] = [], dirs: Array<[string, string]> = [];
  for (const op of operands.length ? operands : ['.']) {
    const abs = rt.resolvePath(op, ctx.cwd);
    /* -l のとき、引数に書いたシンボリックリンクはリンクそのものを見せる（末尾に / があれば辿る） */
    const follow = !long || op.endsWith('/') || /(^|\/)\.\.?$/.test(op);   // . は今いるディレクトリそのもの
    const m = rt.adapter.meta(abs, follow) ?? rt.adapter.meta(abs, false);
    if (!m) { code = fail(ctx, `ls: cannot access '${op}': No such file or directory`, 2); continue; }
    if (m.type === 'directory' && !f.has('d')) dirs.push([op, rt.adapter.realpath(abs) ?? abs]);
    else files.push({ name: op, meta: m });
  }

  const sections: string[] = [];
  if (files.length) sections.push(block(sortItems(files), false));
  const header = dirs.length + files.length > 1 || f.has('R');
  const visit = (shown: string, abs: string) => {
    const r = listDir(shown, abs);
    if (!r) { code = 2; return; }
    sections.push((header ? `${shown}:\n` : '') + r.text);
    if (f.has('R')) r.subdirs.forEach(([s, a]) => visit(s, a));
  };
  dirs.forEach(([s, a]) => visit(s, a));
  out(ctx, sections.join('\n'));
  return code;
}

const FILE_TYPE = (m: Meta) => (m.rdev ? (m.rdev.kind === 'b' ? 'block special file' : 'character special file')
  : m.type === 'directory' ? 'directory' : m.type === 'symlink' ? 'symbolic link' : m.size === 0 ? 'regular empty file' : 'regular file');

function stat(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['c', 'format']);
  const format = p.values.get('c') ?? p.values.get('format');
  let code = 0;
  for (const op of p.operands) {
    const m = rt.adapter.meta(rt.resolvePath(op, ctx.cwd), p.flags.has('L'));
    if (!m) { code = fail(ctx, `stat: cannot statx '${op}': No such file or directory`); continue; }
    const uid = rt.userInfo(m.owner)?.uid ?? 0;
    const gid = rt.groups().find((g) => g.name === m.group)?.gid ?? 0;
    if (format !== undefined) {
      const map: Record<string, string> = {
        a: m.mode.toString(8), A: modeString(m), U: m.owner, G: m.group, u: String(uid), g: String(gid),
        n: op, N: m.type === 'symlink' ? `'${op}' -> '${m.target}'` : `'${op}'`, s: String(m.size),
        i: String(m.ino), h: String(m.nlink), F: FILE_TYPE(m), y: isoDate(m.mtime), '%': '%',
      };
      out(ctx, format.replace(/%(.)/g, (all, k: string) => map[k] ?? all).replace(/\\n/g, '\n') + '\n');
      continue;
    }
    const blocks = m.type === 'symlink' ? 0 : m.type === 'directory' ? 8 : Math.ceil(m.size / 4096) * 8;
    const t = isoDate(m.mtime);
    out(ctx,
      `  File: ${m.type === 'symlink' ? `${op} -> ${m.target}` : op}\n`
      + `  Size: ${String(m.size).padEnd(10)}\tBlocks: ${String(blocks).padEnd(10)} IO Block: 4096   ${FILE_TYPE(m)}\n`
      + `Device: ${m.rdev ? '0,5' : '8,1'}\tInode: ${String(m.ino).padEnd(11)} Links: ${m.nlink}${m.rdev ? `     Device type: ${m.rdev.major},${m.rdev.minor}` : ''}\n`
      + `Access: (${m.mode.toString(8).padStart(4, '0')}/${modeString(m)})  Uid: (${String(uid).padStart(5)}/${m.owner.padStart(8)})   Gid: (${String(gid).padStart(5)}/${m.group.padStart(8)})\n`
      + `Access: ${t}\nModify: ${t}\nChange: ${t}\n Birth: -\n`);
  }
  return code;
}

/* chmod / chown の -R。シンボリックリンクの先へは降りない */
function walkTree(rt: LinuxRuntime, abs: string, fn: (abs: string) => void): void {
  fn(abs);
  const m = rt.adapter.meta(abs, false);
  if (m?.type !== 'directory') return;
  for (const e of rt.adapter.entries(abs)) {
    if (e.meta.type === 'directory') walkTree(rt, join(abs, e.name), fn);
    else fn(join(abs, e.name));
  }
}

/* cp: Lifo のものはコピー元が1つだけで、-r も -p も無く、モードも写さない。
   新しく作るファイルは「コピー元のモードから umask を引いたもの」（-p ならそのまま。root なら持ち主も写す）。
   ponytail: -p でも時刻は写さない。シンボリックリンクは辿ってから写す */
async function cp(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const flags = new Set<string>(), ops: string[] = [];
  const long: Record<string, string> = { '--recursive': 'r', '--preserve': 'p', '--archive': 'a', '--verbose': 'v', '--no-clobber': 'n', '--force': 'f', '--interactive': 'i' };
  for (const a of ctx.args) {
    if (long[a]) flags.add(long[a]);
    else if (/^-[a-zA-Z]+$/.test(a)) [...a.slice(1)].forEach((c) => flags.add(c));
    else ops.push(a);
  }
  if (flags.has('R') || flags.has('a')) flags.add('r');
  if (flags.has('a')) flags.add('p');
  if (!ops.length) return fail(ctx, "cp: missing file operand\nTry 'cp --help' for more information.");
  if (ops.length === 1) return fail(ctx, `cp: missing destination file operand after '${ops[0]}'\nTry 'cp --help' for more information.`);
  const dest = ops.pop()!, destAbs = rt.resolvePath(dest, ctx.cwd);
  const intoDir = rt.adapter.meta(destAbs)?.type === 'directory';
  if (ops.length > 1 && !intoDir) return fail(ctx, `cp: target '${dest}' is not a directory`);
  const root = rt.identity()?.uid === 0;
  const denied = (msg: string) => (fail(ctx, `cp: ${msg}: Permission denied`), false);

  const copy = async (from: string, to: string, shownFrom: string, shownTo: string): Promise<boolean> => {
    const m = rt.adapter.meta(from)!, there = rt.adapter.meta(to);
    const parent = to.slice(0, to.lastIndexOf('/')) || '/';
    if (!rt.adapter.meta(parent)) return (fail(ctx, `cp: cannot create ${m.type === 'directory' ? 'directory' : 'regular file'} '${shownTo}': No such file or directory`), false);
    const mode = flags.has('p') ? m.mode : m.mode & 0o777 & ~rt.umask;
    const keep = (p: string) => {
      rt.adapter.setMeta(p, { mode, mtime: flags.has('p') ? m.mtime : undefined });
      if (flags.has('p') && root) rt.adapter.setMeta(p, { owner: m.owner, group: m.group });
    };
    if (m.type === 'directory') {
      if (there && there.type !== 'directory') return (fail(ctx, `cp: cannot overwrite non-directory '${shownTo}' with directory '${shownFrom}'`), false);
      if (rt.access('list', from)) return denied(`cannot access '${shownFrom}'`);
      if (!there) {
        if (rt.access('create', to)) return denied(`cannot create directory '${shownTo}'`);
        ctx.vfs.mkdir(to);
        keep(to);
      }
      if (flags.has('v')) out(ctx, `'${shownFrom}' -> '${shownTo}'\n`);
      let ok = true;
      for (const e of rt.adapter.entries(from)) ok = (await copy(join(from, e.name), join(to, e.name), `${shownFrom}/${e.name}`, `${shownTo}/${e.name}`)) && ok;
      return ok;
    }
    if (there?.type === 'directory') return (fail(ctx, `cp: cannot overwrite directory '${shownTo}' with non-directory`), false);
    if (there && flags.has('n')) return true;
    if (there && flags.has('i') && !(await ask(rt, ctx, `cp: overwrite '${shownTo}'? `))) return true;
    if (rt.access('read', from)) return denied(`cannot open '${shownFrom}' for reading`);
    if (there ? rt.access('write', to) : rt.access('create', to)) return denied(`cannot create regular file '${shownTo}'`);
    ctx.vfs.writeFile(to, ctx.vfs.readFile(from));
    /* 中身を持たない見かけの大きさ（大きなログ・データ）も写す */
    const pad = rt.adapter.inode(from)?.pad;
    if (pad) rt.adapter.inode(to)!.pad = pad;
    if (!there || flags.has('p')) keep(to);
    if (flags.has('v')) out(ctx, `'${shownFrom}' -> '${shownTo}'\n`);
    return true;
  };

  let code = 0;
  for (const src of ops) {
    const from = rt.resolvePath(src, ctx.cwd), m = rt.adapter.meta(from);
    const name = from.slice(from.lastIndexOf('/') + 1);
    const to = intoDir ? join(destAbs, name) : destAbs;
    const shownTo = intoDir ? `${dest.replace(/\/$/, '')}/${name}` : dest;
    if (!m) { code = fail(ctx, `cp: cannot stat '${src}': No such file or directory`); continue; }
    if (m.type === 'directory' && !flags.has('r')) { code = fail(ctx, `cp: -r not specified; omitting directory '${src}'`); continue; }
    if (rt.adapter.meta(to) && rt.adapter.realpath(to) === rt.adapter.realpath(from)) { code = fail(ctx, `cp: '${src}' and '${shownTo}' are the same file`); continue; }
    if (m.type === 'directory' && (to + '/').startsWith(rt.adapter.realpath(from) + '/')) { code = fail(ctx, `cp: cannot copy a directory, '${src}', into itself, '${shownTo}'`); continue; }
    if (!(await copy(from, to, src, shownTo))) code = 1;
  }
  return code;
}

function chmod(rt: LinuxRuntime, ctx: Ctx): number {
  /* chmod -x file のように、モードが - で始まることがあるので自前で分ける */
  const opts = new Set<string>(), rest: string[] = [];
  for (const a of ctx.args) {
    if (/^-[Rvcf]+$/.test(a) && !rest.length) [...a.slice(1)].forEach((c) => opts.add(c));
    else if (a === '--recursive') opts.add('R');
    else rest.push(a);
  }
  const [spec, ...targets] = rest;
  if (!spec || !targets.length) return fail(ctx, `chmod: missing operand\nTry 'chmod --help' for more information.`);
  if (applyMode(spec, 0, false) === null) return fail(ctx, `chmod: invalid mode: '${spec}'\nTry 'chmod --help' for more information.`);
  const id = rt.identity()!;
  let code = 0;
  for (const t of targets) {
    const abs = rt.resolvePath(t, ctx.cwd);
    if (!rt.adapter.meta(abs)) { code = fail(ctx, `chmod: cannot access '${t}': No such file or directory`); continue; }
    const apply = (p: string) => {
      const m = rt.adapter.meta(p)!;
      if (id.uid !== 0 && m.owner !== id.name) { code = fail(ctx, `chmod: changing permissions of '${p === abs ? t : p}': Operation not permitted`); return; }
      const mode = applyMode(spec, m.mode, m.type === 'directory', rt.umask)!;
      rt.adapter.setMeta(p, { mode });
      if (opts.has('v') || (opts.has('c') && mode !== m.mode)) {
        out(ctx, `mode of '${p === abs ? t : p}' changed from ${m.mode.toString(8).padStart(4, '0')} (${modeString(m).slice(1)}) to ${mode.toString(8).padStart(4, '0')} (${modeString({ ...m, mode }).slice(1)})\n`);
      }
    };
    if (opts.has('R')) walkTree(rt, abs, apply); else apply(abs);
  }
  return code;
}

/* chown owner:group / chown owner: / chown :group / chgrp group */
function chown(rt: LinuxRuntime, ctx: Ctx, onlyGroup: boolean): number {
  const name = onlyGroup ? 'chgrp' : 'chown';
  const { flags, operands } = parse(ctx.args);
  const [spec, ...targets] = operands;
  if (!spec || !targets.length) return fail(ctx, `${name}: missing operand\nTry '${name} --help' for more information.`);
  let owner: string | undefined, group: string | undefined;
  if (onlyGroup) group = spec;
  else {
    const i = spec.search(/[:.]/);
    owner = (i < 0 ? spec : spec.slice(0, i)) || undefined;
    if (i >= 0) group = spec.slice(i + 1) || (owner ? rt.identity(owner)?.group : undefined);
  }
  if (owner && !rt.userInfo(owner)) return fail(ctx, `${name}: invalid user: '${spec}'`);
  if (group && !rt.groups().some((g) => g.name === group)) return fail(ctx, `${name}: invalid group: '${spec}'`);
  const id = rt.identity()!;
  let code = 0;
  for (const t of targets) {
    const abs = rt.resolvePath(t, ctx.cwd);
    if (!rt.adapter.meta(abs)) { code = fail(ctx, `${name}: cannot access '${t}': No such file or directory`); continue; }
    const apply = (p: string) => {
      const m = rt.adapter.meta(p)!;
      /* 持ち主を変えられるのは root だけ。グループは、持ち主が自分の入っているグループへなら変えられる */
      const ok = id.uid === 0 || (!owner && m.owner === id.name && !!group && id.groups.includes(group));
      if (!ok) { code = fail(ctx, `${name}: changing ${owner ? 'ownership' : 'group'} of '${p === abs ? t : p}': Operation not permitted`); return; }
      rt.adapter.setMeta(p, { owner, group });
    };
    if (flags.has('R')) walkTree(rt, abs, apply); else apply(abs);
  }
  return code;
}

function umask(rt: LinuxRuntime, ctx: Pick<Ctx, 'args' | 'stdout' | 'stderr'>): number {
  const { flags, operands } = parse(ctx.args);
  if (!operands.length) {
    if (flags.has('S')) {
      const allowed = ~rt.umask & 0o777;
      const part = (shift: number) => ['r', 'w', 'x'].filter((_, i) => allowed & (4 >> i) << shift).join('');
      return out(ctx, `u=${part(6)},g=${part(3)},o=${part(0)}\n`), 0;
    }
    return out(ctx, rt.umask.toString(8).padStart(4, '0') + '\n'), 0;
  }
  if (!/^[0-7]{1,4}$/.test(operands[0])) return fail(ctx, `umask: ${operands[0]}: octal number out of range`);
  rt.umask = parseInt(operands[0], 8);
  return 0;
}

function ln(rt: LinuxRuntime, ctx: Ctx): number {
  const { flags, operands } = parse(ctx.args);
  const [to, given] = operands;
  if (!to) return fail(ctx, `ln: missing file operand\nTry 'ln --help' for more information.`);
  const soft = flags.has('s');
  let linkAbs = rt.resolvePath(given ?? baseOf(to), ctx.cwd);
  if (rt.adapter.meta(linkAbs)?.type === 'directory' && !flags.has('n')) linkAbs = join(linkAbs, baseOf(to));
  const shown = given && rt.adapter.meta(rt.resolvePath(given, ctx.cwd))?.type === 'directory' ? join(given, baseOf(to)) : given ?? baseOf(to);
  const kind = soft ? 'symbolic link' : 'hard link';

  if (!soft) {
    const src = rt.adapter.meta(rt.resolvePath(to, ctx.cwd));
    if (!src) return fail(ctx, `ln: failed to access '${to}': No such file or directory`);
    if (src.type === 'directory') return fail(ctx, `ln: ${to}: hard link not allowed for directory`);
  }
  if (rt.adapter.meta(linkAbs, false)) {
    if (!flags.has('f')) return fail(ctx, `ln: failed to create ${kind} '${shown}': File exists`);
    try { ctx.vfs.unlink(linkAbs); } catch (e) { return fail(ctx, `ln: cannot remove '${shown}': ${vfsMessage(e)}`); }
  }
  const denied = rt.access('create', linkAbs);
  if (denied) return fail(ctx, `ln: failed to create ${kind} '${shown}': ${cap(denied)}`);
  try {
    if (soft) rt.adapter.symlink(to, linkAbs); else rt.adapter.hardlink(rt.resolvePath(to, ctx.cwd), linkAbs);
  } catch (e) {
    return fail(ctx, `ln: failed to create ${kind} '${shown}': ${vfsMessage(e)}`);
  }
  if (flags.has('v')) out(ctx, `'${shown}' ${soft ? '->' : '=>'} '${to}'\n`);
  return 0;
}

function readlink(rt: LinuxRuntime, ctx: Ctx): number {
  const { flags, operands } = parse(ctx.args);
  let code = 0;
  for (const op of operands) {
    const abs = rt.resolvePath(op, ctx.cwd);
    if (flags.has('f') || flags.has('e') || flags.has('m')) {
      const real = rt.adapter.realpath(abs);
      if (real) out(ctx, real + '\n'); else code = 1;
      continue;
    }
    const m = rt.adapter.meta(abs, false);
    if (m?.type === 'symlink') out(ctx, m.target + '\n'); else code = 1;
  }
  return code;
}

function realpath(rt: LinuxRuntime, ctx: Ctx): number {
  let code = 0;
  for (const op of parse(ctx.args).operands) {
    const real = rt.adapter.realpath(rt.resolvePath(op, ctx.cwd));
    if (real) out(ctx, real + '\n'); else code = fail(ctx, `realpath: ${op}: No such file or directory`);
  }
  return code;
}

const executable = (rt: LinuxRuntime, abs: string) => {
  const m = rt.adapter.meta(abs);
  return !!m && m.type === 'file' && (m.mode & 0o111) !== 0;
};

/* PATH の順に、実行できるファイルを探す（which / type / スクリプトの実行で共用） */
export function findInPath(rt: LinuxRuntime, ctx: Ctx, name: string): string | null {
  for (const dir of (ctx.env.PATH ?? '').split(':').filter(Boolean)) {
    if (executable(rt, join(dir, name))) return join(dir, name);
  }
  return null;
}


/* 元のコマンドの標準出力を受け取って、書き換えてから出す */
async function capture(ctx: Ctx, orig: (c: Ctx) => Promise<number>, rewrite: (text: string) => string): Promise<number> {
  let text = '';
  const sub: Ctx = Object.create(ctx);
  sub.stdout = { write: (s: string) => { text += s; } };
  const code = await orig(sub);
  out(ctx, rewrite(text));
  return code;
}

/* ---- find ----
   Lifo の find は -name -type -maxdepth だけで、読めないディレクトリを黙って飛ばし、find . でも絶対パスで出す。
   GNU と同じく、書いた起点のまま出し（./documents/memo.txt）、読めない場所は Permission denied と言う */
type Test = (shown: string, m: Meta) => boolean;
const DAY = 86400000;

function globRe(pat: string, icase: boolean): RegExp {
  const body = pat.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${body}$`, icase ? 'i' : '');
}

/* +N は N より大きい、-N は N より小さい、N はちょうど N */
function compare(spec: string, what: string): (n: number) => boolean {
  const m = /^([+-]?)(\d+)$/.exec(spec);
  if (!m) throw new Error(`invalid argument \`${spec}' to \`${what}'`);
  const v = Number(m[2]);
  return m[1] === '+' ? (n) => n > v : m[1] === '-' ? (n) => n < v : (n) => n === v;
}

/* -exec・-delete・-print は、合ったものを集めておいて、あとでまとめて行う */
interface FindActions { acted: boolean; print: (p: string) => void; exec: Array<{ argv: string[]; plus: boolean; hits: string[] }>; del: string[] }

function compileFind(rt: LinuxRuntime, t: string[], act: FindActions): Test {
  let i = 0;
  const primary = (): Test => {
    const w = t[i++];
    const arg = () => {
      if (i >= t.length) throw new Error(`missing argument to \`${w}'`);
      return t[i++];
    };
    if (w === '(') {
      const e = or();
      if (t[i++] !== ')') throw new Error("invalid expression; I was expecting to find a ')' somewhere but did not see one.");
      return e;
    }
    if (w === '!' || w === '-not') { const e = primary(); return (p, m) => !e(p, m); }
    switch (w) {
      case '-name': case '-iname': {
        const re = globRe(arg(), w === '-iname');
        return (p) => re.test(baseOf(p));
      }
      case '-type': {
        const c = arg();
        const type = { f: 'file', d: 'directory', l: 'symlink', b: 'b', c: 'c' }[c];
        if (!type) throw new Error(`Unknown argument to -type: ${c}`);
        return (_, m) => (m.rdev ? m.rdev.kind === type : m.type === type);
      }
      case '-user': { const u = arg(); return (_, m) => m.owner === u; }
      /* 同じ inode（ハードリンク）を探す */
      case '-inum': { const cmp = compare(arg(), w); return (_, m) => cmp(m.ino); }
      case '-links': { const cmp = compare(arg(), w); return (_, m) => cmp(m.nlink); }
      case '-samefile': {
        const f = arg();
        const target = rt.adapter.meta(rt.resolvePath(f));
        if (!target) throw new Error(`'${f}': No such file or directory`);
        return (_, m) => m.ino === target.ino;
      }
      case '-group': { const g = arg(); return (_, m) => m.group === g; }
      /* -perm 644 はちょうど、-perm -4000 はそのビットを全部、-perm /022 はどれか1つでも持つ */
      case '-perm': {
        const spec = arg();
        const kind = spec[0] === '-' || spec[0] === '/' ? spec[0] : '';
        const want = applyMode(kind ? spec.slice(1) : spec, 0, false, 0);
        if (want === null) throw new Error(`invalid mode \`${spec}'`);
        return (_, m) => {
          const bits = m.mode & 0o7777;
          return kind === '-' ? (bits & want) === want : kind === '/' ? want === 0 || (bits & want) !== 0 : bits === want;
        };
      }
      /* 単位（c バイト、k・M・G、無ければ 512 バイトのブロック）で切り上げてから比べる */
      case '-size': {
        const m = /^([+-]?\d+)([bckMG]?)$/.exec(arg());
        if (!m) throw new Error(`invalid -size type \`${t[i - 1]}'`);
        const unit = { b: 512, c: 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3, '': 512 }[m[2]]!;
        const cmp = compare(m[1], '-size');
        return (_, x) => cmp(Math.ceil(x.size / unit));
      }
      case '-mtime': case '-mmin': {
        const cmp = compare(arg(), w);
        const per = w === '-mtime' ? DAY : 60000;
        return (_, m) => cmp(Math.floor((clockNow() - m.mtime) / per));
      }
      case '-newer': {
        const f = arg();
        const ref = rt.adapter.meta(rt.resolvePath(f));
        if (!ref) throw new Error(`'${f}': No such file or directory`);
        return (_, m) => m.mtime > ref.mtime;
      }
      /* -newermt 日時: その日時より新しく変更されたもの（「2026-11-24」「2026-11-24 17:00」「yesterday」） */
      case '-newermt': {
        const d = arg();
        const t = parseWhen(d, rt.sys.timezone);
        if (t === null) throw new Error(`I cannot figure out how to interpret '${d}' as a date or time`);
        return (_, m) => m.mtime > t;
      }
      /* -exec コマンド {} \; は1つずつ、{} + はまとめて1回。{} のところに見つけた名前が入る */
      case '-exec': case '-ok': {
        const argv: string[] = [];
        while (i < t.length && t[i] !== ';' && t[i] !== '+') argv.push(t[i++]);
        if (i >= t.length || !argv.length) throw new Error(`missing argument to \`${w}'`);
        const job = { argv, plus: t[i++] === '+', hits: [] as string[] };
        act.exec.push(job);
        act.acted = true;
        return (p) => (job.hits.push(p), true);
      }
      case '-delete':
        act.acted = true;
        return (p) => (act.del.push(p), true);
      case '-empty':
        return (p, m) => (m.type === 'directory' ? rt.adapter.entries(rt.resolvePath(p)).length === 0 : m.type === 'file' && m.size === 0);
      case '-print':
        act.acted = true;
        return (p) => (act.print(p), true);
      /* -ls: ls -dils と同じ形（inode・ブロック・権限・リンク数・持ち主・グループ・大きさ・時刻・名前） */
      case '-ls':
        act.acted = true;
        return (p, m) => (act.print(`${String(m.ino).padStart(9)} ${String(m.type === 'directory' ? 4 : Math.ceil(m.size / 4096) * 4).padStart(6)} ${modeString(m)} ${String(m.nlink).padStart(3)} ${m.owner.padEnd(8)} ${m.group.padEnd(8)} ${String(m.size).padStart(12)} ${lsDate(m.mtime)} ${p}${m.type === 'symlink' ? ` -> ${m.target}` : ''}`), true);
      case '-true':
        return () => true;
      default:
        throw new Error(w.startsWith('-') ? `unknown predicate \`${w}'` : `paths must precede expression: \`${w}'`);
    }
  };
  const and = (): Test => {
    let e = primary();
    while (i < t.length && !['-o', '-or', ')'].includes(t[i])) {
      if (t[i] === '-a' || t[i] === '-and') i++;
      const l = e, r = primary();
      e = (p, m) => l(p, m) && r(p, m);
    }
    return e;
  };
  const or = (): Test => {
    let e = and();
    while (t[i] === '-o' || t[i] === '-or') {
      i++;
      const l = e, r = and();
      e = (p, m) => l(p, m) || r(p, m);
    }
    return e;
  };
  if (!t.length) return () => true;
  const e = or();
  if (i < t.length) throw new Error(`unexpected \`${t[i]}'`);
  return e;
}

async function find(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const a = rt.adapter;
  const starts: string[] = [];
  let i = 0;
  while (i < ctx.args.length && !/^[-(!]/.test(ctx.args[i])) starts.push(ctx.args[i++]);
  let maxdepth = Infinity, mindepth = 0, xdev = false;
  const expr: string[] = [];
  for (; i < ctx.args.length; i++) {
    if (ctx.args[i] === '-maxdepth') maxdepth = Number(ctx.args[++i]);
    else if (ctx.args[i] === '-mindepth') mindepth = Number(ctx.args[++i]);
    else if (ctx.args[i] === '-xdev' || ctx.args[i] === '-mount') xdev = true;
    else expr.push(ctx.args[i]);
  }
  /* -xdev: ほかのファイルシステム（別のマウントと /proc などの仮想のもの）には入らない */
  const mountPoints = new Set([...rt.sys.mounts.map((x) => x.target), '/proc', '/sys', '/dev', '/run']);
  let test: Test;
  const act: FindActions = { acted: false, print: (p) => ctx.stdout.write(p + '\n'), exec: [], del: [] };
  try { test = compileFind(rt, expr, act); } catch (e) { return fail(ctx, `find: ${(e as Error).message}`); }

  let code = 0;
  /* 入っていく先の名前は、起点の書き方（. や ~ や /etc/）のまま */
  const visit = (shown: string, abs: string, m: Meta, depth: number) => {
    if (depth >= mindepth && test(shown, m) && !act.acted) ctx.stdout.write(shown + '\n');
    if (m.type !== 'directory' || depth >= maxdepth) return;
    if (xdev && depth > 0 && mountPoints.has(abs)) return;
    if (rt.access('list', abs) || rt.access('enter', abs)) {
      ctx.stderr.write(`find: '${shown}': Permission denied\n`);
      code = 1;
      return;
    }
    for (const e of a.entries(abs)) visit(shown.endsWith('/') ? shown + e.name : `${shown}/${e.name}`, join(abs, e.name), e.meta, depth + 1);
  };
  for (const given of starts.length ? starts : ['.']) {
    const abs = rt.resolvePath(given, ctx.cwd);
    const m = a.meta(abs, false);
    if (!m) { code = fail(ctx, `find: '${given}': No such file or directory`); continue; }
    visit(given, abs, m, 0);
  }
  for (const job of act.exec) {
    const runs = job.plus ? (job.hits.length ? [job.hits] : []) : job.hits.map((h) => [h]);
    for (const names of runs) {
      const argv = job.argv.flatMap((x) => (x === '{}' ? names : [x.replace(/\{\}/g, names[0])]));
      if ((await rt.invoke(ctx, argv)) !== 0) code = 1;
    }
  }
  /* -delete は、中身から先に消す（ディレクトリは空になってから） */
  for (const p of [...act.del].reverse()) {
    const abs = rt.resolvePath(p, ctx.cwd);
    if (abs === rt.resolvePath('.', ctx.cwd)) continue;
    try {
      if (a.meta(abs, false)?.type === 'directory') ctx.vfs.rmdir(abs); else ctx.vfs.unlink(abs);
    } catch (e) { code = fail(ctx, `find: cannot delete '${p}': ${vfsMessage(e)}`); }
  }
  return code;
}

export async function registerFiles(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;
  a.define('ls', async (ctx) => ls(rt, ctx));
  a.define('stat', async (ctx) => stat(rt, ctx));
  a.define('cp', (ctx) => cp(rt, ctx));
  a.define('chmod', async (ctx) => chmod(rt, ctx));
  a.define('chown', async (ctx) => chown(rt, ctx, false));
  a.define('chgrp', async (ctx) => chown(rt, ctx, true));
  a.defineBuiltin('umask', (args, { io }) => umask(rt, { ...io, args }));
  a.define('ln', async (ctx) => ln(rt, ctx));
  a.define('readlink', async (ctx) => readlink(rt, ctx));
  a.define('realpath', async (ctx) => realpath(rt, ctx));

  a.define('which', async (ctx) => {
    let code = 0;
    for (const name of parse(ctx.args).operands) {
      const hit = name.includes('/') ? executable(rt, rt.resolvePath(name, ctx.cwd)) && name : findInPath(rt, ctx, name);
      if (hit) out(ctx, hit + '\n'); else code = 1;
    }
    return code;
  });

  /* pwd -P: シンボリックリンクをたどった本当の場所 */
  a.wrapBuiltin('pwd', (args, x, original) => {
    if (!args.includes('-P')) return original(args, x);
    x.io.stdout.write(`${a.realpath(x.st.cwd) ?? x.st.cwd}\n`);
    return 0;
  });

  a.define('unlink', async (ctx) => {
    const ops = ctx.args.filter((x) => x !== '--');
    if (ops.length !== 1) return fail(ctx, ops.length ? `unlink: extra operand '${ops[1]}'` : 'unlink: missing operand');
    const abs = rt.resolvePath(ops[0], ctx.cwd);
    const m = a.meta(abs, false);
    if (!m) return fail(ctx, `unlink: cannot unlink '${ops[0]}': No such file or directory`);
    if (m.type === 'directory') return fail(ctx, `unlink: cannot unlink '${ops[0]}': Is a directory`);
    try { ctx.vfs.unlink(abs); } catch (e) { return fail(ctx, `unlink: cannot unlink '${ops[0]}': ${vfsMessage(e)}`); }
    return 0;
  });

  /* ディレクトリに入る権限は、シェル組み込みの cd でも確かめる。 */
  a.wrapBuiltin('cd', (args, x, original) => {
    const operand = args.find((arg) => !['-L', '-P', '--'].includes(arg));
    const dest = operand === '-' ? x.st.get('OLDPWD') : operand || x.st.get('HOME');
    if (dest) {
      const abs = rt.resolvePath(dest, x.st.cwd);
      if (a.meta(abs)?.type === 'directory' && rt.access('enter', a.realpath(abs) ?? abs)) {
        x.sh.error(x, `cd: ${dest}: Permission denied`);
        return 1;
      }
    }
    return original(args, x);
  });

  /* tail -f: Lifo の tail は追いかけずに終わる。最後の数行を出したあと、Ctrl+C まで追記された分を流す。
     画面の無い実行（再生・テスト）では待たずに戻る */
  await a.wrap('tail', async (ctx, orig) => {
    const follow = ctx.args.some((x) => x === '--follow' || /^-[a-zA-Z0-9]*[fF]/.test(x));
    if (!follow) return orig(ctx);
    const sub: Ctx = Object.create(ctx);
    sub.args = ctx.args.filter((x) => !['-f', '-F', '--follow'].includes(x)).map((x) => (/^-[a-zA-Z0-9]*[fF]/.test(x) ? x.replace(/[fF]/g, '') : x)).filter((x) => x !== '-');
    const code = await orig(sub);
    const files = parse(sub.args, ['n', 'c']).operands;
    if (code !== 0 || files.length !== 1 || !rt.isInteractive()) return code;
    const abs = rt.resolvePath(files[0], ctx.cwd);
    let seen = (rt.adapter.peek(abs) ?? '').length;
    while (!ctx.signal.aborted) {
      await new Promise((r) => setTimeout(r, 300));
      const now = rt.adapter.peek(abs) ?? '';
      if (now.length > seen) out(ctx, now.slice(seen));
      seen = now.length;
    }
    return 130;
  });

  /* Lifo の wc は BSD のように数字を8桁に右寄せする。GNU と同じく、ファイル名があれば一番大きい数の桁、
     標準入力で数が1つなら詰める（ls | wc -l → 3）、標準入力で数が複数なら7桁 */
  await a.wrap('wc', async (ctx, orig) => {
    const code = await capture(ctx, orig, (text) => {
      const rows = text.split('\n').filter(Boolean).map((l) => {
        const t = l.trim().split(/\s+/);
        const nums = t.filter((x, i) => /^\d+$/.test(x) && t.slice(0, i).every((y) => /^\d+$/.test(y)));
        return { nums, name: t.slice(nums.length).join(' ') };
      });
      const named = rows.some((r) => r.name);
      const w = named ? Math.max(...rows.flatMap((r) => r.nums.map((n) => n.length))) : rows.some((r) => r.nums.length > 1) ? 7 : 0;
      return rows.map((r) => r.nums.map((n) => n.padStart(w)).join(' ') + (r.name ? ` ${r.name}` : '')).join('\n') + (rows.length ? '\n' : '');
    });
    return code;
  });

  a.define('find', (ctx) => find(rt, ctx));

  /* シンボリックリンクは、rm -r でもリンクそのものだけを消す（Lifo の rm はリンク先へ降りてしまう）。
     - で始まる名前（-2026-09-30.tar.gz）は、本物と同じく「知らないオプション」と断って消し方を教える。
     -- のうしろは名前なので、Lifo の rm がオプションと間違えないよう ./ を付けて渡す */
  await a.wrap('rm', async (ctx0, orig) => {
    const dash = ctx0.args.indexOf('--');
    const opts = dash < 0 ? ctx0.args : ctx0.args.slice(0, dash);
    const bad = opts.find((x) => /^-[^-]/.test(x) && /[^fiIrRdv]/.test(x.slice(1)));
    if (bad) {
      const ch = [...bad.slice(1)].find((c) => !'fiIrRdv'.includes(c));
      const hint = rt.adapter.meta(rt.resolvePath(bad, ctx0.cwd), false) ? `Try 'rm ./${bad}' to remove the file '${bad}'.\n` : '';
      return fail(ctx0, `rm: invalid option -- '${ch}'\n${hint}Try 'rm --help' for more information.`);
    }
    /* rm -r / は、本物と同じく断る（--preserve-root が既定）。rm -rf /* は、本物と同じく止められない */
    const recursive = opts.some((x) => /^-[^-]*[rR]/.test(x) || x === '--recursive');
    const names = dash < 0 ? parse(ctx0.args).operands : [...parse(opts).operands, ...ctx0.args.slice(dash + 1)];
    if (recursive && names.some((x) => rt.resolvePath(x, ctx0.cwd) === '/')) {
      if (opts.includes('--no-preserve-root')) return fail(ctx0, '\x1b[2m[学習環境] --no-preserve-root は止めています（本物なら、ここでサーバーの中身がすべて消え始めます）\x1b[0m');
      return fail(ctx0, "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe");
    }
    const ctx: Ctx = Object.create(ctx0);
    ctx.args = (dash < 0 ? ctx0.args : [...opts, ...ctx0.args.slice(dash + 1).map((x) => (x.startsWith('-') ? `./${x}` : x))]).filter((x) => x !== '--preserve-root');
    const links = parse(ctx.args).operands.filter((op) => rt.adapter.meta(rt.resolvePath(op, ctx.cwd), false)?.type === 'symlink');
    let code = 0;
    for (const op of links) {
      try { ctx.vfs.unlink(rt.resolvePath(op, ctx.cwd)); } catch (e) { code = fail(ctx, `rm: cannot remove '${op}': ${vfsMessage(e)}`); }
    }
    const rest = ctx.args.filter((x) => !links.includes(x));
    if (links.length && !rest.some((x) => !x.startsWith('-'))) return code;
    /* -i は1つずつ聞く、-v は消したものを言う（Lifo の rm はどちらも黙っている） */
    const f = new Set(rest.filter((x) => /^-[^-]/.test(x)).flatMap((x) => [...x.slice(1)]));
    if (rest.includes('--verbose')) f.add('v');
    if (rest.includes('--interactive')) f.add('i');
    if ((f.has('i') && !f.has('f')) || f.has('v')) {
      const plain = rest.filter((x) => !/^-[^-]/.test(x) && !x.startsWith('--')).filter((x) => !links.includes(x));
      const flagArgs = [...f].filter((c) => 'rRf'.includes(c)).map((c) => `-${c}`);
      for (const op of plain) {
        const abs = rt.resolvePath(op, ctx.cwd), m = rt.adapter.meta(abs, false);
        if (!m) { code = fail(ctx, `rm: cannot remove '${op}': No such file or directory`); continue; }
        const what = m.type === 'directory' ? 'directory' : m.size === 0 ? 'regular empty file' : 'regular file';
        if (f.has('i') && !f.has('f') && !(await ask(rt, ctx, `rm: remove ${what} '${op}'? `))) continue;
        /* 消えるものの一覧（中身から先に） */
        const gone: string[] = [];
        const walk = (shown: string, at: string) => {
          const mm = rt.adapter.meta(at, false);
          if (mm?.type === 'directory' && (f.has('r') || f.has('R'))) for (const e of rt.adapter.entries(at)) walk(`${shown}/${e.name}`, join(at, e.name));
          gone.push(mm?.type === 'directory' ? `removed directory '${shown}'` : `removed '${shown}'`);
        };
        walk(op.replace(/\/$/, ''), abs);
        const one: Ctx = Object.create(ctx);
        one.args = [...flagArgs, op.startsWith('-') ? `./${op}` : op];
        const c = await orig(one);
        code = Math.max(code, c);
        if (c === 0 && f.has('v')) out(ctx, gone.join('\n') + '\n');
      }
      return code;
    }
    const sub: Ctx = Object.create(ctx);
    sub.args = rest;
    return Math.max(code, await orig(sub));
  });

  /* mv: Lifo の mv はオプションを知らない。-i は聞く、-n は上書きしない、-f は聞かない、-v は動かしたものを言う */
  await a.wrap('mv', async (ctx, orig) => {
    const f = new Set<string>(), ops: string[] = [];
    const long: Record<string, string> = { '--interactive': 'i', '--no-clobber': 'n', '--force': 'f', '--verbose': 'v' };
    for (const x of ctx.args) {
      if (long[x]) f.add(long[x]);
      else if (/^-[a-zA-Z]+$/.test(x)) {
        const bad = [...x.slice(1)].find((c) => !'ifnvu'.includes(c));
        if (bad) return fail(ctx, `mv: invalid option -- '${bad}'\nTry 'mv --help' for more information.`);
        [...x.slice(1)].forEach((c) => f.add(c));
      } else ops.push(x);
    }
    if (ops.length < 2) return orig(Object.assign(Object.create(ctx), { args: ops }));
    const dest = ops.pop()!, destAbs = rt.resolvePath(dest, ctx.cwd);
    const intoDir = rt.adapter.meta(destAbs)?.type === 'directory';
    let code = 0;
    for (const src of ops) {
      const name = rt.resolvePath(src, ctx.cwd).split('/').pop()!;
      const shownTo = intoDir ? `${dest.replace(/\/$/, '')}/${name}` : dest;
      const there = rt.adapter.meta(intoDir ? join(destAbs, name) : destAbs, false);
      if (there && rt.adapter.meta(rt.resolvePath(src, ctx.cwd), false)) {
        if (f.has('n')) continue;
        if (f.has('i') && !f.has('f') && !(await ask(rt, ctx, `mv: overwrite '${shownTo}'? `))) continue;
      }
      const one: Ctx = Object.create(ctx);
      one.args = [src, dest];
      const c = await orig(one);
      code = Math.max(code, c);
      if (c === 0 && f.has('v')) out(ctx, `renamed '${src}' -> '${shownTo}'\n`);
    }
    return code;
  });

  /* touch -t 202601011200 / -d "2026-01-01 12:00" で時刻を決める。-c は無ければ作らない、-r は別のファイルと同じ時刻 */
  await a.wrap('touch', async (ctx, orig) => {
    const p = parse(ctx.args, ['t', 'd', 'r', 'date', 'reference']);
    let when: number | undefined;
    const t = p.values.get('t'), d = p.values.get('d') ?? p.values.get('date'), r = p.values.get('r') ?? p.values.get('reference');
    if (t !== undefined) {
      const m = /^(\d{2})?(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{2}))?$/.exec(t);
      if (!m) return fail(ctx, `touch: invalid date format '${t}'`);
      const [, cc = '20', yy, mo, dd, hh, mi, ss = '00'] = m;
      when = Date.parse(`${cc}${yy}-${mo}-${dd}T${hh}:${mi}:${ss}${tzOffset(rt)}`);
    } else if (d !== undefined) {
      const iso = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/.test(d) ? `${d.replace(' ', 'T')}${d.includes(' ') ? '' : 'T00:00'}${tzOffset(rt)}` : d;
      when = /^\d{4}-/.test(d) ? Date.parse(iso) : parseWhen(d, rt.sys.timezone) ?? NaN;
      if (Number.isNaN(when)) return fail(ctx, `touch: invalid date format '${d}'`);
    } else if (r !== undefined) {
      const ref = rt.adapter.meta(rt.resolvePath(r, ctx.cwd));
      if (!ref) return fail(ctx, `touch: failed to get attributes of '${r}': No such file or directory`);
      when = ref.mtime;
    }
    if (!p.flags.has('c') && when === undefined && ![...p.flags].some((c) => c !== 'a' && c !== 'm')) return orig(ctx);
    let code = 0;
    for (const op of p.operands) {
      const abs = rt.resolvePath(op, ctx.cwd);
      if (!rt.adapter.meta(abs)) {
        if (p.flags.has('c')) continue;
        const one: Ctx = Object.create(ctx);
        one.args = [op];
        const c = await orig(one);
        if (c) { code = c; continue; }
      } else if (rt.access('write', abs) && rt.adapter.meta(abs)?.owner !== rt.effectiveUser && rt.identity()?.uid !== 0) {
        code = fail(ctx, `touch: cannot touch '${op}': Permission denied`);
        continue;
      }
      rt.adapter.setMeta(abs, { mtime: when ?? clockNow() });
    }
    return code;
  });

  /* rmdir -v: 消したディレクトリを言う */
  await a.wrap('rmdir', async (ctx, orig) => {
    if (!ctx.args.some((x) => x === '--verbose' || /^-[a-zA-Z]*v/.test(x))) return orig(ctx);
    const sub: Ctx = Object.create(ctx);
    sub.args = ctx.args.map((x) => (x === '--verbose' ? '' : /^-[a-zA-Z]+$/.test(x) ? x.replace(/v/g, '') : x)).filter((x) => x && x !== '-');
    const ops = sub.args.filter((x) => !x.startsWith('-'));
    const code = await orig(sub);
    for (const op of ops) {
      const parts = sub.args.includes('-p') ? op.replace(/\/$/, '').split('/').map((_, k, all) => all.slice(0, all.length - k).join('/')) : [op];
      for (const d of parts) if (!rt.adapter.meta(rt.resolvePath(d, ctx.cwd))) out(ctx, `rmdir: removing directory, '${d}'\n`);
    }
    return code;
  });

  /* mkdir -v: 作ったディレクトリを言う（-p なら、途中で作ったものも） */
  await a.wrap('mkdir', async (ctx, orig) => {
    const verbose = ctx.args.some((x) => x === '--verbose' || /^-[a-zA-Z]*v/.test(x));
    if (!verbose) return orig(ctx);
    const sub: Ctx = Object.create(ctx);
    sub.args = ctx.args.map((x) => (x === '--verbose' ? '' : /^-[a-zA-Z]+$/.test(x) ? x.replace(/v/g, '') : x)).filter((x) => x && x !== '-');
    const wanted = parse(sub.args, ['m']).operands.flatMap((op) => {
      const parts: string[] = [];
      const abs = rt.resolvePath(op, ctx.cwd);
      const shown = op.replace(/\/$/, '').split('/');
      for (let k = sub.args.includes('-p') ? 1 : shown.length; k <= shown.length; k++) {
        const s2 = shown.slice(0, k).join('/') || '/';
        const a2 = abs.split('/').slice(0, abs.split('/').length - (shown.length - k)).join('/') || '/';
        if (!rt.adapter.meta(a2)) parts.push(`${s2}|${a2}`);
      }
      return parts;
    });
    const code = await orig(sub);
    for (const w of wanted) { const [s2, a2] = w.split('|'); if (rt.adapter.meta(a2)) out(ctx, `mkdir: created directory '${s2}'\n`); }
    return code;
  });

  /* cat -n（行番号）・-b（空でない行だけ番号）・-A（見えない文字を見せる。行の終わりは $、タブは ^I、CR は ^M）・-E・-T・-s（空行を詰める） */
  await a.wrap('cat', async (ctx, orig) => {
    const opts = ctx.args.filter((x) => /^-[a-zA-Z]+$/.test(x));
    if (!opts.length) return orig(ctx);
    const f = new Set(opts.flatMap((x) => [...x.slice(1)]));
    const bad = [...f].find((c) => !'nbAETsv'.includes(c));
    if (bad) return fail(ctx, `cat: invalid option -- '${bad}'\nTry 'cat --help' for more information.`);
    if (f.has('A')) { f.add('E'); f.add('T'); f.add('v'); }
    const files = ctx.args.filter((x) => !opts.includes(x));
    let text = '', code = 0;
    if (!files.length) text = (await ctx.stdin?.readAll()) ?? '';
    for (const file of files) {
      const abs = rt.resolvePath(file, ctx.cwd);
      const m = rt.adapter.meta(abs);
      if (!m) { code = fail(ctx, `cat: ${file}: No such file or directory`); continue; }
      if (m.type === 'directory') { code = fail(ctx, `cat: ${file}: Is a directory`); continue; }
      if (rt.access('read', abs)) { code = fail(ctx, `cat: ${file}: Permission denied`); continue; }
      text += rt.adapter.peek(abs) ?? '';
    }
    let lines = text.split('\n');
    const last = lines.pop();
    if (last) lines.push(last);
    if (f.has('s')) lines = lines.filter((l, k) => l !== '' || lines[k - 1] !== '');
    let n = 0;
    const body = lines.map((l, k) => {
      let v = f.has('T') ? l.replace(/\t/g, '^I') : l;
      if (f.has('v')) v = v.replace(/\r/g, '^M');
      if (f.has('E') && (k < lines.length - 1 || !last)) v += '$';
      const num = f.has('b') ? (l ? `${String(++n).padStart(6)}\t` : '') : f.has('n') ? `${String(++n).padStart(6)}\t` : '';
      return num + v;
    });
    out(ctx, body.join('\n') + (last ? '' : body.length ? '\n' : ''));
    return code;
  });

  /* whereis: コマンドの実行ファイルと、man ページの場所 */
  a.define('whereis', async (ctx) => {
    const names = parse(ctx.args).operands;
    if (!names.length) return fail(ctx, 'Usage:\n whereis [options] [--] <file>...');
    for (const n of names) {
      const bins = ['/usr/bin', '/usr/sbin', '/usr/local/bin', '/usr/local/sbin'].map((d) => `${d}/${n}`).filter((x) => rt.adapter.meta(x));
      const man = manSections(n).map((sec) => `/usr/share/man/man${sec}/${n}.${sec}.gz`);
      out(ctx, `${n}:${[...bins, ...man].map((x) => ` ${x}`).join('')}\n`);
    }
    return 0;
  });
}

const manSections = (name: string) => MANPAGES.filter((m) => m.name === name).map((m) => m.section);

/* タイムゾーンのずれ（+09:00）。touch -t の時刻は、そのサーバーの時刻として読む */
function tzOffset(rt: LinuxRuntime): string {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: rt.sys.timezone, timeZoneName: 'longOffset' }).formatToParts(new Date(clockNow())).find((x) => x.type === 'timeZoneName')?.value ?? 'GMT';
  return f === 'GMT' ? 'Z' : f.replace('GMT', '');
}
