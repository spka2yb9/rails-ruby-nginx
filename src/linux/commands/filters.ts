/* よく使うフィルタで Lifo に無いもの（第6・16・19回）: od・paste・split・md5sum・sha512sum・cmp、diff のディレクトリ比べと -q
   ------------------------------------------------------------------ */
import type { LinuxRuntime } from '../runtime';
import { fail, out, parse, type Ctx } from './util';

/* ファイル（- や無しなら標準入力）をバイトで読む。読めなければエラーの文 */
async function bytes(rt: LinuxRuntime, ctx: Ctx, cmd: string, file?: string): Promise<Uint8Array | string> {
  if (!file || file === '-') return new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  const abs = rt.resolvePath(file, ctx.cwd);
  const m = rt.adapter.meta(abs);
  if (!m) return `${cmd}: ${file}: No such file or directory`;
  if (m.type === 'directory') return `${cmd}: ${file}: Is a directory`;
  if (rt.access('read', abs)) return `${cmd}: ${file}: Permission denied`;
  return ctx.vfs.readFile(abs);
}
const text = async (rt: LinuxRuntime, ctx: Ctx, cmd: string, file?: string) => {
  const b = await bytes(rt, ctx, cmd, file);
  return typeof b === 'string' ? b : { text: new TextDecoder().decode(b) };
};

/* ---- od: 1バイトずつ、8進数・16進数・文字で ---- */
async function od(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['A', 't', 'N', 'j']);
  let type = p.values.get('t') ?? (p.flags.has('c') ? 'c' : p.flags.has('x') ? 'x2' : p.flags.has('b') ? 'o1' : p.flags.has('d') ? 'u2' : 'o2');
  if (/^[xoud]$/.test(type)) type += type === 'x' || type === 'o' ? '2' : '4';
  if (!/^(c|a|[xoud][124])$/.test(type)) return fail(ctx, `od: invalid type string '${type}'`);
  const radix = p.values.get('A') ?? 'o';
  const all: Uint8Array[] = [];
  for (const f of p.operands.length ? p.operands : ['-']) {
    const b = await bytes(rt, ctx, 'od', f);
    if (typeof b === 'string') return fail(ctx, b);
    all.push(b);
  }
  let data = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of all) { data.set(b, at); at += b.length; }
  const skip = Number(p.values.get('j') ?? 0);
  data = data.subarray(skip, p.values.has('N') ? skip + Number(p.values.get('N')) : undefined);
  const addr = (n: number) => (radix === 'n' ? '' : radix === 'x' ? n.toString(16).padStart(6, '0') : radix === 'd' ? String(n).padStart(7, '0') : n.toString(8).padStart(7, '0'));
  const size = type === 'c' || type === 'a' ? 1 : Number(type[1]);
  const CHARS: Record<number, string> = { 0: '\\0', 7: '\\a', 8: '\\b', 9: '\\t', 10: '\\n', 11: '\\v', 12: '\\f', 13: '\\r' };
  const cell = (k: number): string => {
    if (type === 'c') { const c = data[k]; return (CHARS[c] ?? (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : c.toString(8).padStart(3, '0'))).padStart(4); }
    if (type === 'a') { const c = data[k] & 0x7f; return (c === 10 ? 'nl' : c === 32 ? 'sp' : c < 32 ? ['nul', 'soh', 'stx', 'etx', 'eot', 'enq', 'ack', 'bel', 'bs', 'ht', 'nl', 'vt', 'ff', 'cr'][c] ?? String(c) : String.fromCharCode(c)).padStart(4); }
    let v = 0;
    for (let j = size - 1; j >= 0; j--) v = v * 256 + (data[k + j] ?? 0);
    const base = type[0] === 'x' ? 16 : type[0] === 'o' ? 8 : 10;
    const w = base === 16 ? size * 2 : base === 8 ? [3, 6, 0, 11][size - 1] : [3, 5, 0, 10][size - 1];
    return ' ' + v.toString(base).padStart(base === 10 ? w : w, base === 10 ? ' ' : '0');
  };
  let s = '';
  for (let i = 0; i < data.length; i += 16) {
    const cells: string[] = [];
    for (let k = i; k < Math.min(i + 16, data.length); k += size) cells.push(cell(k));
    s += `${addr(i + skip)}${cells.join('')}\n`;
  }
  if (radix !== 'n') s += `${addr(data.length + skip)}\n`;
  return out(ctx, s), 0;
}

