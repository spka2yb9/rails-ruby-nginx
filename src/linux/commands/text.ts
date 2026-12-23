/* テキスト処理: awk / sort / cut / xargs / grep（自作）と、tr・sed の補強
   ------------------------------------------------------------------
   Lifo の sort は -k -t が効かず、cut は -c が無く、xargs はコマンドを動かさずに表示するだけ、
   awk は条件や計算を書くと黙って空を返していた。 */
import type { LinuxRuntime } from '../runtime';
import { AwkError, runAwk } from './awk';
import { grep } from './grep';
import { fail, out, parse, type Ctx } from './util';

const unescape = (s: string) => s.replace(/\\([0-7]{1,3}|.)/g, (_, c: string) => (/^[0-7]+$/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ n: '\n', t: '\t', '\\': '\\', r: '\r' } as Record<string, string>)[c] ?? c));

/* ファイル（無ければ標準入力）の中身を読む。読めなければ null（エラーはもう書いた） */
async function inputs(rt: LinuxRuntime, ctx: Ctx, cmd: string, files: string[]): Promise<string[] | null> {
  if (!files.length || (files.length === 1 && files[0] === '-')) return [(await ctx.stdin?.readAll()) ?? ''];
  const texts: string[] = [];
  for (const f of files) {
    try {
      texts.push(ctx.vfs.readFileString(rt.resolvePath(f, ctx.cwd)));
    } catch (e) {
      const why = /EACCES/.test(String(e)) ? 'Permission denied' : /EISDIR/.test(String(e)) ? 'Is a directory' : 'No such file or directory';
      fail(ctx, `${cmd}: ${f}: ${why}`, 2);
      return null;
    }
  }
  return texts;
}

const linesOf = (texts: string[]) => texts.flatMap((t) => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; });

async function awk(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const args = [...ctx.args];
  let fs: string | undefined;
  const vars: Record<string, string> = {};
  while (args.length && args[0].startsWith('-') && args[0] !== '-') {
    const a = args.shift()!;
    if (a === '--') break;
    if (a.startsWith('-F')) fs = unescape(a.length > 2 ? a.slice(2) : args.shift() ?? ' ');
    else if (a.startsWith('-v')) { const kv = a.length > 2 ? a.slice(2) : args.shift() ?? ''; const i = kv.indexOf('='); vars[kv.slice(0, i)] = unescape(kv.slice(i + 1)); }
    else return fail(ctx, `awk: not an option: ${a}`, 2);
  }
  const program = args.shift();
  if (program === undefined) return fail(ctx, 'usage: awk [-F value] [-v var=value] \'program text\' [file ...]', 2);
  const texts = await inputs(rt, ctx, 'awk', args);
  if (!texts) return 2;
  try {
    out(ctx, runAwk(program, texts, { fs, vars }));
    return 0;
  } catch (e) {
    return fail(ctx, `awk: ${e instanceof AwkError ? e.message : String(e)}`, 2);
  }
}

/* ---- sort ---- */

interface Key { start: number; end?: number; n: boolean; r: boolean; f: boolean; h: boolean }

function parseKey(spec: string, g: { n: boolean; r: boolean; f: boolean; h: boolean }): Key | null {
  const m = /^(\d+)(?:\.\d+)?([nrfhb]*)(?:,(\d+)(?:\.\d+)?([nrfhb]*))?$/.exec(spec);
  if (!m) return null;
  const flags = (m[2] ?? '') + (m[4] ?? '');
  const own = /[nrfh]/.test(flags);
  return { start: Number(m[1]), end: m[3] ? Number(m[3]) : undefined, n: own ? flags.includes('n') : g.n, r: own ? flags.includes('r') : g.r, f: own ? flags.includes('f') : g.f, h: own ? flags.includes('h') : g.h };
}

const humanValue = (s: string) => {
  const m = /^\s*([-+]?\d*\.?\d+)\s*([KMGTP]?)/i.exec(s);
  return m ? Number(m[1]) * 1024 ** ' KMGTP'.indexOf((m[2] || ' ').toUpperCase()) : 0;
};

