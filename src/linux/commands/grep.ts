/* grep（自作）
   ------------------------------------------------------------------
   Lifo の grep は -o と -e の複数指定と -A / -B / -C が効かなかった。GNU grep と同じ書き方と表示で作り直す。
   基本の正規表現（BRE）・拡張（-E）・固定文字列（-F）、-i -v -c -n -o -w -x -l -L -h -H -q -s -m -r、
   前後の行（-A -B -C）、--include / --exclude、画面へ出すときの色（Ubuntu の alias grep='grep --color=auto' と同じ） */
import type { LinuxRuntime } from '../runtime';
import { fail, type Ctx } from './util';

const CLASSES: Record<string, string> = {
  alpha: 'a-zA-Z', digit: '0-9', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', space: ' \\t\\n\\r\\f\\v',
  blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f', cntrl: '\\x00-\\x1f', print: ' -~', graph: '!-~',
};

/* grep の正規表現を JavaScript の正規表現にする */
export function grepRegex(pattern: string, mode: 'basic' | 'extended' | 'fixed'): string {
  if (mode === 'fixed') return pattern.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  let s = pattern.replace(/\[:(\w+):\]/g, (all, k: string) => CLASSES[k] ?? all);
  if (mode === 'basic') {
    let outText = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length) {
        const n = s[++i];
        outText += '(){}|+?'.includes(n) ? n : n === '<' || n === '>' ? '\\b' : '\\' + n;
      } else if ('(){}|+?'.includes(c)) outText += '\\' + c;
      else if (c === '*' && (i === 0 || (i === 1 && s[0] === '^'))) outText += '\\*';   // 先頭の * はただの文字
      else outText += c;
    }
    s = outText;
  } else {
    s = s.replace(/\\[<>]/g, '\\b');
  }
  return s;
}

interface Hit { name: string; lines: string[]; matched: boolean[]; }

