/* コマンドを書くための小道具 */
import { now as clockNow } from '../clock';
import type { CommandContext } from '../lifoAdapter';

export type Ctx = CommandContext;

export interface Parsed {
  flags: Set<string>;
  values: Map<string, string>;
  operands: string[];
}

/* -la のようにまとめて書ける。withValue に入れた旗は、うしろの1語（または -uVALUE / --x=VALUE）を値に取る */
export function parse(args: string[], withValue: string[] = []): Parsed {
  const flags = new Set<string>(), values = new Map<string, string>(), operands: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { operands.push(...args.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const key = eq < 0 ? a.slice(2) : a.slice(2, eq);
      if (withValue.includes(key)) values.set(key, eq < 0 ? args[++i] ?? '' : a.slice(eq + 1));
      else flags.add(key);
      continue;
    }
    if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        if (withValue.includes(a[j])) { values.set(a[j], a.slice(j + 1) || (args[++i] ?? '')); break; }
        flags.add(a[j]);
      }
      continue;
    }
    operands.push(a);
  }
  return { flags, values, operands };
}

export const out = (ctx: Pick<Ctx, 'stdout'>, s: string) => { ctx.stdout.write(s); };

/* エラーを書いて終了コードを返す。return fail(ctx, '...') と書けるように */
export const fail = (ctx: Pick<Ctx, 'stderr'>, msg: string, code = 1) => {
  ctx.stderr.write(msg.endsWith('\n') ? msg : msg + '\n');
  return code;
};

/* ls -h / df -h の単位表記（1024 で割る） */
export function human(n: number): string {
  const units = ['K', 'M', 'G', 'T'];
  if (n < 1024) return String(n);
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return (v < 10 ? (Math.ceil(v * 10) / 10).toFixed(1) : String(Math.ceil(v))) + units[i];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');

/* ls -l の日付。半年以内なら時刻、それより古ければ年 */
export function lsDate(ms: number, now = clockNow()): string {
  const d = new Date(ms);
  const day = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, ' ')}`;
  return Math.abs(now - ms) < 182 * 86400e3 ? `${day} ${p2(d.getHours())}:${p2(d.getMinutes())}` : `${day}  ${d.getFullYear()}`;
}

/* stat の日付（2026-09-30 12:34:56.000000000 +0900） */
export function isoDate(ms: number): string {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const tz = `${off >= 0 ? '+' : '-'}${p2(Math.floor(Math.abs(off) / 60))}${p2(Math.abs(off) % 60)}`;
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}.000000000 ${tz}`;
}

/* 画面上の幅。全角は2文字分 */
export const width = (s: string) => [...s].reduce((w, c) => w + (c.codePointAt(0)! >= 0x1100 ? 2 : 1), 0);
