/* readlink — uutils coreutils 0.10.0 と同じ。リンクの指す先を書いたとおりに出す。-f / -e / -m はリンクをすべてたどった絶対パス
   （-f は最後の名前が無くてもよい、-e はすべてあること、-m は何も無くてよい）。出せなければ何も書かずに終了コード 1 */
import type { Command } from '../types.js';
import { basename, dirname, resolve } from '../../utils/path.js';

const command: Command = async (ctx) => {
  let mode: 'f' | 'e' | 'm' | '' = '';
  let newline = true;
  const names: string[] = [];
  for (const a of ctx.args) {
    if (/^-[femnqsv]+$/.test(a)) {
      for (const c of a.slice(1)) if (c === 'f' || c === 'e' || c === 'm') mode = c; else if (c === 'n') newline = false;
    } else if (a === '--canonicalize') mode = 'f';
    else if (a === '--canonicalize-existing') mode = 'e';
    else if (a === '--canonicalize-missing') mode = 'm';
    else if (a === '--no-newline') newline = false;
    else names.push(a);
  }
  if (!names.length) {
    ctx.stderr.write("\x1b[31merror\x1b[0m: the following required arguments were not provided:\n  <files>...\n\nUsage: readlink [OPTION]... [FILE]...\n\nFor more information, try '--help'.\n");
    return 1;
  }
  const vfs = ctx.vfs;
  const canonical = (p: string): string | null => {
    try {
      return vfs.realpath(p);
    } catch {
      if (mode === 'e') return null;
    }
    // 最後がたどれないリンクなら、その指す先を最後の名前にする
    let path = p;
    for (let i = 0; i < 40; i++) {
      try {
        const t = vfs.readlink(path);
        path = resolve(dirname(path), t);
      } catch {
        break;
      }
    }
    try {
      const dir = vfs.realpath(dirname(path));
      return `${dir === '/' ? '' : dir}/${basename(path)}`;
    } catch {
      return mode === 'm' ? path : null;
    }
  };
  let code = 0;
  for (const name of names) {
    const path = resolve(ctx.cwd, name);
    const link = () => {
      try {
        return vfs.readlink(path);
      } catch {
        return null;
      }
    };
    const out = mode ? canonical(path) : link();
    if (out === null) code = 1;
    else ctx.stdout.write(out + (newline ? '\n' : ''));
  }
  return code;
};

export default command;
