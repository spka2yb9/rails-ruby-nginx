/* uname。Lifo は "Lifo 1.0.0 wasm" を返していた。学習者の PC は Ubuntu の x86_64 のふりをする */
import type { Command } from '../types.js';

const command: Command = async (ctx) => {
  const info: Record<string, string> = {
    s: 'Linux',
    n: ctx.env.HOSTNAME || 'localhost',
    r: '6.8.0-49-generic',
    v: '#49-Ubuntu SMP PREEMPT_DYNAMIC Mon Nov  4 02:06:24 UTC 2024',
    m: 'x86_64',
    p: 'x86_64',
    i: 'x86_64',
    o: 'GNU/Linux',
  };
  const long: Record<string, string> = { '--kernel-name': 's', '--nodename': 'n', '--kernel-release': 'r', '--kernel-version': 'v', '--machine': 'm', '--processor': 'p', '--hardware-platform': 'i', '--operating-system': 'o', '--all': 'a' };
  const want = new Set<string>();
  for (const arg of ctx.args) {
    if (long[arg]) want.add(long[arg]);
    else if (/^-[a-z]+$/.test(arg) && [...arg.slice(1)].every((c) => c === 'a' || c in info)) for (const c of arg.slice(1)) want.add(c);
    else {
      ctx.stderr.write(`uname: invalid option -- '${arg.replace(/^-+/, '')}'\nTry 'uname --help' for more information.\n`);
      return 1;
    }
  }
  if (want.has('a')) for (const c of 'snrvmpio') want.add(c);
  if (!want.size) want.add('s');
  ctx.stdout.write([...'snrvmpio'].filter((c) => want.has(c)).map((c) => info[c]).join(' ') + '\n');
  return 0;
};

export default command;