function sortLines(lines: string[], keys: Key[], sep: string | undefined, g: { n: boolean; r: boolean; f: boolean; h: boolean; u: boolean }): string[] {
  const fieldsOf = (l: string) => (sep !== undefined ? l.split(sep) : l.trim().split(/\s+/));
  const keyOf = (l: string, k: Key) => {
    const f = fieldsOf(l);
    return f.slice(k.start - 1, k.end ?? f.length).join(sep ?? ' ');
  };
  const cmp = (a: string, b: string, o: { n: boolean; f: boolean; h: boolean }) => {
    if (o.h) return humanValue(a) - humanValue(b);
    if (o.n) return (parseFloat(a) || 0) - (parseFloat(b) || 0);
    const x = o.f ? a.toUpperCase() : a, y = o.f ? b.toUpperCase() : b;
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const all = keys.length ? keys : [{ start: 1, end: undefined, ...g, whole: true } as Key & { whole?: boolean }];
  const compare = (a: string, b: string) => {
    for (const k of all) {
      const x = (k as { whole?: boolean }).whole ? a : keyOf(a, k), y = (k as { whole?: boolean }).whole ? b : keyOf(b, k);
      const c = cmp(x, y, k);
      if (c !== 0) return k.r ? -c : c;
    }
    return 0;
  };
  let sorted = [...lines].sort((a, b) => {
    const c = compare(a, b);
    if (c !== 0 || g.u) return c;
    /* キーが同じなら行全体で比べる（GNU の最後の決め手） */
    const d = a < b ? -1 : a > b ? 1 : 0;
    return g.r && !keys.length ? -d : d;
  });
  if (g.u) sorted = sorted.filter((l, i) => i === 0 || compare(sorted[i - 1], l) !== 0);
  return sorted;
}

async function sort(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['k', 't', 'o', 'key', 'field-separator', 'output']);
  const f = p.flags;
  const g = { n: f.has('n'), r: f.has('r'), f: f.has('f'), h: f.has('h'), u: f.has('u') };
  const keys: Key[] = [];
  /* -k は何度でも書けるので、parse とは別に順番どおり拾う */
  for (let i = 0; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    const spec = a === '-k' || a === '--key' ? ctx.args[++i] : a.startsWith('-k') ? a.slice(2) : a.startsWith('--key=') ? a.slice(6) : undefined;
    if (spec === undefined) continue;
    const k = parseKey(spec, g);
    if (!k) return fail(ctx, `sort: invalid number at field start: invalid count at start of '${spec}'`, 2);
    keys.push(k);
  }
  const sepRaw = p.values.get('t') ?? p.values.get('field-separator');
  const sep = sepRaw !== undefined ? unescape(sepRaw) : undefined;
  const texts = await inputs(rt, ctx, 'sort', p.operands);
  if (!texts) return 2;
  const text = sortLines(linesOf(texts), keys, sep, g).map((l) => l + '\n').join('');
  const dest = p.values.get('o') ?? p.values.get('output');
  if (dest) {
    try { ctx.vfs.writeFile(rt.resolvePath(dest, ctx.cwd), text); } catch { return fail(ctx, `sort: open failed: ${dest}: Permission denied`, 2); }
    return 0;
  }
  out(ctx, text);
  return 0;
}

/* ---- cut ---- */

function parseList(spec: string): ((i: number) => boolean) | null {
  const parts = spec.split(',').map((x) => /^(\d*)(-?)(\d*)$/.exec(x));
  if (parts.some((m) => !m || (!m[1] && !m[3]))) return null;
  return (i) => parts.some((m) => {
    const [, a, dash, b] = m!;
    if (!dash) return i === Number(a);
    return i >= (a ? Number(a) : 1) && i <= (b ? Number(b) : Infinity);
  });
}

async function cut(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['d', 'f', 'c', 'b', 'delimiter', 'fields', 'characters']);
  const fieldSpec = p.values.get('f') ?? p.values.get('fields');
  const charSpec = p.values.get('c') ?? p.values.get('b') ?? p.values.get('characters');
  if (!fieldSpec && !charSpec) return fail(ctx, "cut: you must specify a list of bytes, characters, or fields\nTry 'cut --help' for more information.");
  const pick = parseList((fieldSpec ?? charSpec)!);
  if (!pick) return fail(ctx, `cut: invalid field range\nTry 'cut --help' for more information.`);
  const delim = unescape(p.values.get('d') ?? p.values.get('delimiter') ?? '\t');
  if (fieldSpec && [...delim].length !== 1) return fail(ctx, 'cut: the delimiter must be a single character');
  const texts = await inputs(rt, ctx, 'cut', p.operands);
  if (!texts) return 1;
  const rows = linesOf(texts).map((line) => {
    if (charSpec) return [...line].filter((_, i) => pick(i + 1)).join('');
    if (!line.includes(delim)) return line;   // 区切り文字の無い行はそのまま（GNU と同じ）
    return line.split(delim).filter((_, i) => pick(i + 1)).join(delim);
  });
  out(ctx, rows.map((r) => r + '\n').join(''));
  return 0;
}

