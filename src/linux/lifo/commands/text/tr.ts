/* tr (GNU と同じ)。Lifo の tr.ts は \n \t も [:upper:] も読めなかったので作り直した。
   \n \t \\ \NNN、a-z、[:alpha:] などの文字クラス、[c*n] [c*]、-d -s -c -t */
import type { Command } from '../types.js';

const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\' };
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => String.fromCharCode(a + i));
const CLASSES: Record<string, string[]> = {
  upper: range(65, 90),
  lower: range(97, 122),
  digit: range(48, 57),
  alpha: [...range(65, 90), ...range(97, 122)],
  alnum: [...range(48, 57), ...range(65, 90), ...range(97, 122)],
  space: ['\t', '\n', '\v', '\f', '\r', ' '],
  blank: ['\t', ' '],
  punct: [...range(33, 47), ...range(58, 64), ...range(91, 96), ...range(123, 126)],
  xdigit: [...range(48, 57), ...range(65, 70), ...range(97, 102)],
  cntrl: [...range(0, 31), '\x7f'],
  print: range(32, 126),
  graph: range(33, 126),
};

/** SET を文字の並びに。fill は [c*] (SET2 を SET1 の長さまで c で埋める) の位置 */
function parseSet(s: string): { chars: string[]; fill?: { at: number; c: string } } | string {
  const chars: string[] = [];
  let fill: { at: number; c: string } | undefined;
  let i = 0;
  const one = (): string => {
    if (s[i] === '\\' && i + 1 < s.length) {
      const m = /^[0-7]{1,3}/.exec(s.slice(i + 1));
      if (m) {
        i += 1 + m[0].length;
        return String.fromCharCode(parseInt(m[0], 8));
      }
      i += 2;
      return ESC[s[i - 1]] ?? s[i - 1];
    }
    return s[i++];
  };
  while (i < s.length) {
    let m: RegExpExecArray | null;
    if ((m = /^\[:([a-z]+):\]/.exec(s.slice(i)))) {
      if (!CLASSES[m[1]]) return `invalid character class '${m[1]}'`;
      chars.push(...CLASSES[m[1]]);
      i += m[0].length;
      continue;
    }
    if ((m = /^\[=(.)=\]/.exec(s.slice(i)))) {
      chars.push(m[1]);
      i += m[0].length;
      continue;
    }
    if ((m = /^\[(\\?[^\]])\*(\d*)\]/.exec(s.slice(i)))) {
      const c = m[1].length === 2 ? ESC[m[1][1]] ?? m[1][1] : m[1];
      if (m[2]) chars.push(...Array(Number(m[2])).fill(c));
      else fill = { at: chars.length, c };
      i += m[0].length;
      continue;
    }
    const c = one();
    if (s[i] === '-' && i + 1 < s.length) {
      i++;
      const d = one();
      if (d < c) return `range-endpoints of '${c}-${d}' are in reverse collating sequence order`;
      chars.push(...range(c.charCodeAt(0), d.charCodeAt(0)));
    } else chars.push(c);
  }
  return { chars, fill };
}

const command: Command = async (ctx) => {
  let del = false;
  let squeeze = false;
  let complement = false;
  let truncate = false;
  const sets: string[] = [];
  let opts = true;
  for (const a of ctx.args) {
    if (opts && a === '--') { opts = false; continue; }
    if (opts && /^-[dscCt]+$/.test(a)) {
      for (const c of a.slice(1)) {
        if (c === 'd') del = true;
        else if (c === 's') squeeze = true;
        else if (c === 't') truncate = true;
        else complement = true;
      }
      continue;
    }
    if (opts && /^--(delete|squeeze-repeats|complement|truncate-set1)$/.test(a)) {
      if (a === '--delete') del = true;
      else if (a === '--squeeze-repeats') squeeze = true;
      else if (a === '--complement') complement = true;
      else truncate = true;
      continue;
    }
    sets.push(a);
  }
  const fail = (msg: string) => {
    ctx.stderr.write(`tr: ${msg}\nTry 'tr --help' for more information.\n`);
    return 1;
  };
  if (!sets.length) return fail('missing operand');
  const translate = !del && sets.length >= 2;
  if (!del && !squeeze && sets.length < 2) return fail(`missing operand after '${sets[0]}'\nTwo strings must be given when translating.`);
  if (sets.length > (del && !squeeze ? 1 : 2)) return fail(`extra operand '${sets[del && !squeeze ? 1 : 2]}'`);
  const p1 = parseSet(sets[0]);
  if (typeof p1 === 'string') return fail(p1);
  const p2 = sets[1] === undefined ? null : parseSet(sets[1]);
  if (typeof p2 === 'string') return fail(p2);
  const in1 = new Set(p1.chars);
  const member1 = (c: string) => (complement ? !in1.has(c) : in1.has(c));

  const text = ctx.stdin ? await ctx.stdin.readAll() : '';
  let out = '';
  if (translate && p2) {
    let from = p1.chars;
    if (complement) from = range(0, 255).filter((c) => !in1.has(c));
    let to = p2.chars;
    if (p2.fill) to = [...to.slice(0, p2.fill.at), ...Array(Math.max(0, from.length - to.length)).fill(p2.fill.c), ...to.slice(p2.fill.at)];
    if (truncate) from = from.slice(0, to.length);
    if (!to.length) return fail('when not truncating set1, string2 must be non-empty');
    const map = new Map<string, string>();
    from.forEach((c, i) => map.set(c, to[Math.min(i, to.length - 1)]));
    for (const c of text) out += map.get(c) ?? c;
  } else if (del) {
    for (const c of text) if (!member1(c)) out += c;
  } else out = text;
  if (squeeze) {
    const sq = new Set(translate || del ? (p2?.chars ?? []) : complement ? [] : p1.chars);
    const isSq = (c: string) => (translate || del ? sq.has(c) : member1(c));
    let r = '';
    for (const c of out) if (!(isSq(c) && r.endsWith(c))) r += c;
    out = r;
  }
  ctx.stdout.write(out);
  return 0;
};

export default command;
