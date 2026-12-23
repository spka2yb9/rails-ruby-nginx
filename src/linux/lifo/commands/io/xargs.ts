/* xargs (GNU と同じ)。Lifo の xargs.ts はコマンドを動かさずに行を出すだけだったので作り直した。
   -n -I {} -i -0 -d -L -t -r、引用符と \ の解釈、aws などのコマンドの実行 (ctx.exec)、終了コード 123 / 124 / 127 */
import type { Command } from '../types.js';

function words(input: string): string[] | string {
  const out: string[] = [];
  let cur: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "'" || c === '"') {
      const e = input.indexOf(c, i + 1);
      const nl = input.indexOf('\n', i + 1);
      if (e < 0 || (nl >= 0 && nl < e)) return `unmatched ${c === "'" ? 'single' : 'double'} quote; by default quotes are special to xargs unless you use the -0 option`;
      cur = (cur ?? '') + input.slice(i + 1, e);
      i = e;
    } else if (c === '\\' && i + 1 < input.length) cur = (cur ?? '') + input[++i];
    else if (/\s/.test(c)) {
      if (cur !== null) out.push(cur);
      cur = null;
    } else cur = (cur ?? '') + c;
  }
  if (cur !== null) out.push(cur);
  return out;
}

const command: Command = async (ctx) => {
  const a = ctx.args;
  let maxArgs = 0;
  let maxLines = 0;
  let replace: string | null = null;
  let delim: string | null = null;
  let trace = false;
  let noEmpty = false;
  let i = 0;
  const value = (flag: string): string | null => {
    const arg = a[i];
    if (arg.length > flag.length) return arg.slice(flag.length).replace(/^=/, '');
    return a[++i] ?? null;
  };
  for (; i < a.length; i++) {
    const x = a[i];
    if (x === '--') { i++; break; }
    if (!x.startsWith('-') || x === '-') break;
    if (x.startsWith('--max-args') || /^-n/.test(x)) maxArgs = Number(value(x.startsWith('--') ? '--max-args' : '-n'));
    else if (x.startsWith('--replace') || x === '-i') replace = x.includes('=') ? x.slice(x.indexOf('=') + 1) : '{}';
    else if (/^-I/.test(x)) replace = value('-I');
    else if (x === '-0' || x === '--null') delim = '\0';
    else if (/^-d/.test(x) || x.startsWith('--delimiter')) {
      const d = value(x.startsWith('--') ? '--delimiter' : '-d') ?? '';
      delim = d === '\\n' ? '\n' : d === '\\t' ? '\t' : d === '\\0' ? '\0' : d.slice(0, 1);
    } else if (/^-L/.test(x) || x.startsWith('--max-lines')) maxLines = Number(value(x.startsWith('--') ? '--max-lines' : '-L'));
    else if (/^-[PsEa]/.test(x)) value(x.slice(0, 2));
    else if (x === '-t' || x === '--verbose') trace = true;
    else if (x === '-r' || x === '--no-run-if-empty') noEmpty = true;
    else if (/^-[tr0]+$/.test(x)) {
      if (x.includes('t')) trace = true;
      if (x.includes('r')) noEmpty = true;
      if (x.includes('0')) delim = '\0';
    } else {
      ctx.stderr.write(`xargs: invalid option -- '${x.replace(/^-+/, '')}'\nUsage: xargs [OPTION]... COMMAND [INITIAL-ARGS]...\n`);
      return 1;
    }
    if (Number.isNaN(maxArgs) || maxArgs < 0) {
      ctx.stderr.write(`xargs: invalid number "${a[i]}" for -n option\n`);
      return 1;
    }
  }
  const cmd = a.slice(i).length ? a.slice(i) : ['echo'];
  if (!ctx.exec) {
    ctx.stderr.write('xargs: cannot run commands here\n');
    return 1;
  }
  const input = ctx.stdin ? await ctx.stdin.readAll() : '';

  const batches: string[][] = [];
  if (replace !== null) {
    for (const line of input.split(delim ?? '\n')) {
      const item = delim ? line : line.replace(/^\s+/, '');
      if (item === '') continue;
      batches.push(cmd.map((c) => c.split(replace!).join(item)));
    }
  } else {
    let items: string[];
    let lines: string[][] = [];
    if (delim !== null) items = input.split(delim).filter((s, k, all) => !(k === all.length - 1 && s === ''));
    else if (maxLines) {
      const parsed: string[][] = [];
      for (const line of input.split('\n')) {
        const w = words(line);
        if (typeof w === 'string') {
          ctx.stderr.write(`xargs: ${w}\n`);
          return 1;
        }
        if (w.length) parsed.push(w);
      }
      lines = parsed;
      items = parsed.flat();
    } else {
      const w = words(input);
      if (typeof w === 'string') {
        ctx.stderr.write(`xargs: ${w}\n`);
        return 1;
      }
      items = w;
    }
    if (!items.length) {
      if (!noEmpty) batches.push(cmd);
    } else if (maxLines) {
      for (let k = 0; k < lines.length; k += maxLines) batches.push([...cmd, ...lines.slice(k, k + maxLines).flat()]);
    } else if (maxArgs) {
      for (let k = 0; k < items.length; k += maxArgs) batches.push([...cmd, ...items.slice(k, k + maxArgs)]);
    } else batches.push([...cmd, ...items]);
  }

  let status = 0;
  for (const argv of batches) {
    if (ctx.signal.aborted) return 130;
    if (trace) ctx.stderr.write(argv.join(' ') + '\n');
    const code = await ctx.exec(argv);
    if (code === 127) ctx.stderr.write(`xargs: ${argv[0]}: No such file or directory\n`);
    if (code === 127 || code === 126) return code;
    if (code === 255) {
      ctx.stderr.write(`xargs: ${argv[0]}: exited with status 255; aborting\n`);
      return 124;
    }
    if (code !== 0) status = 123;
  }
  return status;
};

export default command;
