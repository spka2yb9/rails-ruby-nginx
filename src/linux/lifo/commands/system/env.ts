/* env。Lifo の env.ts は一覧を出すだけだったので、env NAME=VALUE コマンド の形を足した */
import type { Command } from '../types.js';

const command: Command = async (ctx) => {
  const vars: Record<string, string> = {};
  const unset = new Set<string>();
  let clear = false;
  let i = 0;
  for (; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    if (a === '-i' || a === '-' || a === '--ignore-environment') clear = true;
    else if (a === '-u' || a === '--unset') unset.add(ctx.args[++i] ?? '');
    else if (a === '--') { i++; break; }
    else break;
  }
  for (; i < ctx.args.length && /^[^=]+=/.test(ctx.args[i]); i++) {
    const a = ctx.args[i];
    vars[a.slice(0, a.indexOf('='))] = a.slice(a.indexOf('=') + 1);
  }
  const argv = ctx.args.slice(i);
  const env = { ...(clear ? {} : ctx.env), ...vars };
  for (const u of unset) delete env[u];
  if (!argv.length) {
    for (const [k, v] of Object.entries(env)) ctx.stdout.write(`${k}=${v}\n`);
    return 0;
  }
  if (!ctx.exec) return 126;
  const code = await ctx.exec(argv, { env: { ...vars, ...Object.fromEntries([...unset].map((u) => [u, ''])) } });
  if (code === 127) ctx.stderr.write(`env: '${argv[0]}': No such file or directory\n`);
  return code;
};

export default command;
