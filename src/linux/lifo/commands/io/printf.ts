/* printf (bash の組み込みと同じもの)。Lifo の printf.ts を作り直した。
   幅・精度・フラグ (%-10s %05d %.2f %*d)、%i %u %X %e %g %c %b %q、書式の繰り返し (引数が余ったら書式をもう一度)、
   'c (文字コード)、0x / 0 の数、数でない引数の誤り、\NNN \xHH \c を足した */
import type { Command } from '../types.js';

const ESC: Record<string, string> = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', '"': '"', "'": "'" };

/** \n などを文字に。%b の引数では \0NNN、書式では \NNN。\c で打ち切り */
export function backslash(s: string, inArg: boolean): { text: string; stop: boolean } {
  let text = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\' || i + 1 >= s.length) {
      text += c;
      continue;
    }
    const n = s[i + 1];
    let m: RegExpExecArray | null;
    if (n === 'c') return { text, stop: true };
    if (n in ESC && !(inArg && (n === '"' || n === "'"))) {
      text += ESC[n];
      i++;
    } else if ((m = (inArg ? /^0[0-7]{0,3}/ : /^[0-7]{1,3}/).exec(s.slice(i + 1)))) {
      text += String.fromCharCode(parseInt(m[0], 8) & 255);
      i += m[0].length;
    } else if (n === 'x' && (m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 2)))) {
      text += String.fromCharCode(parseInt(m[0], 16));
      i += 1 + m[0].length;
    } else if ((n === 'u' || n === 'U') && (m = new RegExp(`^[0-9a-fA-F]{1,${n === 'u' ? 4 : 8}}`).exec(s.slice(i + 2)))) {
      text += String.fromCodePoint(parseInt(m[0], 16));
      i += 1 + m[0].length;
    } else text += c;
  }
  return { text, stop: false };
}

/** bash の printf %q と同じ引用 */
export function shellQuote(s: string): string {
  if (s === '') return "''";
  if ([...s].some((c) => c.charCodeAt(0) < 32 || c === '\x7f')) {
    const body = [...s].map((c) => {
      const k = Object.entries(ESC).find(([, v]) => v === c && !'"E'.includes(c));
      if (c === "'") return "\\'";
      if (c === '\\') return '\\\\';
      if (k) return '\\' + k[0];
      const code = c.charCodeAt(0);
      return code < 32 || code === 127 ? '\\' + code.toString(8).padStart(3, '0') : c;
    });
    return `$'${body.join('')}'`;
  }
  return s.replace(/[^\w@%+=:,./-]/g, '\\$&');
}

