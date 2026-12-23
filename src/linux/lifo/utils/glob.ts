/* ワイルドカード。Lifo の glob.ts を作り直した。
   \ で逃がした文字 (引用符の中の * など)、[[:alpha:]] などの文字クラス、隠しファイル (* は . で始まる名前に当たらない)、
   書いた頭 (./ や ../) をそのまま残すこと、を足した */
import type { VFS } from '../kernel/vfs/index.js';
import { resolve } from './path.js';

/** POSIX の文字クラス → 正規表現の [] の中身 */
export const CLASSES: Record<string, string> = {
  alpha: 'a-zA-Z',
  digit: '0-9',
  alnum: 'a-zA-Z0-9',
  upper: 'A-Z',
  lower: 'a-z',
  space: ' \\t\\n\\r\\f\\v',
  blank: ' \\t',
  punct: '!-\\/:-@\\[-`{-~',
  xdigit: '0-9A-Fa-f',
  cntrl: '\\x00-\\x1f\\x7f',
  print: '\\x20-\\x7e',
  graph: '\\x21-\\x7e',
  word: '\\w',
};

const reEscape = (c: string) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

/** glob の型 → 正規表現の文字列 (前後の ^ $ は付けない) */
export function globToRegExp(p: string): string {
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\') {
      if (i + 1 < p.length) out += reEscape(p[++i]);
      else out += '\\\\';
    } else if (c === '*') out += '[\\s\\S]*';
    else if (c === '?') out += '[\\s\\S]';
    else if (c === '[') {
      const r = bracket(p, i);
      if (r) {
        out += r.re;
        i = r.end - 1;
      } else out += '\\[';
    } else out += reEscape(c);
  }
  return out;
}

/** [...] を正規表現の [...] に。閉じていなければ null。逆順の範囲 ([x-s]) は bash と同じく、どの文字にも合わない */
function bracket(p: string, start: number): { re: string; end: number } | null {
  let i = start + 1;
  let neg = false;
  if (p[i] === '!' || p[i] === '^') {
    neg = true;
    i++;
  }
  const items: string[] = [];
  const char = () => {
    if (p[i] === '\\' && i + 1 < p.length) i++;
    return p[i++];
  };
  let first = true;
  while (i < p.length && (p[i] !== ']' || first)) {
    first = false;
    const cls = /^\[:([a-z]+):\]/.exec(p.slice(i));
    if (cls && CLASSES[cls[1]]) {
      items.push(CLASSES[cls[1]]);
      i += cls[0].length;
      continue;
    }
    const c = char();
    if (p[i] === '-' && i + 1 < p.length && p[i + 1] !== ']') {
      i++;
      const d = char();
      if (c <= d) items.push(`${reEscape(c)}-${reEscape(d)}`);
      continue;
    }
    items.push(reEscape(c));
  }
  if (i >= p.length) return null;
  if (!items.length) return { re: neg ? '[\\s\\S]' : '(?!)', end: i + 1 };
  return { re: `[${neg ? '^' : ''}${items.join('')}]`, end: i + 1 };
}

const cache = new Map<string, RegExp>();
function compile(pattern: string): RegExp {
  let re = cache.get(pattern);
  if (!re) {
    try {
      re = new RegExp(`^${globToRegExp(pattern)}$`);
    } catch {
      re = /(?!)/; // 正規表現にできない型は、どれにも合わない
    }
    if (cache.size > 500) cache.clear();
    cache.set(pattern, re);
  }
  return re;
}

/** 文字列全体が型に当たるか (case、[[ == ]]、${v#pat} で使う) */
export function globMatch(pattern: string, text: string): boolean {
  return compile(pattern).test(text);
}

/** 逃がしていない * ? [ を含むか */
export function hasGlobChars(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '*' || s[i] === '?' || s[i] === '[') return true;
  }
  return false;
}

export function unescapeGlob(s: string): string {
  return s.replace(/\\(.)/g, '$1');
}

/** ファイル名に展開する。当たらなければ空の配列 (そのまま残すかは呼ぶ側が決める) */
export function expandGlob(pattern: string, cwd: string, vfs: VFS): string[] {
  const segs = pattern.split('/');
  const abs = pattern.startsWith('/');
  const isDir = (p: string) => {
    try {
      return vfs.stat(p).type === 'directory';
    } catch {
      return false;
    }
  };
  let cands = [{ path: abs ? '/' : cwd, out: abs ? '/' : '' }];
  const join = (out: string, name: string) => (out === '' ? name : out.endsWith('/') ? out + name : `${out}/${name}`);
  for (let k = abs ? 1 : 0; k < segs.length; k++) {
    const seg = segs[k];
    const last = k === segs.length - 1;
    if (seg === '') {
      if (last) cands = cands.filter((c) => isDir(c.path)).map((c) => ({ ...c, out: c.out.endsWith('/') ? c.out : c.out + '/' }));
      continue;
    }
    const next: typeof cands = [];
    if (!hasGlobChars(seg)) {
      const lit = unescapeGlob(seg);
      for (const c of cands) {
        const p = resolve(c.path, lit);
        if (last ? vfs.exists(p) : isDir(p)) next.push({ path: p, out: join(c.out, lit) });
      }
    } else {
      const re = compile(seg);
      for (const c of cands) {
        if (!isDir(c.path)) continue;
        const names = vfs.readdir(c.path).filter((e) => (seg.startsWith('.') || !e.name.startsWith('.')) && re.test(e.name) && (last || e.type === 'directory'));
        for (const e of names) next.push({ path: resolve(c.path, e.name), out: join(c.out, e.name) });
      }
    }
    cands = next;
  }
  return cands.map((c) => c.out).sort();
}
