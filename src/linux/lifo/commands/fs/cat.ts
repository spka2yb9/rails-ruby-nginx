/* cat。Lifo の cat.ts は -n などの引数をファイル名として読んでいたので、-n -b -s -E -T -A -v と - (標準入力) を足した */
import type { Command } from '../types.js';
import { resolve } from '../../utils/path.js';
import { VFSError } from '../../kernel/vfs/index.js';

const command: Command = async (ctx) => {
  const o = { n: false, b: false, s: false, E: false, T: false, v: false };
  const files: string[] = [];
  let opts = true;
  for (const a of ctx.args) {
    if (opts && a === '--') opts = false;
    else if (opts && /^-[nbsETAvet]+$/.test(a)) {
      for (const c of a.slice(1)) {
        if (c === 'A') o.v = o.E = o.T = true;
        else if (c === 'e') o.v = o.E = true;
        else if (c === 't') o.v = o.T = true;
        else o[c as keyof typeof o] = true;
      }
    } else if (opts && a === '--number') o.n = true;
    else if (opts && a === '--show-all') o.v = o.E = o.T = true;
    else files.push(a);
  }
  const plain = !o.n && !o.b && !o.s && !o.E && !o.T && !o.v;
  let lineNo = 0;
  let blank = false;
  const emit = (text: string) => {
    if (plain) return ctx.stdout.write(text);
    const lines = text.split('\n');
    const last = lines.pop();
    let out = '';
    for (const l of [...lines, ...(last ? [last] : [])]) {
      const isLast = l === last && !text.endsWith('\n');
      if (o.s && l === '' && blank) continue;
      blank = l === '';
      let s = l;
      if (o.v) s = [...s].map((c) => { const k = c.charCodeAt(0); return k === 127 ? '^?' : k < 32 && c !== '\t' ? '^' + String.fromCharCode(k + 64) : c; }).join('');
      if (o.T) s = s.replace(/\t/g, '^I');
      if (o.E && !isLast) s += '$';
      if (o.b ? l !== '' : o.n) s = String(++lineNo).padStart(6) + '\t' + s;
      out += s + (isLast ? '' : '\n');
    }
    ctx.stdout.write(out);
  };

  if (!files.length) files.push('-');
  let exitCode = 0;
  for (const arg of files) {
    if (arg === '-') {
      if (!ctx.stdin) continue;
      // 端末から打った行も、来たものから順に出す (Ctrl+D まで)
      if (plain) for (let c = await ctx.stdin.read(); c !== null; c = await ctx.stdin.read()) ctx.stdout.write(c);
      else emit(await ctx.stdin.readAll());
      continue;
    }
    const path = resolve(ctx.cwd, arg);
    try {
      emit(ctx.vfs.readFileString(path));
    } catch (e) {
      if (e instanceof VFSError) {
        ctx.stderr.write(`cat: ${arg}: ${e.message}\n`);
        exitCode = 1;
      } else {
        throw e;
      }
    }
  }
  return exitCode;
};

export default command;