function parseNum(arg: string, errors: string[], float = false): number {
  if (arg === '') return 0;
  const t = arg.trim();
  if (/^['"]/.test(t)) return t.length > 1 ? t.codePointAt(1)! : 0;
  if (float) {
    const v = Number(t);
    if (!Number.isNaN(v)) return v;
    const lead = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(t);
    errors.push(`printf: ${arg}: invalid number`);
    return lead ? Number(lead[0]) : 0;
  }
  let m: RegExpExecArray | null;
  if ((m = /^([+-]?)0[xX]([0-9a-fA-F]+)$/.exec(t))) return Number(m[1] + '1') * parseInt(m[2], 16);
  if ((m = /^([+-]?)0([0-7]+)$/.exec(t))) return Number(m[1] + '1') * parseInt(m[2], 8);
  if (/^[+-]?\d+$/.test(t)) return Number(t);
  const lead = /^[+-]?\d+/.exec(t);
  errors.push(`printf: ${arg}: invalid number`);
  return lead ? Number(lead[0]) : 0;
}

function pad(s: string, width: number, left: boolean, zero: boolean): string {
  if (s.length >= width) return s;
  if (left) return s + ' '.repeat(width - s.length);
  if (zero) {
    const sign = /^[+\- ]/.test(s) ? s[0] : '';
    const body = sign ? s.slice(1) : s;
    const prefix = /^0[xX]/.test(body) ? body.slice(0, 2) : '';
    return sign + prefix + '0'.repeat(width - s.length) + body.slice(prefix.length);
  }
  return ' '.repeat(width - s.length) + s;
}

function expo(v: number, prec: number, upper: boolean): string {
  const s = v.toExponential(prec).replace(/e([+-])(\d)$/, 'e$10$2');
  return upper ? s.toUpperCase() : s;
}

function general(v: number, prec: number, alt: boolean, upper: boolean): string {
  const p = prec === 0 ? 1 : prec;
  if (v === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(v)));
  let s: string;
  if (exp < -4 || exp >= p) {
    s = v.toExponential(p - 1);
    if (!alt) s = s.replace(/\.?0+e/, 'e');
    s = s.replace(/e([+-])(\d)$/, 'e$10$2');
  } else {
    s = v.toFixed(Math.max(0, p - 1 - exp));
    if (!alt && s.includes('.')) s = s.replace(/\.?0+$/, '');
  }
  return upper ? s.toUpperCase() : s;
}

/** 書式を当てた文字列と、数でなかった引数の誤り */
export function formatPrintf(fmt: string, args: string[]): { out: string; errors: string[] } {
  const errors: string[] = [];
  let out = '';
  let ai = 0;
  const next = () => (ai < args.length ? args[ai++] : undefined);
  do {
    const startAi = ai;
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c === '\\') {
        const m = /^\\(?:[0-7]{1,3}|x[0-9a-fA-F]{1,2}|u[0-9a-fA-F]{1,4}|U[0-9a-fA-F]{1,8}|.)/.exec(fmt.slice(i));
        const r = backslash(m![0], false);
        out += r.text;
        if (r.stop) return { out, errors };
        i += m![0].length - 1;
        continue;
      }
      if (c !== '%') {
        out += c;
        continue;
      }
      const spec = /^%([-+ #0']*)(\*|\d+)?(?:\.(\*|\d*))?([diouxXfFeEgGcsbq%])/.exec(fmt.slice(i));
      if (!spec) {
        errors.push(`printf: \`${fmt.slice(i + 1, i + 2) || '%'}': invalid format character`);
        return { out, errors };
      }
      i += spec[0].length - 1;
      const [, flags, w, p, conv] = spec;
      if (conv === '%') {
        out += '%';
        continue;
      }
      const width = w === '*' ? parseNum(next() ?? '', errors) : Number(w ?? 0);
      const precRaw = p === '*' ? String(parseNum(next() ?? '', errors)) : p;
      const prec = precRaw === undefined ? undefined : Number(precRaw || 0);
      const left = flags.includes('-') || width < 0;
      const zero = flags.includes('0') && !left;
      const sign = flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
      const alt = flags.includes('#');
      const arg = next();
      let s: string;
      switch (conv) {
        case 's':
          s = arg ?? '';
          if (prec !== undefined) s = s.slice(0, prec);
          break;
        case 'b': {
          const r = backslash(arg ?? '', true);
          s = r.text;
          if (prec !== undefined) s = s.slice(0, prec);
          if (r.stop) return { out: out + pad(s, Math.abs(width), left, false), errors };
          break;
        }
        case 'q':
          s = shellQuote(arg ?? '');
          break;
        case 'c':
          s = (arg ?? '').slice(0, 1);
          break;
        case 'd':
        case 'i':
        case 'u': {
          let v = Math.trunc(parseNum(arg ?? '', errors));
          if (conv === 'u' && v < 0) v = Number(BigInt.asUintN(64, BigInt(v)));
          s = String(Math.abs(v));
          if (prec !== undefined) s = s.padStart(prec, '0');
          s = (v < 0 ? '-' : sign) + s;
          break;
        }
        case 'o':
        case 'x':
        case 'X': {
          let v = Math.trunc(parseNum(arg ?? '', errors));
          if (v < 0) v = Number(BigInt.asUintN(64, BigInt(v)));
          s = v.toString(conv === 'o' ? 8 : 16);
          if (conv === 'X') s = s.toUpperCase();
          if (prec !== undefined) s = s.padStart(prec, '0');
          if (alt && v !== 0) s = (conv === 'o' ? '0' : conv === 'x' ? '0x' : '0X') + s;
          break;
        }
        default: {
          const v = parseNum(arg ?? '', errors, true);
          const pr = prec ?? 6;
          if (conv === 'f' || conv === 'F') s = Math.abs(v).toFixed(pr);
          else if (conv === 'e' || conv === 'E') s = expo(Math.abs(v), pr, conv === 'E');
          else s = general(Math.abs(v), pr, alt, conv === 'G');
          s = (v < 0 || Object.is(v, -0) ? '-' : sign) + s;
        }
      }
      out += pad(s, Math.abs(width), left, zero && !'sbqc'.includes(conv) && (prec === undefined || !'diouxX'.includes(conv)));
    }
    if (ai === startAi) break;
  } while (ai < args.length);
  return { out, errors };
}

const command: Command = async (ctx) => {
  if (ctx.args.length === 0) {
    ctx.stderr.write('printf: usage: printf [-v var] format [arguments]\n');
    return 2;
  }
  const args = ctx.args[0] === '--' ? ctx.args.slice(1) : ctx.args;
  const { out, errors } = formatPrintf(args[0] ?? '', args.slice(1));
  ctx.stdout.write(out);
  for (const e of errors) ctx.stderr.write(e + '\n');
  return errors.length ? 1 : 0;
};

export default command;
