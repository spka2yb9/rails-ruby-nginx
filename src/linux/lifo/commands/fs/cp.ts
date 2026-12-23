/* cp と mv。Lifo のものは引数が 2 つだけで、-r も無かったので作り直した (複数のファイルをディレクトリへ、-r / -R / -a、GNU のエラーの書き方) */
import type { Command, CommandContext } from '../types.js';
import { resolve, basename } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';

/* 中身と権限 (実行できるか) を写す。木の中のシンボリックリンクはリンクのまま写す (GNU / uutils の cp -r と同じ。top はたどる) */
function copyTree(ctx: CommandContext, src: string, dest: string, top = true): void {
  const vfs = ctx.vfs;
  if (!top && vfs.lstat(src).type === 'symlink') {
    if (vfs.exists(dest) || vfs.readdir(resolve(dest, '..')).some((e) => e.name === basename(dest))) vfs.unlink(dest);
    vfs.symlink(vfs.readlink(src), dest);
    return;
  }
  const st = vfs.stat(src);
  if (st.type === 'directory') {
    if (!vfs.exists(dest)) vfs.mkdir(dest, { recursive: true });
    for (const e of vfs.readdir(src)) copyTree(ctx, resolve(src, e.name), resolve(dest, e.name), false);
  } else {
    vfs.copyFile(src, dest);
    vfs.chmod(dest, st.mode & 0o777);
  }
}

export function transfer(name: 'cp' | 'mv'): Command {
  return async (ctx) => {
    let recursive = name === 'mv';
    const args: string[] = [];
    let opts = true;
    for (const a of ctx.args) {
      if (opts && a === '--') opts = false;
      else if (opts && /^-[a-zA-Z]+$/.test(a)) {
        if (/[rRa]/.test(a)) recursive = true;
      } else if (opts && /^--(recursive|archive|force|verbose|no-clobber|interactive)$/.test(a)) {
        if (a === '--recursive' || a === '--archive') recursive = true;
      } else args.push(a);
    }
    if (args.length === 0) {
      ctx.stderr.write(`${name}: missing file operand\nTry '${name} --help' for more information.\n`);
      return 1;
    }
    if (args.length === 1) {
      ctx.stderr.write(`${name}: missing destination file operand after '${args[0]}'\nTry '${name} --help' for more information.\n`);
      return 1;
    }
    const target = args.pop()!;
    const tpath = resolve(ctx.cwd, target);
    const intoDir = ctx.vfs.exists(tpath) && ctx.vfs.stat(tpath).type === 'directory';
    if (args.length > 1 && !intoDir) {
      ctx.stderr.write(`${name}: target '${target}' is not a directory\n`);
      return 1;
    }
    let status = 0;
    for (const a of args) {
      const src = resolve(ctx.cwd, a);
      const dest = intoDir ? resolve(tpath, basename(src)) : tpath;
      try {
        if (!ctx.vfs.exists(src)) {
          ctx.stderr.write(`${name}: cannot stat '${a}': No such file or directory\n`);
          status = 1;
          continue;
        }
        if (ctx.vfs.stat(src).type === 'directory' && !recursive) {
          ctx.stderr.write(`cp: -r not specified; omitting directory '${a}'\n`);
          status = 1;
          continue;
        }
        if (dest === src || dest.startsWith(src + '/')) {
          ctx.stderr.write(name === 'mv' ? `mv: cannot move '${a}' to a subdirectory of itself, '${target}'\n` : `cp: '${a}' and '${target}' are the same file\n`);
          status = 1;
          continue;
        }
        if (name === 'mv') {
          if (ctx.vfs.exists(dest) && ctx.vfs.stat(dest).type === 'file') ctx.vfs.unlink(dest);
          ctx.vfs.rename(src, dest);
        } else copyTree(ctx, src, dest);
      } catch (e) {
        if (!(e instanceof VFSError)) throw e;
        ctx.stderr.write(`${name}: cannot ${name === 'mv' ? 'move' : 'create regular file'} '${target}': ${e.message}\n`);
        status = 1;
      }
    }
    return status;
  };
}

export default transfer('cp');
