/* 文字コード（第65回）: UTF-8・Shift_JIS・EUC-JP の読み書き
   ------------------------------------------------------------------
   読む（バイト → 文字）はブラウザと Node の TextDecoder に任せる。書く（文字 → バイト）は TextEncoder が UTF-8 しか知らないので、
   TextDecoder で2バイトの組み合わせを全部読んで、逆引きの表を作る（最初に使うときに1回だけ） */

export type Charset = 'utf-8' | 'shift_jis' | 'euc-jp' | 'utf-16le' | 'us-ascii';

/* iconv の -f / -t に書く名前（大文字小文字は問わない。//TRANSLIT などは無視する） */
const ALIASES: Record<string, Charset> = {
  'UTF-8': 'utf-8', UTF8: 'utf-8',
  SHIFT_JIS: 'shift_jis', 'SHIFT-JIS': 'shift_jis', SJIS: 'shift_jis', CP932: 'shift_jis', MS932: 'shift_jis', 'WINDOWS-31J': 'shift_jis',
  'EUC-JP': 'euc-jp', EUCJP: 'euc-jp',
  'UTF-16LE': 'utf-16le', 'UTF-16': 'utf-16le',
  ASCII: 'us-ascii', 'US-ASCII': 'us-ascii', 'ANSI_X3.4-1968': 'us-ascii',
};
export const charsetOf = (name: string): Charset | undefined => ALIASES[name.toUpperCase().replace(/\/\/.*$/, '')];
export const CHARSET_NAMES = ['ANSI_X3.4-1968', 'ASCII', 'CP932', 'EUC-JP', 'EUCJP', 'MS932', 'SHIFT-JIS', 'SHIFT_JIS', 'SJIS', 'US-ASCII', 'UTF-16', 'UTF-16LE', 'UTF-8', 'UTF8', 'WINDOWS-31J'];

const tables = new Map<Charset, Map<string, number[]>>();
function table(cs: 'shift_jis' | 'euc-jp'): Map<string, number[]> {
  let t = tables.get(cs);
  if (t) return t;
  t = new Map();
  const dec = new TextDecoder(cs, { fatal: true });
  const tryPut = (bytes: number[]) => {
    try {
      const ch = dec.decode(new Uint8Array(bytes));
      if ([...ch].length === 1 && !t!.has(ch)) t!.set(ch, bytes);
    } catch { /* その組み合わせは文字ではない */ }
  };
  if (cs === 'shift_jis') {
    for (let b = 0xa1; b <= 0xdf; b++) tryPut([b]);   // 半角カナ
    for (let a = 0x81; a <= 0xfc; a++) {
      if (a > 0x9f && a < 0xe0) continue;
      for (let b = 0x40; b <= 0xfc; b++) if (b !== 0x7f) tryPut([a, b]);
    }
  } else {
    for (let b = 0xa1; b <= 0xdf; b++) tryPut([0x8e, b]);
    for (let a = 0xa1; a <= 0xfe; a++) for (let b = 0xa1; b <= 0xfe; b++) tryPut([a, b]);
  }
  tables.set(cs, t);
  return t;
}

/* 文字 → バイト。その文字コードに無い文字は、位置（文字の数）を返す */
export function encode(text: string, cs: Charset): Uint8Array | { bad: number } {
  if (cs === 'utf-8') return new TextEncoder().encode(text);
  const out: number[] = [];
  let i = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (cs === 'us-ascii') return { bad: i };
    else if (cs === 'utf-16le') { const u = ch.length === 2 ? [ch.charCodeAt(0), ch.charCodeAt(1)] : [c]; for (const x of u) out.push(x & 0xff, x >> 8); }
    else {
      const b = table(cs).get(ch);
      if (!b) return { bad: i };
      out.push(...b);
    }
    i++;
  }
  if (cs === 'utf-16le' && out.length === 0) return new Uint8Array(0);
  return new Uint8Array(out);
}

/* バイト → 文字。読めないバイトがあれば、そのバイトの位置を返す */
export function decode(bytes: Uint8Array, cs: Charset): string | { bad: number } {
  if (cs === 'us-ascii') {
    const i = bytes.findIndex((b) => b > 0x7f);
    return i >= 0 ? { bad: i } : new TextDecoder().decode(bytes);
  }
  try {
    return new TextDecoder(cs, { fatal: true }).decode(bytes);
  } catch {
    /* どこで読めなくなったかを探す（本物の iconv の「position」） */
    for (let n = 1; n <= bytes.length; n++) {
      try { new TextDecoder(cs, { fatal: true }).decode(bytes.subarray(0, n)); } catch { if (n === bytes.length || !isPrefix(bytes.subarray(0, n), cs)) return { bad: Math.max(0, n - 1) }; }
    }
    return { bad: 0 };
  }
}
const isPrefix = (b: Uint8Array, cs: Charset) => {
  const last = b[b.length - 1];
  return cs === 'utf-8' ? last >= 0xc0 : cs === 'shift_jis' ? (last >= 0x81 && last <= 0x9f) || (last >= 0xe0 && last <= 0xfc) : last >= 0xa1 || last === 0x8e;
};

/* file コマンドの見分け方（libmagic と同じ言い方）。Shift_JIS は Non-ISO extended-ASCII、EUC-JP は ISO-8859 */
export function guessText(bytes: Uint8Array): { kind: string; mime: string } | null {
  if (bytes.some((b) => b < 0x20 && ![0x09, 0x0a, 0x0c, 0x0d, 0x1b].includes(b))) return null;
  const crlf = bytes.some((b, i) => b === 0x0d && bytes[i + 1] === 0x0a) ? ', with CRLF line terminators' : '';
  if (!bytes.some((b) => b > 0x7f)) return { kind: `ASCII text${crlf}`, mime: 'us-ascii' };
  if (typeof decode(bytes, 'utf-8') === 'string') return { kind: `Unicode text, UTF-8 text${crlf}`, mime: 'utf-8' };
  const euc = bytes.every((b, i) => b < 0x80 || (b >= 0xa1 && b <= 0xfe) || (b === 0x8e && i + 1 < bytes.length));
  if (euc) return { kind: `ISO-8859 text${crlf}`, mime: 'iso-8859-1' };
  return { kind: `Non-ISO extended-ASCII text${crlf}`, mime: 'unknown-8bit' };
}
