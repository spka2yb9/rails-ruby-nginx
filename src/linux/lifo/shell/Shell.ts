/* シェルを 1 つ組み立てる (ファイルシステム、コマンド、状態)。Lifo の Sandbox と Shell の代わり。
   Lifo の Shell にあった行の編集・補完は、端末 (src/terminal/TerminalController.ts) が持つので要らない */
import { createDefaultRegistry, type CommandRegistry } from '../commands/registry.js';
import { VFS } from '../kernel/vfs/index.js';
import { DevProvider } from '../kernel/vfs/providers/DevProvider.js';
import { createBuiltins } from './builtins.js';
import { Interpreter, Interrupt, type IO } from './interpreter.js';
import { historyLine, isIncomplete } from './parser.js';
import { Input } from './pipe.js';
import { State } from './state.js';
import { Tracer, type ShellTrace } from './trace.js';
import type { Tty } from './tty.js';

export interface ExecuteOptions {
  onStdout?: (data: string) => void;
  onStderr?: (data: string) => void;
  signal?: AbortSignal;
  /** 端末から動かす: 標準入力は端末 (打った行がコマンドに渡る)。打った行は履歴に入り、!! などを置き換える */
  tty?: Tty;
  /** 動かした流れを記録する (ExecuteResult.trace) */
  trace?: boolean;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  trace?: ShellTrace;
}

export class Shell {
  readonly vfs: VFS;
  readonly registry: CommandRegistry = createDefaultRegistry();
  readonly state: State;
  readonly interp: Interpreter;
  private readonly dev = new DevProvider();

  constructor(opts: { env: Record<string, string>; cwd: string; now?: () => number }) {
    this.vfs = new VFS(opts.now);
    for (const d of ['/bin', '/etc', '/home', '/tmp', '/usr/bin', '/usr/local/bin', '/var/log']) this.vfs.mkdir(d, { recursive: true });
    this.vfs.mount('/dev', this.dev);
    this.vfs.mkdir(opts.cwd, { recursive: true });
    this.state = new State(opts.now);
    for (const [k, v] of Object.entries({ SHLVL: '1', ...opts.env, PWD: opts.cwd })) this.state.set(k, v, { export: true });
    this.state.vars.set('OLDPWD', { exported: true });
    this.state.cwd = opts.cwd;
    this.interp = new Interpreter(this.vfs, this.registry, createBuiltins(), this.dev);
  }

  /** 端末の 1 行 (改行を含む複数行でもよい) を動かす */
  async execute(src: string, opts: ExecuteOptions = {}): Promise<ExecuteResult> {
    let stdout = '';
    let stderr = '';
    let background = false;
    const signal = opts.signal ?? new AbortController().signal;
    const tracer = opts.trace ? new Tracer() : undefined;
    const io: IO = {
      stdin: opts.tty ? Input.fromTty(opts.tty, signal) : null,
      stdout: { write: (s) => { stdout += s; opts.onStdout?.(s); }, tty: true },
      stderr: { write: (s) => { stderr += s; opts.onStderr?.(s); } },
      signal,
      tty: opts.tty,
      trace: tracer,
      onBackgroundStart: () => { background = true; },
    };
    if (opts.tty) {
      const h = this.interp.history.expandInput(src);
      if ('error' in h) {
        io.stderr.write(`bash: ${h.error}\n`);
        return { stdout, stderr, exitCode: (this.state.status = 1) };
      }
      if (h.changed) io.stdout.write(h.line + '\n');
      src = h.line;
      this.interp.history.add(historyLine(src), this.state);
    }
    let exitCode: number;
    try {
      exitCode = await this.interp.runTop(src, this.state, io);
    } catch (e) {
      if (!(e instanceof Interrupt)) throw e;
      exitCode = 130;
    }
    this.state.status = exitCode;
    /* バックグラウンドのコマンドが実行を始め、すぐに出るエラーを返せるようにする */
    if (background) await new Promise((resolve) => setTimeout(resolve, 0));
    return { stdout, stderr, exitCode, ...(tracer ? { trace: tracer.trace } : {}) };
  }

  /** 端末を開いたとき (対話のシェルの始まり)。bash と同じ順に、履歴の設定の既定 → ~/.bashrc → ~/.bash_history */
  async start(): Promise<void> {
    const st = this.state;
    const home = st.get('HOME') ?? '/';
    if (!st.has('HISTFILE')) st.set('HISTFILE', `${home}/.bash_history`);
    if (!st.has('HISTSIZE')) st.set('HISTSIZE', '500');
    if (!st.has('HISTFILESIZE')) st.set('HISTFILESIZE', st.get('HISTSIZE')!);
    await this.execute('if [ -f ~/.bashrc ]; then . ~/.bashrc; fi');
    this.state.status = 0;
    this.interp.history.read(this.vfs, st);
  }

  /** 端末を閉じたとき: 履歴を ~/.bash_history に書く (shopt -s histappend なら足す) */
  close(): void {
    this.interp.history.write(this.vfs, this.state, this.state.shopts.has('histappend'));
  }

  /** 今端末を閉じたら ~/.bash_history がどうなるか (書かない) */
  closingHistory(): { path: string; text: string } | null {
    if (this.interp.history.written === this.interp.history.lines.length && this.state.shopts.has('histappend')) return null;
    return this.interp.history.contents(this.vfs, this.state, this.state.shopts.has('histappend'));
  }

  incomplete(src: string): boolean {
    return isIncomplete(src);
  }

  historyLine(src: string): string {
    return historyLine(src);
  }

  /** Tab 補完の候補 (コマンド、組み込み、関数、エイリアス) */
  commandNames(): string[] {
    return [...new Set([...this.registry.list(), ...this.interp.builtins.keys(), ...this.state.functions.keys(), ...this.state.aliases.keys()])].sort();
  }
}
