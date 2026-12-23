import type { Command } from '../types.js';
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';
import { getMimeType, isBinaryMime } from '../../utils/mime.js';

/** 1,3-5,7- の形 → 番号が入っているかを返す関数 (GNU と同じく、書いた順ではなく番号の順に出る) */
function parseList(spec: string): ((n: number) => boolean) | null {
  const ranges: Array<[number, number]> = [];
  for (const part of spec.split(',')) {
    const m = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!m || (!m[1] && !m[3])) return null;
    const a = m[1] ? Number(m[1]) : 1;
    const b = m[2] ? (m[3] ? Number(m[3]) : Infinity) : a;
    if (a < 1) return null;
    ranges.push([a, b]);
  }
  return (n) => ranges.some(([a, b]) => n >= a && n <= b);
}

const command: Command = async (ctx) => {
  let delimiter = '\t';
  let spec = '';
  let mode: 'f' | 'c' = 'f';
  let onlyDelimited = false;
  let complement = false;
  const files: string[] = [];

  for (let i = 0; i < ctx.args.length; i++) {
    const arg = ctx.args[i];
    const m = /^-([dfcb])(.*)$/.exec(arg);
    if (m) {
      const v = m[2] || ctx.args[++i] || '';
      if (m[1] === 'd') delimiter = v;
      else {
        spec = v;
        mode = m[1] === 'f' ? 'f' : 'c';
      }
    } else if (arg === '-s' || arg === '--only-delimited') onlyDelimited = true;
    else if (arg === '--complement') complement = true;
    else if (arg.startsWith('--delimiter=')) delimiter = arg.slice(12);
    else if (arg.startsWith('--fields=')) spec = arg.slice(9);
    else files.push(arg);
  }

  if (!spec) {
    ctx.stderr.write("cut: you must specify a list of bytes, characters, or fields\nTry 'cut --help' for more information.\n");
    return 1;
  }
  if (delimiter.length !== 1) {
    ctx.stderr.write("cut: the delimiter must be a single character\nTry 'cut --help' for more information.\n");
    return 1;
  }
  const pick0 = parseList(spec);
  if (!pick0) {
    ctx.stderr.write(`cut: invalid field value '${spec}'\nTry 'cut --help' for more information.\n`);
    return 1;
  }
  const pick = complement ? (n: number) => !pick0(n) : pick0;

  function cutLine(line: string): string | null {
    if (mode === 'c') return [...line].filter((_, k) => pick(k + 1)).join('');
    if (!line.includes(delimiter)) return onlyDelimited ? null : line;
    return line.split(delimiter).filter((_, k) => pick(k + 1)).join(delimiter);
  }

  let text = '';
  if (files.length === 0) {
    if (ctx.stdin) {
      text = await ctx.stdin.readAll();
    } else {
      ctx.stderr.write('cut: missing file operand\n');
      return 1;
    }
  } else {
    for (const file of files) {
      const path = resolve(ctx.cwd, file);
      try {
        ctx.vfs.stat(path);
        if (isBinaryMime(getMimeType(path))) {
          ctx.stderr.write(`cut: ${file}: binary file, skipping\n`);
          continue;
        }
        text += ctx.vfs.readFileString(path);
      } catch (e) {
        if (e instanceof VFSError) {
          ctx.stderr.write(`cut: ${file}: ${e.message}\n`);
          return 1;
        }
        throw e;
      }
    }
  }

  const lines = text === '' ? [] : text.replace(/\n$/, '').split('\n');
  for (const line of lines) {
    const out = cutLine(line);
    if (out !== null) ctx.stdout.write(out + '\n');
  }

  return 0;
};

export default command;