/* ---- paste: ファイルを横に並べる（-d 区切り、-s 1つのファイルを1行に） ---- */
async function paste(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['d']);
  const delims = (p.values.get('d') ?? '\t').replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\0/g, '') || '';
  const cols: string[][] = [];
  for (const f of p.operands.length ? p.operands : ['-']) {
    const t = await text(rt, ctx, 'paste', f);
    if (typeof t === 'string') return fail(ctx, t);
    cols.push(t.text.replace(/\n$/, '').split('\n'));
  }
  const join = (xs: string[]) => xs.map((x, i) => (i ? (delims[(i - 1) % Math.max(delims.length, 1)] ?? '') : '') + x).join('');
  if (p.flags.has('s')) return out(ctx, cols.map((c) => join(c) + '\n').join('')), 0;
  const n = Math.max(...cols.map((c) => c.length));
  return out(ctx, Array.from({ length: n }, (_, r) => join(cols.map((c) => c[r] ?? '')) + '\n').join('')), 0;
}

/* ---- split: 大きいファイルを小分けにする（-l 行数、-b 大きさ。名前は xaa・xab…、-d なら x00・x01…） ---- */
async function split(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['l', 'b', 'n', 'a']);
  const [file, prefix = 'x'] = p.operands;
  const b = await bytes(rt, ctx, 'split', file);
  if (typeof b === 'string') return fail(ctx, b.replace(/^split: (.*): No such/, "split: cannot open '$1' for reading: No such"));
  const chunks: Uint8Array[] = [];
  const size = p.values.get('b');
  if (size) {
    const m = /^(\d+)([KMG]?)B?$/i.exec(size);
    if (!m) return fail(ctx, `split: invalid number of bytes: '${size}'`);
    const n = Number(m[1]) * ({ '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 } as Record<string, number>)[m[2].toUpperCase()];
    for (let i = 0; i < b.length; i += n) chunks.push(b.subarray(i, i + n));
  } else {
    const lines = Number(p.values.get('l') ?? 1000);
    if (!(lines > 0)) return fail(ctx, `split: invalid number of lines: '${p.values.get('l')}'`);
    let start = 0, count = 0;
    for (let i = 0; i < b.length; i++) {
      if (b[i] === 10 && ++count === lines) { chunks.push(b.subarray(start, i + 1)); start = i + 1; count = 0; }
    }
    if (start < b.length) chunks.push(b.subarray(start));
  }
  const width = Number(p.values.get('a') ?? 2);
  const name = (k: number) => {
    if (p.flags.has('d')) return prefix + String(k).padStart(width, '0');
    let s = '';
    for (let j = 0, x = k; j < width; j++, x = Math.floor(x / 26)) s = String.fromCharCode(97 + (x % 26)) + s;
    return prefix + s;
  };
  for (const [k, c] of chunks.entries()) {
    try { ctx.vfs.writeFile(rt.resolvePath(name(k), ctx.cwd), c); } catch { return fail(ctx, `split: ${name(k)}: Permission denied`); }
    if (p.flags.has('verbose')) out(ctx, `creating file '${name(k)}'\n`);
  }
  return 0;
}

/* ---- md5sum・sha512sum: 中身のハッシュ（-c で、書いておいたハッシュと合うか確かめる） ---- */
function md5(data: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const len = data.length, total = ((len + 8) >> 6) + 1;
  const buf = new Uint8Array(total * 64);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total * 64 - 8, (len * 8) >>> 0, true);
  view.setUint32(total * 64 - 4, Math.floor(len / 2 ** 29), true);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let off = 0; off < buf.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(off + i * 4, true));
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const tmp = d; d = c; c = b;
      const x = (a + f + K[i] + M[g]) >>> 0, s = S[(i >> 4) * 4 + (i % 4)];
      b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0;
      a = tmp;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  return [a0, b0, c0, d0].map((w) => [0, 8, 16, 24].map((sh) => ((w >>> sh) & 0xff).toString(16).padStart(2, '0')).join('')).join('');
}
async function sha(algo: 'SHA-512' | 'SHA-1', data: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest(algo, new Uint8Array(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hasher(rt: LinuxRuntime, cmd: string, fn: (d: Uint8Array) => Promise<string> | string) {
  return async (ctx: Ctx): Promise<number> => {
    const p = parse(ctx.args);
    const files = p.operands.length ? p.operands : ['-'];
    let code = 0;
    if (p.flags.has('c') || p.flags.has('check')) {
      let bad = 0;
      for (const list of files) {
        const t = await text(rt, ctx, cmd, list);
        if (typeof t === 'string') { code = fail(ctx, t); continue; }
        for (const line of t.text.split('\n').filter(Boolean)) {
          const m = /^([0-9a-f]+) [ *](.+)$/.exec(line);
          if (!m) continue;
          const b = await bytes(rt, ctx, cmd, m[2]);
          if (typeof b === 'string') { out(ctx, `${m[2]}: FAILED open or read\n`); bad++; continue; }
          const ok = (await fn(b)) === m[1];
          if (!ok) bad++;
          if (!ok || !p.flags.has('quiet')) out(ctx, `${m[2]}: ${ok ? 'OK' : 'FAILED'}\n`);
        }
      }
      if (bad) ctx.stderr.write(`${cmd}: WARNING: ${bad} computed checksum${bad > 1 ? 's' : ''} did NOT match\n`);
      return bad ? 1 : code;
    }
    for (const f of files) {
      const b = await bytes(rt, ctx, cmd, f);
      if (typeof b === 'string') { code = fail(ctx, b); continue; }
      out(ctx, `${await fn(b)}  ${f}\n`);
    }
    return code;
  };
}

/* ---- cmp: 同じかどうかだけ（違えば、最初に違うところ） ---- */
async function cmp(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args);
  const [f1, f2] = p.operands;
  if (!f1) return fail(ctx, "cmp: missing operand after 'cmp'\ncmp: Try 'cmp --help' for more information.", 2);
  const a = await bytes(rt, ctx, 'cmp', f1), b = await bytes(rt, ctx, 'cmp', f2);
  if (typeof a === 'string') return fail(ctx, a, 2);
  if (typeof b === 'string') return fail(ctx, b, 2);
  let line = 1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return p.flags.has('s') ? 1 : (out(ctx, `${f1} ${f2 ?? '-'} differ: byte ${i + 1}, line ${line}\n`), 1);
    if (a[i] === 10) line++;
  }
  if (a.length === b.length) return 0;
  return p.flags.has('s') ? 1 : fail(ctx, `cmp: EOF on ${a.length < b.length ? f1 : f2} after byte ${Math.min(a.length, b.length)}, line ${line - 1}`, 1);
}

export async function registerFilters(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;
  a.define('od', (ctx) => od(rt, ctx));
  a.define('paste', (ctx) => paste(rt, ctx));
  a.define('split', (ctx) => split(rt, ctx));
  a.define('md5sum', hasher(rt, 'md5sum', md5));
  a.define('sha512sum', hasher(rt, 'sha512sum', (d) => sha('SHA-512', d)));
  a.define('sha1sum', hasher(rt, 'sha1sum', (d) => sha('SHA-1', d)));
  a.define('cmp', (ctx) => cmp(rt, ctx));

  /* diff -q は「違う」とだけ言う。ディレクトリどうしは、中のファイルを比べる（-r なら下の階層まで） */
  await a.wrap('diff', async (ctx, orig) => {
    const flags = ctx.args.filter((x) => /^-[a-zA-Z]+$/.test(x) || x.startsWith('--'));
    const f = new Set(flags.flatMap((x) => (x.startsWith('--') ? [x === '--brief' ? 'q' : x === '--recursive' ? 'r' : ''] : [...x.slice(1)])));
    const [x, y] = ctx.args.filter((v) => !flags.includes(v));
    if (!x || !y) return orig(ctx);
    const pass = flags.filter((v) => v !== '-q' && v !== '-r' && v !== '--brief' && v !== '--recursive').map((v) => v.replace(/[qr]/g, '')).filter((v) => v !== '-');
    const isDir = (p: string) => rt.adapter.meta(rt.resolvePath(p, ctx.cwd))?.type === 'directory';
    const same = async (p1: string, p2: string) => {
      const b1 = await bytes(rt, ctx, 'diff', p1), b2 = await bytes(rt, ctx, 'diff', p2);
      return typeof b1 !== 'string' && typeof b2 !== 'string' && b1.length === b2.length && b1.every((v, i) => v === b2[i]);
    };
    const pair = async (p1: string, p2: string, header: boolean): Promise<number> => {
      if (await same(p1, p2)) return 0;
      if (f.has('q')) return out(ctx, `Files ${p1} and ${p2} differ\n`), 1;
      if (header) out(ctx, `diff ${[...flags].join(' ')} ${p1} ${p2}\n`.replace(/ +/g, ' '));
      const sub: Ctx = Object.create(ctx);
      sub.args = [...pass, p1, p2];
      return orig(sub);
    };
    const dirs = async (d1: string, d2: string): Promise<number> => {
      const names = (d: string) => rt.adapter.entries(rt.resolvePath(d, ctx.cwd)).map((e) => e.name);
      const n1 = names(d1), n2 = names(d2);
      let code = 0;
      for (const n of [...new Set([...n1, ...n2])].sort()) {
        const p1 = `${d1.replace(/\/$/, '')}/${n}`, p2 = `${d2.replace(/\/$/, '')}/${n}`;
        if (!n2.includes(n)) { out(ctx, `Only in ${d1.replace(/\/$/, '')}: ${n}\n`); code = 1; continue; }
        if (!n1.includes(n)) { out(ctx, `Only in ${d2.replace(/\/$/, '')}: ${n}\n`); code = 1; continue; }
        if (isDir(p1) && isDir(p2)) { if (f.has('r')) code = Math.max(code, await dirs(p1, p2)); else out(ctx, `Common subdirectories: ${p1} and ${p2}\n`); continue; }
        code = Math.max(code, await pair(p1, p2, true));
      }
      return code;
    };
    if (isDir(x) && isDir(y)) return dirs(x, y);
    if (f.has('q')) return pair(x, y, false);
    return orig(ctx);
  });
}
