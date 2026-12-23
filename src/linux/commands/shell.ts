/* シェルの外部コマンドと man ページを使った --help の表示。 */
import { MANPAGES } from '../manpages';
import type { LinuxRuntime } from '../runtime';
import { fail, out, type Ctx } from './util';

/* man ページから --help の文章を作る（Usage: と、字下げを浅くした本文） */
function helpText(name: string): string | null {
  const page = MANPAGES.find((p) => p.name === name && p.section !== 5);
  if (!page) return null;
  const syn = /SYNOPSIS\n([\s\S]*?)\n\n/.exec(page.body)?.[1].trim().split('\n').map((l) => l.trim()) ?? [name];
  const rest = page.body.replace(/^SYNOPSIS\n[\s\S]*?\n\n/, '').replace(/^(DESCRIPTION|OPTIONS|COMMANDS)\n/gm, '').replace(/^ {7}/gm, '').replace(/^ {7}/gm, '  ');
  return `Usage: ${syn.join('\n  or:  ')}\n${page.summary[0].toUpperCase()}${page.summary.slice(1)}.\n\n${rest.trim()}\n`;
}

export async function registerShell(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;

  a.define('printenv', async (ctx) => {
    if (!ctx.args.length) {
      for (const [k, v] of Object.entries(ctx.env)) out(ctx, `${k}=${v}\n`);
      return 0;
    }
    let code = 0;
    for (const k of ctx.args) { if (Object.hasOwn(ctx.env, k)) out(ctx, ctx.env[k] + '\n'); else code = 1; }
    return code;
  });

  /* --help: man ページがあるコマンドは、そこから作った使い方を出す。
     a.wrap は Lifo 本来のコマンドを包むので、ここでは今登録されているもの（自作の rm などを含む）を包む */
  for (const page of MANPAGES) {
    if (page.section === 5 || !a.has(page.name)) continue;
    const current = await a.resolve(page.name);
    if (!current) continue;
    a.define(page.name, async (ctx: Ctx) => {
      if (!ctx.args.includes('--help')) return current(ctx);
      const text = helpText(page.name);
      return text ? (out(ctx, text), 0) : fail(ctx, `${page.name}: --help は使えません`);
    });
  }
}