/* ---- xargs ---- */

async function xargs(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const args = [...ctx.args];
  let perCall = Infinity, repl: string | undefined;
  while (args.length && args[0].startsWith('-')) {
    const a = args.shift()!;
    if (a === '-n') perCall = Number(args.shift());
    else if (a.startsWith('-n')) perCall = Number(a.slice(2));
    else if (a === '-I') repl = args.shift();
    else if (a.startsWith('-I')) repl = a.slice(2);
    else if (a === '--') break;
    else return fail(ctx, `xargs: invalid option -- '${a.replace(/^-+/, '')}'`);
  }
  const cmd = args.length ? args : ['echo'];
  const text = (await ctx.stdin?.readAll()) ?? '';
  let code = 0;
  if (repl !== undefined) {
    for (const line of text.split('\n').filter((l) => l.trim())) {
      code = Math.max(code, await rt.invoke(ctx, cmd.map((a) => a.split(repl).join(line.trim()))));
    }
    return code;
  }
  const words = text.match(/"[^"]*"|'[^']*'|\S+/g)?.map((w) => w.replace(/^["']|["']$/g, '')) ?? [];
  if (!words.length && perCall === Infinity) return rt.invoke(ctx, cmd);
  for (let i = 0; i < words.length; i += perCall === Infinity ? words.length : perCall) {
    code = Math.max(code, await rt.invoke(ctx, [...cmd, ...words.slice(i, perCall === Infinity ? undefined : i + perCall)]));
  }
  return code === 0 ? 0 : 123;
}

export async function registerText(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;
  a.define('awk', (ctx) => awk(rt, ctx));
  a.define('sort', (ctx) => sort(rt, ctx));
  a.define('cut', (ctx) => cut(rt, ctx));
  a.define('xargs', (ctx) => xargs(rt, ctx));
  a.define('grep', (ctx) => grep(rt, ctx));
  /* egrep / fgrep は古い名前。今の GNU grep と同じく注意を出してから動く */
  a.define('egrep', (ctx) => { ctx.stderr.write('egrep: warning: egrep is obsolescent; using grep -E\n'); return grep(rt, ctx, 'extended'); });
  a.define('fgrep', (ctx) => { ctx.stderr.write('fgrep: warning: fgrep is obsolescent; using grep -F\n'); return grep(rt, ctx, 'fixed'); });

  /* tr: \t などのエスケープと、[:upper:] のような文字クラスを、Lifo の tr がわかる形にしてから渡す */
  await a.wrap('tr', (ctx, orig) => {
    const CLASSES: Record<string, string> = { '[:lower:]': 'a-z', '[:upper:]': 'A-Z', '[:digit:]': '0-9', '[:space:]': ' \t\n', '[:alpha:]': 'a-zA-Z', '[:alnum:]': 'a-zA-Z0-9' };
    const sub: Ctx = Object.create(ctx);
    sub.args = ctx.args.map((x) => (x.startsWith('-') ? x : unescape(x.replace(/\[:[a-z]+:\]/g, (c) => CLASSES[c] ?? c))));
    return orig(sub);
  });

  /* sed -i.bak: Lifo の sed は -i のうしろの拡張子を無視するので、先にバックアップを作ってから -i で動かす */
  await a.wrap('sed', async (ctx, orig) => {
    const i = ctx.args.findIndex((x) => /^-i.+/.test(x) || x.startsWith('--in-place='));
    if (i < 0) return orig(ctx);
    const suffix = ctx.args[i].startsWith('--in-place=') ? ctx.args[i].slice(11) : ctx.args[i].slice(2);
    const rest = ctx.args.filter((_, j) => j !== i);
    const scripted = rest.includes('-e') || rest.includes('-f');
    const positional = rest.filter((x, j) => !x.startsWith('-') && !['-e', '-f'].includes(rest[j - 1]));
    for (const f of scripted ? positional : positional.slice(1)) {
      const abs = rt.resolvePath(f, ctx.cwd);
      try { ctx.vfs.writeFile(abs + suffix, ctx.vfs.readFileString(abs)); } catch { /* 読めなければ sed 本体が怒る */ }
    }
    const sub: Ctx = Object.create(ctx);
    sub.args = ['-i', ...rest];
    return orig(sub);
  });
}