export async function grep(rt: LinuxRuntime, ctx: Ctx, fixedMode?: 'extended' | 'fixed'): Promise<number> {
  const patterns: string[] = [];
  const files: string[] = [];
  const f = new Set<string>();
  type Color = 'auto' | 'always' | 'never';
  let after = 0, before = 0, max = Infinity, color = 'auto' as Color;   // Ubuntu の alias grep='grep --color=auto' と同じ
  const include: string[] = [], exclude: string[] = [];
  const args = ctx.args;
  let noMore = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (noMore || !a.startsWith('-') || a === '-') { (patterns.length || f.has('e') || f.has('f') ? files : patterns).push(a); continue; }
    if (a === '--') { noMore = true; continue; }
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split(/=(.*)/s);
      const val = () => v ?? args[++i] ?? '';
      if (k === 'color' || k === 'colour') color = (v ?? 'auto') as Color;
      else if (k === 'include') include.push(val());
      else if (k === 'exclude') exclude.push(val());
      else if (k === 'regexp') { patterns.push(val()); f.add('e'); }
      else if (k === 'after-context') after = Number(val());
      else if (k === 'before-context') before = Number(val());
      else if (k === 'context') after = before = Number(val());
      else if (k === 'max-count') max = Number(val());
      else f.add({ 'ignore-case': 'i', 'invert-match': 'v', count: 'c', 'line-number': 'n', 'only-matching': 'o', 'word-regexp': 'w',
        'line-regexp': 'x', 'files-with-matches': 'l', 'files-without-match': 'L', 'no-filename': 'h', 'with-filename': 'H', quiet: 'q',
        silent: 'q', 'no-messages': 's', recursive: 'r', 'dereference-recursive': 'r', 'extended-regexp': 'E', 'fixed-strings': 'F' }[k] ?? k);
      continue;
    }
    for (let j = 1; j < a.length; j++) {
      const c = a[j];
      if ('ABCme'.includes(c)) {
        const v = a.slice(j + 1) || args[++i] || '';
        if (c === 'A') after = Number(v); else if (c === 'B') before = Number(v); else if (c === 'C') after = before = Number(v);
        else if (c === 'm') max = Number(v); else { patterns.push(v); f.add('e'); }
        break;
      }
      if (/\d/.test(c)) { after = before = Number(a.slice(j)); break; }   // grep -2 は -C 2
      f.add(c === 'R' ? 'r' : c);
    }
  }
  if (!patterns.length) return fail(ctx, "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", 2);
  const mode = fixedMode ?? (f.has('F') ? 'fixed' : f.has('E') ? 'extended' : 'basic');
  let re: RegExp;
  try {
    const body = patterns.flatMap((p) => p.split('\n')).map((p) => grepRegex(p, mode)).map((p) => (f.has('x') ? `^(?:${p})$` : f.has('w') ? `(?<![\\w])(?:${p})(?![\\w])` : p)).join('|');
    re = new RegExp(body, f.has('i') ? 'gi' : 'g');
  } catch {
    return fail(ctx, `grep: Unmatched ( or \\(`, 2);
  }
  const paint = color === 'always' || (color === 'auto' && rt.isTty(ctx));
  const C = paint ? { m: '\x1b[01;31m\x1b[K', fn: '\x1b[35m\x1b[K', ln: '\x1b[32m\x1b[K', se: '\x1b[36m\x1b[K', e: '\x1b[m\x1b[K' } : { m: '', fn: '', ln: '', se: '', e: '' };
  const glob = (g: string) => new RegExp('^' + g.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');

  /* 読むもの。-r ならディレクトリの中を全部 */
  let code = 1, errors = false;
  const hits: Hit[] = [];
  const say = (msg: string) => { errors = true; if (!f.has('s')) ctx.stderr.write(`grep: ${msg}\n`); };
  const read = (shown: string, abs: string, top: boolean) => {
    const m = rt.adapter.meta(abs);
    if (!m) { say(`${shown}: No such file or directory`); return; }
    if (m.type === 'directory') {
      if (!f.has('r')) { say(`${shown}: Is a directory`); return; }
      if (rt.access('list', abs) || rt.access('enter', abs)) { say(`${shown}: Permission denied`); return; }
      for (const e of rt.adapter.entries(abs).sort((x, y) => x.name.localeCompare(y.name))) read(shown === '' ? e.name : `${shown.replace(/\/$/, '')}/${e.name}`, abs === '/' ? `/${e.name}` : `${abs}/${e.name}`, false);
      return;
    }
    const base = abs.slice(abs.lastIndexOf('/') + 1);
    if (!top && ((include.length && !include.some((g) => glob(g).test(base))) || exclude.some((g) => glob(g).test(base)))) return;
    let text: string;
    try { text = ctx.vfs.readFileString(abs); } catch { say(`${shown}: Permission denied`); return; }
    const lines = text.split('\n');
    if (lines.at(-1) === '') lines.pop();
    hits.push({ name: shown, lines, matched: [] });
  };
  if (!files.length && f.has('r')) read('', ctx.cwd, true);
  else if (!files.length || (files.length === 1 && files[0] === '-')) {
    const text = (await ctx.stdin?.readAll()) ?? '';
    const lines = text.split('\n');
    if (lines.at(-1) === '') lines.pop();
    hits.push({ name: '(standard input)', lines, matched: [] });
  } else for (const file of files) read(file, rt.resolvePath(file, ctx.cwd), true);

  const withName = f.has('H') || (!f.has('h') && (hits.length > 1 || f.has('r')));
  const prefix = (h: Hit, n: number, sep: string) => (withName ? `${C.fn}${h.name}${C.e}${C.se}${sep}${C.e}` : '') + (f.has('n') ? `${C.ln}${n + 1}${C.e}${C.se}${sep}${C.e}` : '');
  const mark = (line: string) => (paint && !f.has('v') ? line.replace(re, (x) => `${C.m}${x}${C.e}`) : line);
  let text = '';
  let printedGroups = 0;
  for (const h of hits) {
    re.lastIndex = 0;
    let count = 0;
    h.matched = h.lines.map((l) => { re.lastIndex = 0; return re.test(l) !== f.has('v'); });
    const selected: number[] = [];
    for (let i = 0; i < h.lines.length && count < max; i++) if (h.matched[i]) { selected.push(i); count++; }
    if (count) code = 0;
    if (f.has('q')) { if (count) return 0; continue; }
    if (f.has('l')) { if (count) text += `${C.fn}${h.name}${C.e}\n`; continue; }
    if (f.has('L')) { if (!count) text += `${C.fn}${h.name}${C.e}\n`; continue; }
    if (f.has('c')) { text += (withName ? `${C.fn}${h.name}${C.e}${C.se}:${C.e}` : '') + `${count}\n`; continue; }
    if (f.has('o')) {
      if (f.has('v')) continue;
      for (const i of selected) for (const m of h.lines[i].match(re) ?? []) if (m) text += `${prefix(h, i, ':')}${C.m}${m}${C.e}\n`;
      continue;
    }
    /* 前後の行も出す。離れたかたまりのあいだには -- を入れる */
    let last = -1;
    const show = new Map<number, boolean>();   // 行番号 → 合った行か
    for (const i of selected) {
      for (let j = Math.max(0, i - before); j <= Math.min(h.lines.length - 1, i + after); j++) if (!show.has(j) || j === i) show.set(j, j === i || show.get(j) === true);
    }
    for (const i of selected) show.set(i, true);
    for (const j of [...show.keys()].sort((x, y) => x - y)) {
      if ((before || after) && ((last >= 0 && j > last + 1) || (last < 0 && printedGroups > 0))) text += `${C.se}--${C.e}\n`;
      text += `${prefix(h, j, show.get(j) ? ':' : '-')}${show.get(j) ? mark(h.lines[j]) : h.lines[j]}\n`;
      last = j;
    }
    if (show.size) printedGroups++;
  }
  ctx.stdout.write(text);
  return errors && code !== 0 ? 2 : errors && !f.has('q') ? 2 : code;
}
