/* ln — uutils coreutils 0.10.0（Ubuntu 26.04）と同じ使い方と文言。シンボリックリンク（-s）は VFS の symlink で作る。
   -f（あれば消して作り直す）、-n（リンク先がディレクトリへのリンクでも、その中に作らずリンクそのものを置き換える）、-v。
   ハードリンクは VFS に inode が無いので作れない（明示的にそう伝える） */
import type { Command } from '../types.js';
import { basename, resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';

const USAGE = `Usage: ln [OPTION]... [-T] TARGET LINK_NAME
       ln [OPTION]... TARGET
       ln [OPTION]... TARGET... DIRECTORY
       ln [OPTION]... -t DIRECTORY TARGET...

For more information, try '--help'.
`;

const command: Command = async (ctx) => {
  let symbolic = false;
  let force = false;
  let noDeref = false;
  let verbose = false;
  const names: string[] = [];
  for (const a of ctx.args) {
    if (/^-[sfnvT]+$/.test(a)) {
      symbolic ||= a.includes('s');
      force ||= a.includes('f');
      noDeref ||= a.includes('n');
      verbose ||= a.includes('v');
    } else if (a === '--symbolic') symbolic = true;
    else if (a === '--force') force = true;
    else if (a === '--no-dereference') noDeref = true;
    else if (a === '--verbose') verbose = true;
    else if (a.startsWith('-') && a !== '-') {
      ctx.stderr.write(`\x1b[31merror\x1b[0m: unexpected argument '\x1b[33m${a}\x1b[0m' found\n\n${USAGE}`);
      return 1;
    } else names.push(a);
  }
  if (!names.length) {
    ctx.stderr.write(`\x1b[31merror\x1b[0m: the following required arguments were not provided:\n  <files>...\n\n${USAGE}`);
    return 1;
  }
  if (!symbolic) {
    ctx.stderr.write('\x1b[2m(シミュレーター) この端末のファイルシステムはハードリンクに対応していません。シンボリックリンクは ln -s で作ります\x1b[0m\n');
    return 1;
  }
  const vfs = ctx.vfs;
  const isDir = (p: string) => {
    try {
      if (noDeref && vfs.lstat(p).type === 'symlink') return false;
      return vfs.stat(p).type === 'directory';
    } catch {
      return false;
    }
  };
  // 名前が1つなら ./名前、最後がディレクトリならその中、そうでなければ最後の名前そのもの
  const targets = names.length === 1 ? names : names.slice(0, -1);
  const last = names.length === 1 ? '.' : names[names.length - 1];
  const intoDir = names.length === 1 || isDir(resolve(ctx.cwd, last));
  if (names.length > 2 && !intoDir) {
    ctx.stderr.write(`ln: target '${last}' is not a directory\n`);
    return 1;
  }
  let code = 0;
  for (const target of targets) {
    const shown = intoDir ? `${last.replace(/\/$/, '')}/${basename(target)}` : last;
    const path = resolve(ctx.cwd, shown);
    try {
      let exists = false;
      try {
        vfs.lstat(path);
        exists = true;
      } catch {
        // まだ無い
      }
      if (exists) {
        if (!force) {
          ctx.stderr.write(`ln: failed to create symbolic link '${shown}': Already exists\n`);
          code = 1;
          continue;
        }
        if (vfs.lstat(path).type === 'directory') {
          ctx.stderr.write(`ln: cannot remove '${shown}': Is a directory\n`);
          code = 1;
          continue;
        }
        vfs.unlink(path);
      }
      vfs.symlink(target, path);
      if (verbose) ctx.stdout.write(`'${shown}' -> '${target}'\n`);
    } catch (e) {
      if (!(e instanceof VFSError)) throw e;
      ctx.stderr.write(`ln: failed to create symbolic link '${shown}': ${e.message}\n`);
      code = 1;
    }
  }
  return code;
};

export default command;
