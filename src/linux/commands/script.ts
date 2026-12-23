/* 対話の read を教材の端末入力に接続する。ファイルとパイプはシェル本体が読む。 */
import { Input } from '../lifo/shell/pipe';
import type { LinuxRuntime } from '../runtime';

type Reader = { read(): Promise<string | null> };

/* read は1行ずつ読むが、Lifo の入力はまとめて届く（ファイルなら丸ごと1回）。読み残しを入力ごとに取っておく */
const rest = new WeakMap<object, string>();
export async function readLine(input: Reader): Promise<string | null> {
  let buf = rest.get(input) ?? '';
  while (!buf.includes('\n')) {
    const chunk = await input.read();
    if (chunk === null) { rest.set(input, ''); return buf || null; }
    buf += chunk;
  }
  const i = buf.indexOf('\n');
  rest.set(input, buf.slice(i + 1));
  return buf.slice(0, i) + '\n';
}

export function registerScript(rt: LinuxRuntime): void {
  rt.adapter.wrapBuiltin('read', async (args, x, original) => {
    if (x.io.stdin || !rt.isInteractive()) return original(args, x);
    let prompt = '';
    let echo = true;
    for (let i = 0; i < args.length && args[i].startsWith('-'); i++) {
      if (args[i] === '--') break;
      if (args[i] === '-p') prompt = args[++i] ?? '';
      else if (args[i] === '-s') echo = false;
      else if (['-a', '-d', '-n', '-N', '-t', '-u', '-i'].includes(args[i])) i++;
    }
    const line = await rt.readLine(x.io.stderr, prompt, echo);
    return line === null ? 1 : original(args, { ...x, io: { ...x.io, stdin: Input.of(line + '\n') } });
  });
}
