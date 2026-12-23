/* 文字コードのコマンド（第65回）: iconv / hexdump -C
   ------------------------------------------------------------------
   ponytail: パイプはバイトではなく文字列を運ぶので、UTF-8 以外に変えた結果は -o でファイルに書く（画面やリダイレクトには、化けたまま出す） */
import { CHARSET_NAMES, charsetOf, decode, encode } from '../charset';
import type { LinuxRuntime } from '../runtime';
import { fail, out, parse, type Ctx } from './util';

async function input(rt: LinuxRuntime, ctx: Ctx, files: string[]): Promise<Uint8Array | string> {
  if (!files.length) return new TextEncoder().encode((await ctx.stdin?.readAll()) ?? '');
  const parts: Uint8Array[] = [];
  for (const f of files) {
    try { parts.push(ctx.vfs.readFile(rt.resolvePath(f, ctx.cwd))); } catch { return `cannot open input file \`${f}': ${rt.adapter.meta(rt.resolvePath(f, ctx.cwd)) ? 'Permission denied' : 'No such file or directory'}`; }
  }
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

async function iconv(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['f', 't', 'o']);
  if (p.flags.has('l') || ctx.args.includes('--list')) return out(ctx, `The following list contains all the coded character sets known.\n\n  ${CHARSET_NAMES.join(', ')}\n`), 0;
  const fromName = p.values.get('f') ?? 'UTF-8', toName = p.values.get('t') ?? 'UTF-8';
  const from = charsetOf(fromName), to = charsetOf(toName);
  if (!from || !to) {
    const bad = !from && !to ? `from \`${fromName}' to \`${toName}'` : !from ? `from \`${fromName}'` : `to \`${toName}'`;
    return fail(ctx, `iconv: conversion ${bad} ${!from && !to ? 'is ' : ''}unsupported\nTry \`iconv --help' or \`iconv --usage' for more information.`);
  }
  const bytes = await input(rt, ctx, p.operands);
  if (typeof bytes === 'string') return fail(ctx, `iconv: ${bytes}`);
  const text = decode(bytes, from);
  if (typeof text !== 'string') return fail(ctx, `iconv: illegal input sequence at position ${text.bad}`);
  const result = encode(text, to);
  if (!(result instanceof Uint8Array)) return fail(ctx, `iconv: cannot convert\niconv: unable to start conversion at position ${result.bad}`);
  const dest = p.values.get('o');
  if (dest) {
    try { ctx.vfs.writeFile(rt.resolvePath(dest, ctx.cwd), result); } catch { return fail(ctx, `iconv: cannot open output file: Permission denied`); }
    return 0;
  }
  ctx.stdout.write(to === 'utf-8' ? text : new TextDecoder().decode(result));
  return 0;
}

/* hexdump -C: 16 バイトずつ、16進数と、読める文字 */
async function hexdump(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['n']);
  const bytes = await input(rt, ctx, p.operands);
  if (typeof bytes === 'string') return fail(ctx, `hexdump: ${p.operands[0]}: No such file or directory`);
  const data = p.values.has('n') ? bytes.subarray(0, Number(p.values.get('n'))) : bytes;
  const hex = (n: number, w: number) => n.toString(16).padStart(w, '0');
  let text = '';
  if (!p.flags.has('C')) {
    for (let i = 0; i < data.length; i += 16) {
      const words: string[] = [];
      for (let j = i; j < Math.min(i + 16, data.length); j += 2) words.push(hex((data[j + 1] ?? 0) << 8 | data[j], 4));
      text += `${hex(i, 7)} ${words.join(' ')}\n`;
    }
    return out(ctx, text + (data.length ? `${hex(data.length, 7)}\n` : '')), 0;
  }
  for (let i = 0; i < data.length; i += 16) {
    const row = data.subarray(i, i + 16);
    const cells = Array.from({ length: 16 }, (_, j) => (j < row.length ? hex(row[j], 2) : '  '));
    text += `${hex(i, 8)}  ${cells.slice(0, 8).join(' ')}  ${cells.slice(8).join(' ')}  |${[...row].map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('')}|\n`;
  }
  return out(ctx, text + (data.length ? `${hex(data.length, 8)}\n` : '')), 0;
}

export function registerEncoding(rt: LinuxRuntime): void {
  rt.adapter.define('iconv', (ctx) => iconv(rt, ctx));
  rt.adapter.define('hexdump', (ctx) => hexdump(rt, ctx));
}
