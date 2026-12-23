import type { Command } from '../types.js';
import { resolve, rootOnly } from '../../utils/path.js';

/* Ubuntu 26.04 の tee（uutils coreutils）。書けないファイルがあっても、標準出力とほかのファイルには書き、1 で終わる。
   エラーの行は「tee: 」を付けず「パス: Permission denied (os error 13)」（2026-12-06 に 26.04 で確かめた） */
const command: Command = async (ctx) => {
  let append = false;
  const files: string[] = [];

  for (const arg of ctx.args) {
    if (arg === '-a') {
      append = true;
    } else {
      files.push(arg);
    }
  }

  let text = '';
  if (ctx.stdin) {
    text = await ctx.stdin.readAll();
  }

  // Write to stdout
  ctx.stdout.write(text);

  // Write to each file
  let code = 0;
  for (const file of files) {
    const path = resolve(ctx.cwd, file);
    if (rootOnly(path, ctx.env)) {
      ctx.stderr.write(`${file}: Permission denied (os error 13)\n`);
      code = 1;
    } else if (append) {
      ctx.vfs.appendFile(path, text);
    } else {
      ctx.vfs.writeFile(path, text);
    }
  }

  return code;
};

export default command;
