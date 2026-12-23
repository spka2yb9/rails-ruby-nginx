import type { Command } from '../types.js';
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';
import { getMimeType, isBinaryMime } from '../../utils/mime.js';

/* GNU sort の -k / -t と同じ。Lifo の sort.ts は -k が「空白で分けた 1 つの欄」だけで、-t が無く、並びがロケール順だった
   (LANG=C.UTF-8 の GNU sort は文字コード順: B が a より前) */
interface Key {
  f1: number;
  c1: number;
  f2: number;
  c2: number;
  opts: string;
}

function parseKey(spec: string, global: string): Key | null {
  const m = /^(\d+)(?:\.(\d+))?([bdfghinMRrV]*)(?:,(\d+)(?:\.(\d+))?([bdfghinMRrV]*))?$/.exec(spec);
  if (!m || Number(m[1]) < 1) return null;
  const opts = (m[3] ?? '') + (m[6] ?? '');
  return { f1: Number(m[1]), c1: Number(m[2] ?? 1), f2: m[4] ? Number(m[4]) : Infinity, c2: Number(m[5] ?? 0), opts: opts || global };
}

const HUMAN: Record<string, number> = { K: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15 };

const command: Command = async (ctx) => {
  let global = '';
  let unique = false;
  let stable = false;
  let sep: string | null = null;
  let output: string | null = null;
  const keys: Key[] = [];
  const keySpecs: string[] = [];
  const files: string[] = [];

  for (let i = 0; i < ctx.args.length; i++) {
    const arg = ctx.args[i];
    let m: RegExpExecArray | null;
    if ((m = /^(?:-k|--key=)(.*)$/.exec(arg))) keySpecs.push(m[1] || ctx.args[++i] || '');
    else if ((m = /^(?:-t|--field-separator=)(.*)$/.exec(arg))) sep = m[1] || ctx.args[++i] || '';
    else if ((m = /^(?:-o|--output=)(.*)$/.exec(arg))) output = m[1] || ctx.args[++i] || '';
    else if (arg === '--numeric-sort') global += 'n';
    else if (arg === '--reverse') global += 'r';
    else if (arg === '--unique') unique = true;
    else if (/^-[bdfghinMRrVusc]+$/.test(arg)) {
      for (const c of arg.slice(1)) {
        if (c === 'u') unique = true;
        else if (c === 's') stable = true;
        else if (c !== 'c') global += c;
      }
    } else files.push(arg);
  }
  for (const k of keySpecs) {
    const key = parseKey(k, global);
    if (!key) {
      ctx.stderr.write(`sort: invalid number at field start: invalid count at start of '${k}'\n`);
      return 2;
    }
    keys.push(key);
  }
  if (sep !== null && sep.length !== 1) {
    ctx.stderr.write(sep ? `sort: multi-character tab '${sep}'\n` : 'sort: empty tab\n');
    return 2;
  }

  /** 欄の始まりの位置 (区切りが無ければ、空白の並びの前で区切る。欄は前の空白を含む) */
  const fieldStarts = (line: string): number[] => {
    const starts = [0];
    if (sep !== null) {
      for (let i = 0; i < line.length; i++) if (line[i] === sep) starts.push(i + 1);
      return starts;
    }
    for (let i = 1; i < line.length; i++) if (/\s/.test(line[i]) && !/\s/.test(line[i - 1])) starts.push(i);
    return starts;
  };
  const extract = (line: string, k: Key): string => {
    const st = fieldStarts(line);
    if (k.f1 > st.length) return '';
    let from = st[k.f1 - 1];
    if (k.opts.includes('b') || sep === null) {
      if (k.opts.includes('b')) while (from < line.length && /\s/.test(line[from])) from++;
    }
    from = Math.min(line.length, from + k.c1 - 1);
    let to = line.length;
    if (k.f2 !== Infinity) {
      if (k.f2 < st.length) to = k.c2 ? st[k.f2 - 1] + k.c2 : st[k.f2] - (sep !== null ? 1 : 0);
      if (k.c2 && k.f2 >= st.length) to = k.f2 === st.length ? Math.min(line.length, st[k.f2 - 1] + k.c2) : line.length;
    }
    return line.slice(from, Math.max(from, to));
  };
  const num = (s: string, human: boolean): number => {
    const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+))([KMGTP]?)/.exec(s);
    if (!m) return 0;
    return Number(m[1]) * (human && m[2] ? HUMAN[m[2]] : 1);
  };
  const compareBy = (a: string, b: string, opts: string): number => {
    let x = a;
    let y = b;
    if (opts.includes('b')) {
      x = x.trimStart();
      y = y.trimStart();
    }
    let c: number;
    if (opts.includes('n') || opts.includes('g') || opts.includes('h')) c = num(x, opts.includes('h')) - num(y, opts.includes('h'));
    else {
      if (opts.includes('f')) {
        x = x.toUpperCase();
        y = y.toUpperCase();
      }
      c = x < y ? -1 : x > y ? 1 : 0;
    }
    return opts.includes('r') ? -c : c;
  };
  const cmp = (a: string, b: string): number => {
    for (const k of keys.length ? keys : [{ f1: 1, c1: 1, f2: Infinity, c2: 0, opts: global }]) {
      const c = compareBy(keys.length ? extract(a, k) : a, keys.length ? extract(b, k) : b, k.opts);
      if (c) return c;
    }
    if (stable || unique) return 0;
    const c = a < b ? -1 : a > b ? 1 : 0;
    return global.includes('r') ? -c : c;
  };

  let text = '';
  if (files.length === 0) {
    if (ctx.stdin) {
      text = await ctx.stdin.readAll();
    } else {
      ctx.stderr.write('sort: missing file operand\n');
      return 1;
    }
  } else {
    for (const file of files) {
      const path = resolve(ctx.cwd, file);
      try {
        ctx.vfs.stat(path);
        if (isBinaryMime(getMimeType(path))) {
          ctx.stderr.write(`sort: ${file}: binary file, skipping\n`);
          continue;
        }
        text += ctx.vfs.readFileString(path);
      } catch (e) {
        if (e instanceof VFSError) {
          ctx.stderr.write(`sort: ${file}: ${e.message}\n`);
          return 1;
        }
        throw e;
      }
    }
  }

  let lines = text === '' ? [] : text.replace(/\n$/, '').split('\n');
  lines.sort(cmp);
  if (unique) lines = lines.filter((line, idx) => idx === 0 || cmp(lines[idx - 1], line) !== 0);
  const out = lines.length ? lines.join('\n') + '\n' : '';
  if (output !== null) ctx.vfs.writeFile(resolve(ctx.cwd, output), out);
  else ctx.stdout.write(out);
  return 0;
};

export default command;
