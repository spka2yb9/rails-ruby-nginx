/* 実行。Lifo の interpreter.ts を作り直した。
   入出力 (IO) をすべての節に渡すので、if / for / { } の中の出力やリダイレクトが消えない (Lifo の不具合の根元)。
   パイプライン・$( )・( ) はサブシェル (状態の複製) で動かす。set -e / -u / -x / -o pipefail、関数の local、
   スクリプトの実行 (bash script.sh、./script.sh)、Ctrl+C、SIGPIPE (yes | head) を扱う */
import type { CommandRegistry } from '../commands/registry.js';
import type { CommandContext } from '../commands/types.js';
import { VFSError, type VFS } from '../kernel/vfs/index.js';
import type { DevProvider } from '../kernel/vfs/providers/DevProvider.js';
import { globMatch } from '../utils/glob.js';
import { basename, resolve } from '../utils/path.js';
import { Expander } from './expander.js';
import { readWord } from './lexer.js';
import { parse } from './parser.js';
import { History } from './history.js';
import { Input, PipeChannel, PipeClosed } from './pipe.js';
import { clip, wordTrace, type Tracer, type WordTrace } from './trace.js';
import type { Tty } from './tty.js';
import { ShellError, State } from './state.js';
import { evaluateCond } from './test-builtin.js';
import { ShellSyntaxError, type AndOr, type Assign, type Command, type CondExpr, type Pipeline, type Redirect, type SimpleCommand, type Word } from './types.js';

export class BreakSignal { constructor(public n: number) {} }
export class ContinueSignal { constructor(public n: number) {} }
export class ReturnSignal { constructor(public status: number) {} }
export class ExitSignal { constructor(public status: number) {} }
/** 展開の誤り (set -u の未定義変数、${x:?}、算術の誤り)。端末ならその行を、スクリプトならスクリプトを止める */
export class FatalError { constructor(public status: number) {} }
/** 算術の誤り: その行の残りを捨てて、次の行から続ける (bash と同じ) */
export class LineAbort { constructor(public status: number) {} }
/** Ctrl+C */
export class Interrupt {}

export interface Out {
  write(s: string): void;
  /** 端末 (Shell.execute の出力先) */
  tty?: boolean;
}
export interface IO {
  /** null は端末 (何も来ない) */
  stdin: Input | null;
  stdout: Out;
  stderr: Out;
  signal: AbortSignal;
  /** 端末 (端末から動かしたときだけ)。標準入力をリダイレクトしても、less はここからキーを読む */
  tty?: Tty;
  /** 動かした流れの記録 (CliShell.run が行の記録に残す。C7 のビジュアライズ) */
  trace?: Tracer;
  /** パイプラインの段: 動かすコマンドの引数を知らせる (最初の 1 回) */
  onArgv?: (argv: string[]) => void;
  onBackgroundStart?: () => void;
  /** & のジョブの中 (端末の Ctrl+C は届かない) */
  job?: ShellJob;
}

/** 記録の場所 (どのスクリプトの何行目、どの関数) */
const at = (st: State) => ({ source: sourceName(st), line: st.lineno, ...(st.funcNames.length ? { func: st.funcNames.at(-1)! } : {}) });
const sourceName = (st: State) => (st.interactive && !st.sourceDepth ? '' : st.dashC ? 'bash -c' : st.scriptName);

export interface Exec {
  st: State;
  io: IO;
  sh: Interpreter;
  exp: Expander;
  /** declare / local / export の a=(x y) (引数の番号 → 書いたままの要素。-A かどうかで読み方が変わるので、組み込みが展開する) */
  arrays?: Map<number, Word[]>;
}
export type Builtin = (args: string[], x: Exec) => Promise<number> | number;

export interface ShellJob {
  id: number;
  pid: number;
  pids: number[];
  command: string;
  /** 1 つの単純なコマンドはジョブの PID で動かす */
  simple: boolean;
  promise: Promise<number>;
  abort: AbortController;
  status: 'running' | 'done';
}

export interface ShellProcess {
  pid: number;
  argv: string[];
  start: number;
  abort: AbortController;
  /** 呼び出し元の実行単位。パイプの各段も同じ signal を持つ */
  signal: AbortSignal;
  foreground: boolean;
}

/** bash の set -x や declare -p と同じ引用符の付け方 */
export const quote = (s: string) => (s === '' ? "''" : /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

const NULL_OUT: Out = { write: () => {} };
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'fi', 'case', 'esac', 'for', 'select', 'while', 'until', 'do', 'done', 'in', 'function', 'time', '{', '}', '!', '[[', ']]']);
const DECLARE = new Set(['declare', 'typeset', 'local', 'export', 'readonly']);
const MAX_JOBS = 100;

export function errnoText(e: unknown): string {
  if (e instanceof VFSError) {
    switch (e.code) {
      case 'ENOENT': return 'No such file or directory';
      case 'EISDIR': return 'Is a directory';
      case 'ENOTDIR': return 'Not a directory';
      case 'EEXIST': return 'File exists';
      case 'ENOTEMPTY': return 'Directory not empty';
      default: return 'Permission denied';
    }
  }
  return e instanceof Error ? e.message : String(e);
}

export class Interpreter {
  readonly jobs = new Map<number, ShellJob>();
  readonly running = new Map<number, ShellProcess>();
  onBackground?: (job: ShellJob, io: IO) => void;
  commandNotFound?: (name: string, x: Exec) => string | undefined;
  canExecute?: (path: string) => boolean;
  /** ELF の頭のファイル (シミュレーターが本体の代わりに置いたもの) をパスで実行したとき。動かすコマンドか、
      動かせない理由 (Exec format error など) を返す。CliShell が Lifo.setBinary で渡す */
  binary?: (path: string, src: string, shown: string) => Promise<((ctx: CommandContext) => Promise<number>) | string | undefined>;
  /** 端末で打った行の履歴 (history、上矢印、~/.bash_history) */
  readonly history = new History();
  /** 前面で動いているコマンド (端末の Ctrl+C を受け取るもの)。& のジョブは入れない */
  private fg = new Set<AbortController>();
  /** Ctrl+C で止められて終わったコマンドがあったとき (行の残りも止める) */
  private onKilled: (() => void) | null = null;
  private jobSeq = 0;
  /** 最後に作ったプロセスの PID ($! と ps) */
  private lastPid = 20000;
  private activeJobs = 0;
  private forkLimited = false;
  private ticks = 0;
  private fd = 63;

  constructor(
    readonly vfs: VFS,
    readonly registry: CommandRegistry,
    readonly builtins: Map<string, Builtin>,
    readonly dev: DevProvider,
  ) {}

  // ─── エラーの書き方 ───

  /** bash: (端末) / script.sh: line 3: (スクリプト) / script.sh: 3: (sh、つまり dash のスクリプト) */
  prefix(st: State): string {
    if (st.interactive && !st.sourceDepth) return 'bash: ';
    return st.dash ? `${st.scriptName}: ${st.lineno}: ` : `${st.scriptName}: line ${st.lineno}: `;
  }

  error(x: { st: State; io: IO }, msg: string): void {
    x.io.stderr.write(this.prefix(x.st) + msg + '\n');
  }

  expander(st: State, io: IO): Expander {
    return new Expander({
      st,
      vfs: this.vfs,
      commandSubst: (cmd) => this.commandSubst(cmd, st, io),
      processSubst: (cmd) => this.processSubst(cmd, st, io),
    });
  }

  /** 端末の Ctrl+C を、前面で動いているコマンドへ送る (bash と同じく、コマンドが受け止めて普通に終われば、行の残りは続く。
      止められて終われば、行の残りも止める: kill)。前面にコマンドが無ければ false (シェルの組み込みやループの中: 呼んだ側が行を止める) */
  interrupt(kill: () => void): boolean {
    if (!this.fg.size) return false;
    this.onKilled = kill;
    for (const ac of this.fg) ac.abort();
    return true;
  }

  private check(io: IO): void {
    if (io.signal.aborted) throw new Interrupt();
  }

  /** 長いループでも画面が固まらず、Ctrl+C が届くように、ときどき処理を手放す */
  private async breathe(io: IO): Promise<void> {
    if (++this.ticks % 200 === 0) await new Promise((r) => setTimeout(r, 0));
    this.check(io);
  }

  // ─── 入口 ───

  /** 1 つのシェル (端末の 1 行、bash -c、スクリプト、$( )) として動かす。exit や set -e で止まったらそこまで */
  async runTop(src: string, st: State, io: IO): Promise<number> {
    io.trace?.source(sourceName(st), src);
    let status = 0;
    try {
      let script;
      try {
        script = parse(src, st.interactive ? st.aliases : undefined);
      } catch (e) {
        if (!(e instanceof ShellSyntaxError)) throw e;
        this.syntaxError(e, st, io, src);
        throw new FatalError(2);
      }
      status = await this.runBody(script.body, st, io);
    } catch (e) {
      status = this.settle(e);
    } finally {
      if (!st.interactive) status = await this.exitTrap(st, io, status);
    }
    st.status = status;
    return status;
  }

  /** いちばん外側のリスト。算術の誤りは、同じ行に書いた残りだけを捨てる */
  private async runBody(body: AndOr[], st: State, io: IO): Promise<number> {
    let status = 0;
    let skipLine = -1;
    for (const ao of body) {
      const line = ao.first.commands[0]?.line ?? -1;
      if (line === skipLine) continue;
      try {
        status = await this.runAndOr(ao, st, io, false);
      } catch (e) {
        if (!(e instanceof LineAbort)) throw e;
        st.status = status = e.status;
        skipLine = line;
      }
    }
    return status;
  }

  /** runTop / サブシェルで止まった理由を終了コードにする */
  private settle(e: unknown): number {
    if (e instanceof ExitSignal || e instanceof FatalError || e instanceof LineAbort) return e.status;
    if (e instanceof ReturnSignal) return e.status;
    if (e instanceof BreakSignal || e instanceof ContinueSignal) return 0;
    if (e instanceof PipeClosed) return 141;
    throw e;
  }

  /** 構文の誤り。端末なら 1 行、bash -c とスクリプトなら行番号つき (近くの字句の誤りは、その行も出す。bash と同じ) */
  private syntaxError(e: ShellSyntaxError, st: State, io: IO, src: string): void {
    if (st.interactive && !st.sourceDepth) {
      io.stderr.write(`bash: ${e.message}\n`);
      return;
    }
    const lines = src.split('\n').length;
    const line = e.message.startsWith('unexpected EOF') ? lines : e.message.endsWith('unexpected end of file') ? lines + (src.endsWith('\n') ? 0 : 1) : e.line;
    if (st.dash) {
      const token = /near unexpected token `(.*)'$/.exec(e.message);
      const what = token ? `"${token[1]}" unexpected` : e.message.startsWith('unexpected EOF') ? 'Unterminated quoted string' : 'end of file unexpected';
      io.stderr.write(`${st.scriptName}: ${line}: Syntax error: ${what}\n`);
      return;
    }
    const head = `${st.scriptName}: ${st.dashC ? '-c: ' : ''}line ${line}: `;
    io.stderr.write(head + e.message + '\n');
    if (e.message.includes('near unexpected token')) io.stderr.write(`${head}\`${src.split('\n')[line - 1] ?? ''}'\n`);
  }

  private async exitTrap(st: State, io: IO, status: number): Promise<number> {
    const trap = st.traps.get('EXIT');
    if (!trap) return status;
    st.traps.delete('EXIT');
    st.status = status;
    try {
      await this.runString(trap, st, io);
    } catch (e) {
      if (e instanceof ExitSignal) return e.status;
      if (!(e instanceof FatalError)) throw e;
    }
    return status;
  }

  /** eval / trap / source / $( ): いまの状態のまま動かす。firstLine: src の 1 行目の行番号 (bash と同じく、$( ) と eval の中は
   *  それが書かれた行から数える。スクリプトの 3 行目の x=$(nosuch) は script.sh: line 3:) */
  async runString(src: string, st: State, io: IO, firstLine = 1): Promise<number> {
    let script;
    try {
      script = parse(src, st.interactive ? st.aliases : undefined, firstLine);
    } catch (e) {
      if (!(e instanceof ShellSyntaxError)) throw e;
      this.syntaxError(e, st, io, src);
      return (st.status = 2);
    }
    return (st.status = await this.runBody(script.body, st, io));
  }

  /** bash script.sh / ./script.sh: export した変数だけを持った子のシェルで動かす */
  async runScript(src: string, name: string, args: string[], parent: State, io: IO, opts: Partial<State['opts']> = {}, dash = false): Promise<number> {
    const child = parent.child();
    child.arg0 = name;
    child.scriptName = name;
    child.dash = dash;
    child.positional = args;
    Object.assign(child.opts, opts);
    io.trace?.step({ ...at(parent), type: 'script', name, args });
    const status = await this.runTop(src, child, io);
    io.trace?.step({ ...at(parent), type: 'script-end', name, exitCode: status });
    return status;
  }

  async commandSubst(cmd: string, st: State, io: IO): Promise<string> {
    const sub = st.clone();
    sub.subshell++;
    sub.subshellTrace++;
    let out = '';
    const status = await this.runSubshell(() => this.runString(cmd, sub, { ...io, stdout: { write: (s) => (out += s) }, onArgv: undefined }, st.lineno), sub, io);
    st.substStatus = status;
    return out.replace(/\n+$/, '');
  }

  private async processSubst(cmd: string, st: State, io: IO): Promise<string> {
    const sub = st.clone();
    sub.subshell++;
    let out = '';
    await this.runSubshell(() => this.runString(cmd, sub, { ...io, stdout: { write: (s) => (out += s) }, onArgv: undefined }, st.lineno), sub, io);
    if (this.fd < 20) this.fd = 63;
    const n = this.fd--;
    this.dev.fds.set(`fd/${n}`, out);
    return `/dev/fd/${n}`;
  }

  private async runSubshell(f: () => Promise<number>, sub: State, io: IO): Promise<number> {
    let status: number;
    try {
      status = await f();
    } catch (e) {
      status = this.settle(e);
    }
    return this.exitTrap(sub, io, status);
  }

  // ─── リストとパイプライン ───

  async runList(list: AndOr[], st: State, io: IO, cond: boolean): Promise<number> {
    let status = 0;
    for (const ao of list) status = await this.runAndOr(ao, st, io, cond);
    return status;
  }

  private async runAndOr(ao: AndOr, st: State, io: IO, cond: boolean): Promise<number> {
    if (ao.background) return this.background(ao, st, io);
    let status = await this.runPipeline(ao.first, st, io, cond || ao.rest.length > 0);
    for (let k = 0; k < ao.rest.length; k++) {
      const { op, pipeline } = ao.rest[k];
      if ((op === '&&') !== (status === 0)) continue;
      status = await this.runPipeline(pipeline, st, io, cond || k < ao.rest.length - 1);
    }
    st.status = status;
    return status;
  }

  pidsFor(signal: AbortSignal): number[] {
    return [...this.running.values()].filter((p) => p.signal === signal).map((p) => p.pid);
  }

  registerSuspended(command: string, promise: Promise<number>, abort: AbortController, pids: number[]): ShellJob {
    const pid = pids.at(-1) ?? ++this.lastPid;
    const job: ShellJob = {
      id: ++this.jobSeq,
      pid,
      pids: pids.length ? pids : [pid],
      command,
      simple: false,
      abort,
      promise,
      status: 'running',
    };
    this.jobs.set(job.id, job);
    const done = () => { job.status = 'done'; };
    void promise.then(done, done);
    return job;
  }

  private background(ao: AndOr, st: State, io: IO): number {
    if (!this.activeJobs) this.forkLimited = false;
    if (this.forkLimited || this.activeJobs >= MAX_JOBS) {
      if (!this.forkLimited) this.error({ st, io }, 'fork: Resource temporarily unavailable');
      this.forkLimited = true;
      return 254;
    }
    const sub = st.clone();
    sub.subshell++;
    const abort = new AbortController();
    const id = ++this.jobSeq;
    const pid = ++this.lastPid;
    this.activeJobs++;
    const job: ShellJob = {
      id,
      pid,
      pids: [pid],
      command: ao.backgroundText || jobText(ao),
      simple: !ao.rest.length && ao.first.commands.length === 1 && ao.first.commands[0].type === 'simple',
      abort,
      promise: Promise.resolve().then(() => this.runSubshell(() => this.runAndOr({ ...ao, background: false }, sub, jobIo, false), sub, jobIo))
        .catch(() => 130)
        .finally(() => { job.status = 'done'; this.activeJobs--; }),
      status: 'running',
    };
    const jobIo: IO = { ...io, stdin: null, signal: abort.signal, tty: undefined, job };
    this.jobs.set(id, job);
    io.onBackgroundStart?.();
    this.onBackground?.(job, jobIo);
    st.lastBg = String(pid);
    if (!this.onBackground && st.interactive && !st.sourceDepth) io.stderr.write(`[${id}] ${pid}\n`);
    return 0;
  }

  private async runPipeline(p: Pipeline, st: State, io: IO, cond: boolean): Promise<number> {
    const started = p.time ? st.now() : 0;
    const inner = cond || p.negated;
    let status = 0;
    let statuses: number[] = [];
    if (p.commands.length === 1) {
      status = await this.runCommand(p.commands[0], st, io, inner);
      statuses = [status];
    } else if (p.commands.length > 1) {
      statuses = await this.runPipe(p, st, io, inner);
      status = st.opts.pipefail ? [...statuses].reverse().find((s) => s !== 0) ?? 0 : statuses.at(-1)!;
    }
    st.vars.set('PIPESTATUS', { value: statuses.map(String) });
    if (p.negated) status = status === 0 ? 1 : 0;
    if (p.time) io.stderr.write(timeReport(st.now() - started, p.time));
    st.status = status;
    if (!cond && !p.negated && status !== 0) {
      const trap = st.traps.get('ERR');
      if (trap) {
        await this.runString(trap, st, io);
        st.status = status;
      }
      if (st.opts.errexit) {
        io.trace?.step({ ...at(st), type: 'errexit', exitCode: status });
        throw new ExitSignal(status);
      }
    }
    return status;
  }

  private async runPipe(p: Pipeline, st: State, io: IO, cond: boolean): Promise<number[]> {
    const n = p.commands.length;
    const pipes = Array.from({ length: n - 1 }, () => new PipeChannel());
    // 記録するときは、段ごとの出力を写し取る (次の段へは、そのまま渡す)
    const stages = p.commands.map((c) => ({ argv: [c.type] as string[], stdout: '', stderr: '', named: false }));
    const tap = (w: Out, i: number, key: 'stdout' | 'stderr'): Out =>
      io.trace
        ? {
            write: (s) => {
              if (stages[i][key].length <= 1000) stages[i][key] += s;
              w.write(s);
            },
            tty: w.tty,
          }
        : w;
    const statuses = await Promise.all(
      p.commands.map(async (cmd, i) => {
        const sub = st.clone();
        sub.subshell++;
        const sio: IO = {
          ...io,
          stdin: i === 0 ? io.stdin : new Input(pipes[i - 1].reader),
          stdout: tap(i === n - 1 ? io.stdout : pipes[i].writer, i, 'stdout'),
          stderr: tap(p.stderrToo[i] ? pipes[i].writer : io.stderr, i, 'stderr'),
          onArgv: io.trace
            ? (argv) => {
                if (stages[i].named) return;
                stages[i].argv = argv;
                stages[i].named = true;
              }
            : undefined,
        };
        try {
          return await this.runSubshell(() => this.runCommand(cmd, sub, sio, cond), sub, sio);
        } finally {
          if (i < n - 1) pipes[i].close();
          if (i > 0) pipes[i - 1].closeRead();
        }
      }),
    );
    if (io.trace) {
      const status = st.opts.pipefail ? [...statuses].reverse().find((s) => s !== 0) ?? 0 : statuses.at(-1)!;
      // 行はパイプラインの頭のコマンドの行 (for の中でも、for の行ではなく)
      io.trace.step({ ...at(st), line: p.commands[0].line, type: 'pipeline', stages: stages.map((s, i) => ({ argv: s.argv, stdout: clip(s.stdout), stderr: clip(s.stderr), exitCode: statuses[i] })), exitCode: status });
    }
    return statuses;
  }

  // ─── コマンド ───

  async runCommand(cmd: Command, st: State, io: IO, cond: boolean): Promise<number> {
    await this.breathe(io);
    st.lineno = cmd.line;
    if (cmd.type === 'simple') return this.runSimple(cmd, st, io, cond);
    if (cmd.type === 'function') {
      st.functions.set(cmd.name, cmd);
      return 0;
    }
    let rio: IO;
    try {
      rio = await this.redirect(cmd.redirects, st, io);
    } catch (e) {
      if (!(e instanceof ShellError)) throw e;
      this.error({ st, io }, e.message);
      return 1;
    }
    const exp = () => this.expander(st, rio);
    switch (cmd.type) {
      case 'group':
        return this.runList(cmd.body, st, rio, cond);
      case 'subshell': {
        const sub = st.clone();
        sub.subshell++;
        return this.runSubshell(() => this.runList(cmd.body, sub, rio, cond), sub, rio);
      }
      case 'if':
        for (const c of cmd.clauses) if ((await this.runList(c.cond, st, rio, true)) === 0) return this.runList(c.body, st, rio, cond);
        return cmd.elseBody ? this.runList(cmd.elseBody, st, rio, cond) : 0;
      case 'while':
      case 'until': {
        let status = 0;
        let iteration = 0;
        st.loopDepth++;
        try {
          for (;;) {
            await this.breathe(rio);
            const c = await this.runList(cmd.cond, st, rio, true);
            if ((c === 0) !== (cmd.type === 'while')) break;
            st.lineno = cmd.line;
            io.trace?.step({ ...at(st), type: 'loop', loop: cmd.type, iteration: ++iteration });
            const r = await this.loopBody(cmd.body, st, rio, cond);
            status = r.status;
            if (r.brk) break;
          }
        } finally {
          st.loopDepth--;
        }
        return status;
      }
      case 'for': {
        let values: string[];
        try {
          values = cmd.words === null ? [...st.positional] : await exp().words(cmd.words);
        } catch (e) {
          throw this.fatal(e, st, rio);
        }
        let status = 0;
        st.loopDepth++;
        try {
          for (const [k, v] of values.entries()) {
            await this.breathe(rio);
            if (st.opts.xtrace) this.trace(st, rio, ['for', cmd.variable, 'in', ...values.map(quote)], false);
            st.set(cmd.variable, v);
            st.lineno = cmd.line;
            io.trace?.step({ ...at(st), type: 'loop', loop: 'for', iteration: k + 1, variable: cmd.variable, value: v });
            const r = await this.loopBody(cmd.body, st, rio, cond);
            status = r.status;
            if (r.brk) break;
          }
        } finally {
          st.loopDepth--;
        }
        return status;
      }
      case 'arith_for': {
        let status = 0;
        st.loopDepth++;
        try {
          const e = exp();
          await this.arith(e, cmd.init, st, rio);
          for (let iteration = 1; ; iteration++) {
            await this.breathe(rio);
            if (cmd.cond && !(await this.arith(e, cmd.cond, st, rio))) break;
            st.lineno = cmd.line;
            io.trace?.step({ ...at(st), type: 'loop', loop: 'arith_for', iteration });
            const r = await this.loopBody(cmd.body, st, rio, cond);
            status = r.status;
            if (r.brk) break;
            await this.arith(e, cmd.step, st, rio);
          }
        } finally {
          st.loopDepth--;
        }
        return status;
      }
      case 'case': {
        const e = exp();
        let word: string;
        try {
          word = await e.string(cmd.word);
        } catch (err) {
          throw this.fatal(err, st, rio);
        }
        let status = 0;
        let run = false;
        for (const item of cmd.items) {
          if (!run) {
            for (const p of item.patterns) {
              if (globMatch(await e.pattern(p), word)) {
                run = true;
                break;
              }
            }
          }
          if (!run) continue;
          status = await this.runList(item.body, st, rio, cond);
          if (item.fallthrough === ';;') break;
          if (item.fallthrough === ';;&') run = false;
        }
        return status;
      }
      case 'cond':
        try {
          if (st.opts.xtrace) this.trace(st, rio, ['[[', ...(await condWords(cmd.expr, exp())), ']]'], false);
          return await evaluateCond(cmd.expr, { exp: exp(), st, vfs: this.vfs });
        } catch (e) {
          if (e instanceof ShellError) {
            this.error({ st, io: rio }, e.message);
            return 2;
          }
          throw this.fatal(e, st, rio);
        }
      case 'arith':
        if (st.opts.xtrace) this.trace(st, rio, [`(( ${cmd.expr.trim()} ))`], false);
        try {
          return (await exp().arith(cmd.expr)) ? 0 : 1;
        } catch (e) {
          if (!(e instanceof ShellError)) throw e;
          this.error({ st, io: rio }, `((: ${e.message}`);
          return 1;
        }
    }
  }

  private async arith(e: Expander, expr: string, st: State, io: IO): Promise<number> {
    try {
      return await e.arith(expr);
    } catch (err) {
      throw this.fatal(err, st, io);
    }
  }

  /** 展開の誤りを書いて、止めるための FatalError (算術なら LineAbort) にする */
  private fatal(e: unknown, st: State, io: IO): unknown {
    if (!(e instanceof ShellError)) return e;
    this.error({ st, io }, e.message);
    return e.kind === 'arith' ? new LineAbort(e.status) : new FatalError(e.status);
  }

  private async loopBody(body: AndOr[], st: State, io: IO, cond: boolean): Promise<{ status: number; brk: boolean }> {
    try {
      return { status: await this.runList(body, st, io, cond), brk: false };
    } catch (e) {
      if (e instanceof BreakSignal) {
        if (e.n > 1) throw new BreakSignal(e.n - 1);
        return { status: 0, brk: true };
      }
      if (e instanceof ContinueSignal) {
        if (e.n > 1) throw new ContinueSignal(e.n - 1);
        return { status: 0, brk: false };
      }
      throw e;
    }
  }

  private async runSimple(cmd: SimpleCommand, st: State, io: IO, cond: boolean): Promise<number> {
    const exp = this.expander(st, io);
    st.substStatus = 0;
    let argv: string[];
    let arrays: Exec['arrays'];
    let words: WordTrace[] | undefined;
    try {
      const head = cmd.words[0];
      if (head?.length === 1 && head[0].quoted === 'none' && DECLARE.has(head[0].text)) ({ argv, arrays } = await this.declArgs(cmd, exp));
      else if (io.trace) {
        // 記録を取るときは 1 語ずつ展開して、どの語がどの argv になったかを残す (まとめて展開するのと結果は同じ)
        argv = [];
        words = [];
        for (const w of cmd.words) {
          const from = argv.length;
          argv.push(...(await exp.words([w])));
          words.push(wordTrace(w, from, argv.length));
        }
      } else argv = await exp.words(cmd.words);
    } catch (e) {
      throw this.fatal(e, st, io);
    }

    if (!argv.length) {
      let failed = false;
      for (const a of cmd.assigns) {
        try {
          await this.assign(a, st, exp);
        } catch (e) {
          if (!(e instanceof ShellError)) throw e;
          this.error({ st, io }, e.message);
          // スクリプトでは、読み取り専用の変数への代入でシェルが止まる (bash と同じ)
          if (!st.interactive) throw new FatalError(1);
          failed = true;
        }
      }
      const status = failed ? 1 : st.substStatus;
      if (io.trace) for (const a of cmd.assigns) io.trace.step({ ...at(st), type: 'assign', name: a.name, value: clip(a.array ? (st.list(a.name) ?? []).join(' ') : st.get(a.name) ?? '') });
      if (st.opts.xtrace && cmd.assigns.length) this.trace(st, io, cmd.assigns.map((a) => `${a.name}${a.append ? '+' : ''}=${a.array ? `(${(st.list(a.name) ?? []).map(quote).join(' ')})` : quote(st.get(a.name) ?? '')}`), false);
      try {
        await this.redirect(cmd.redirects, st, io);
      } catch (e) {
        if (!(e instanceof ShellError)) throw e;
        this.error({ st, io }, e.message);
        return 1;
      }
      return status;
    }

    // FOO=bar cmd: そのコマンドの間だけ (export して) 置く
    const saved: Array<[string, ReturnType<State['vars']['get']>]> = [];
    try {
      for (const a of cmd.assigns) {
        saved.push([a.name, st.vars.get(a.name)]);
        st.vars.set(a.name, { exported: true });
        await this.assign(a, st, exp);
      }
    } catch (e) {
      this.restore(st, saved);
      if (!(e instanceof ShellError)) throw e;
      this.error({ st, io }, e.message);
      return 1;
    }
    try {
      if (st.opts.xtrace) this.trace(st, io, [...cmd.assigns.map((a) => `${a.name}=${st.get(a.name) ?? ''}`), ...argv]);
      let rio: IO;
      try {
        rio = await this.redirect(cmd.redirects, st, io);
      } catch (e) {
        if (!(e instanceof ShellError)) throw e;
        this.error({ st, io }, e.message);
        return 1;
      }
      io.onArgv?.(argv);
      const line = st.lineno;
      const status = await this.execute(argv, { st, io: rio, sh: this, exp: this.expander(st, rio), arrays }, cond);
      io.trace?.step({ ...at(st), line, type: 'command', argv: argv.map((a) => clip(a, 200)), exitCode: status, ...(words ? { words } : {}) });
      this.check(io);
      return status;
    } finally {
      this.restore(st, saved);
    }
  }

  private restore(st: State, saved: Array<[string, ReturnType<State['vars']['get']>]>): void {
    for (const [name, v] of saved.reverse()) {
      if (v) st.vars.set(name, v);
      else st.vars.delete(name);
    }
  }

  /** set -x の 1 行。quoted が false なら words はもう引用符を付けてある */
  private trace(st: State, io: IO, words: string[], quoted = true): void {
    const ps4 = st.get('PS4') ?? '+ ';
    io.stderr.write(ps4.slice(0, 1).repeat(st.subshellTrace + 1) + ps4.slice(1) + (quoted ? words.map(quote) : words).join(' ') + '\n');
  }

  /** declare / local / export の引数。a=b の右辺は分けず、a=(x y) は配列のまま渡す */
  private async declArgs(cmd: SimpleCommand, exp: Expander): Promise<{ argv: string[]; arrays?: Exec['arrays'] }> {
    const argv: string[] = [];
    let arrays: Exec['arrays'];
    for (let k = 0; k < cmd.words.length; k++) {
      const w = cmd.words[k];
      const raw = w[0]?.quoted === 'none' ? /^[A-Za-z_]\w*\+?=/.exec(w[0].text) : null;
      const elems = cmd.arrays?.get(k);
      if (elems && raw) {
        (arrays ??= new Map()).set(argv.length, elems);
        argv.push(raw[0]);
      } else if (raw) argv.push(raw[0] + (await exp.string([{ text: w[0].text.slice(raw[0].length), quoted: 'none' }, ...w.slice(1)])));
      else argv.push(...(await exp.words([w])));
    }
    return { argv, arrays };
  }

  /** a=(x y) の要素。[k]=v の形なら連想配列・添字つき */
  async arrayValues(elems: Word[], exp: Expander, assoc: boolean): Promise<string[] | Map<string, string>> {
    const keyed = elems.length > 0 && elems.every((e) => e[0]?.quoted === 'none' && /^\[[^\]]*\]=/.test(e[0].text));
    if (assoc || keyed) {
      const map = new Map<string, string>();
      const arr: string[] = [];
      let next = 0;
      for (const e of elems) {
        const m = e[0]?.quoted === 'none' ? /^\[([^\]]*)\]=/.exec(e[0].text) : null;
        if (!m) {
          if (assoc) throw new ShellError(`${await exp.string(e)}: must use subscript when assigning associative array`);
          for (const v of await exp.words([e])) arr[next++] = v;
          continue;
        }
        const value = await exp.string([{ text: e[0].text.slice(m[0].length), quoted: 'none' }, ...e.slice(1)]);
        if (assoc) map.set(await exp.string(readWord(m[1], 0, true).parts), value);
        else {
          next = await exp.arith(m[1]);
          arr[next++] = value;
        }
      }
      return assoc ? map : arr;
    }
    return exp.words(elems);
  }

  async assign(a: Assign, st: State, exp: Expander): Promise<void> {
    const v = st.vars.get(a.name);
    if (a.array) {
      const values = await this.arrayValues(a.array, exp, st.isAssoc(a.name));
      st.setArray(a.name, values, a.append);
      return;
    }
    let value = await exp.string(a.value);
    if (v?.integer) value = String((await exp.arith(value)) + (a.append ? Number(st.get(a.name) ?? 0) : 0));
    const append = a.append && !v?.integer;
    if (a.index) {
      const key = st.isAssoc(a.name) ? await exp.string(a.index) : String(await exp.arith(a.index.map((p) => p.text).join('')));
      st.setElement(a.name, key, value, append);
    } else st.set(a.name, value, { append });
  }

  // ─── リダイレクト ───

  async redirect(redirects: Redirect[], st: State, io: IO): Promise<IO> {
    if (!redirects.length) return io;
    const fds: Array<Input | Out | null> = [io.stdin, io.stdout, io.stderr];
    const exp = this.expander(st, io);
    const target = async (w: Word) => {
      let words: string[];
      try {
        words = await exp.fields(w);
      } catch (e) {
        throw this.fatal(e, st, io);
      }
      if (words.length !== 1) throw new ShellError(`${w.map((p) => p.text).join('')}: ambiguous redirect`);
      return words[0];
    };
    for (const r of redirects) {
      const fd = r.fd ?? (r.op.startsWith('<') ? 0 : 1);
      if (fd > 2) continue;
      if (r.op === '<<' || r.op === '<<-') {
        const body = r.heredoc!.body;
        fds[fd] = Input.of(r.heredoc!.quoted ? body : await exp.heredoc(body));
        continue;
      }
      if (r.op === '<<<') {
        fds[fd] = Input.of((await exp.string(r.target)) + '\n');
        continue;
      }
      const t = await target(r.target);
      if (r.op === '>&' || r.op === '<&') {
        if (t === '-') fds[fd] = fd === 0 ? null : NULL_OUT;
        else if (/^\d+$/.test(t)) fds[fd] = Number(t) <= 2 ? fds[Number(t)] : NULL_OUT;
        else if (r.op === '>&' && r.fd === null) fds[1] = fds[2] = this.writer(t, false, st, fds);
        else throw new ShellError(`${t}: ambiguous redirect`);
        continue;
      }
      if (r.op === '<') {
        fds[fd] = Input.of(this.readFile(t, st));
        continue;
      }
      const w = this.writer(t, r.op === '>>' || r.op === '&>>', st, fds, r.op === '>|' || r.op === '<>');
      if (r.op === '&>' || r.op === '&>>') fds[1] = fds[2] = w;
      else fds[fd] = w;
    }
    return { ...io, stdin: fds[0] as Input | null, stdout: (fds[1] ?? NULL_OUT) as Out, stderr: (fds[2] ?? NULL_OUT) as Out };
  }

  private readFile(t: string, st: State): string {
    if (t === '/dev/stdin') return '';
    try {
      return this.vfs.readFileString(resolve(st.cwd, t));
    } catch (e) {
      throw new ShellError(`${t}: ${errnoText(e)}`);
    }
  }

  private writer(t: string, append: boolean, st: State, fds: Array<Input | Out | null>, force = false): Out {
    if (t === '/dev/stdout') return fds[1] as Out;
    if (t === '/dev/stderr') return fds[2] as Out;
    if (t === '/dev/null') return NULL_OUT;
    const path = resolve(st.cwd, t);
    // リダイレクトは、このシェルの人の権限で開く (sudo echo … > /etc/… は sudo の外で開くので失敗する。sudo tee、sudo sh -c は通る)
    try {
      if (!append) {
        if (st.opts.noclobber && !force && this.vfs.exists(path)) throw new ShellError(`${t}: cannot overwrite existing file`);
        this.vfs.writeFile(path, '');
      } else this.vfs.appendFile(path, '');
    } catch (e) {
      if (e instanceof ShellError) throw e;
      throw new ShellError(`${t}: ${errnoText(e)}`);
    }
    return { write: (s) => this.vfs.appendFile(path, s) };
  }

  // ─── コマンドを探して動かす ───

  /** quiet: 見つからなくても書かない (xargs や env が自分の書き方で知らせる) */
  async execute(argv: string[], x: Exec, cond: boolean, opts: { functions?: boolean; quiet?: boolean } = {}): Promise<number> {
    const [name, ...args] = argv;
    const { st, io } = x;
    const fn = opts.functions === false ? undefined : st.functions.get(name);
    if (fn) return this.callFunction(fn, args, st, io, cond);
    const builtin = this.builtins.get(name);
    if (builtin) {
      try {
        return await builtin(args, x);
      } catch (e) {
        if (e instanceof PipeClosed) return 141;
        if (!(e instanceof ShellError)) throw e;
        this.error(x, e.message);
        return e.status;
      }
    }
    if (name.includes('/')) return this.runFile(name, args, x);
    const command = await this.registry.resolve(name);
    if (command) return this.runCommandFn(name, command, args, x);
    const found = this.lookPath(name, st);
    if (found) return this.runFile(found, args, x, name);
    if (opts.quiet) return 127;
    const message = this.commandNotFound?.(name, x);
    if (message !== undefined) io.stderr.write(message.endsWith('\n') ? message : message + '\n');
    else this.error(x, st.dash ? `${name}: not found` : `${name}: command not found`);
    return 127;
  }

  /** PATH から実行できるファイルを探す (学習者が作ったスクリプト) */
  lookPath(name: string, st: State): string | null {
    for (const dir of (st.get('PATH') ?? '').split(':')) {
      if (!dir) continue;
      const p = resolve(st.cwd, `${dir}/${name}`);
      try {
        const s = this.vfs.stat(p);
        if (s.type === 'file' && s.mode & 0o111) return p;
      } catch {
        /* 無い */
      }
    }
    return null;
  }

  private async runFile(path: string, args: string[], x: Exec, shown = path): Promise<number> {
    const { st, io } = x;
    const abs = resolve(st.cwd, path);
    if (!this.vfs.exists(abs)) {
      this.error(x, `${shown}: No such file or directory`);
      return 127;
    }
    let src: string;
    try {
      const stat = this.vfs.stat(abs);
      if (stat.type === 'directory') throw new ShellError('Is a directory');
      if (!(this.canExecute?.(abs) ?? Boolean(stat.mode & 0o111))) throw new ShellError('Permission denied');
      src = this.vfs.readFileString(abs);
    } catch (e) {
      this.error(x, `${shown}: ${errnoText(e)}`);
      return 126;
    }
    if (src.startsWith('\x7fELF')) {
      const run = await this.binary?.(abs, src, shown);
      if (typeof run === 'function') return this.runCommandFn(basename(abs), run, args, x);
      this.error(x, `${shown}: cannot execute binary file: ${run ?? 'Exec format error'}`);
      return 126;
    }
    const shebang = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(src);
    if (shebang) {
      const prog = basename(shebang[1]) === 'env' ? shebang[2] ?? '' : basename(shebang[1]);
      if (prog !== 'bash' && prog !== 'sh') {
        if (basename(shebang[1]) === 'env') io.stderr.write(`/usr/bin/env: '${prog}': No such file or directory\n`);
        else this.error(x, `${shown}: ${shebang[1]}: bad interpreter: No such file or directory`);
        return 126;
      }
    }
    return this.runScript(src, shown, args, st, io, {}, shebang?.[1] !== undefined && (basename(shebang[1]) === 'env' ? shebang[2] : basename(shebang[1])) === 'sh');
  }

  private async runCommandFn(name: string, command: (ctx: CommandContext) => Promise<number>, args: string[], x: Exec): Promise<number> {
    const { st, io } = x;
    const ac = new AbortController();
    const onAbort = () => ac.abort();
    io.signal.addEventListener('abort', onAbort, { once: true });
    if (io.signal.aborted) ac.abort();
    if (!io.job) this.fg.add(ac);
    const pid = io.job?.simple && io.job.pids.length === 1 && !this.running.has(io.job.pid) ? io.job.pid : ++this.lastPid;
    if (io.job && pid !== io.job.pid) io.job.pids.push(pid);
    this.running.set(pid, { pid, argv: [name, ...args], start: st.now(), abort: ac, signal: io.signal, foreground: !io.job });
    const tty = io.tty;
    const ttyMode = tty && { mode: tty.mode, echo: tty.echo };
    const ctx: CommandContext = {
      args,
      env: st.environ(),
      cwd: st.cwd,
      vfs: this.vfs,
      stdout: io.stdout,
      stderr: io.stderr,
      signal: ac.signal,
      stdin: io.stdin?.stream(ac.signal),
      tty: io.stdout.tty === true,
      stdinTty: !!io.stdin?.tty,
      terminal: tty && io.stdout.tty ? { get rows() { return tty.rows; }, get cols() { return tty.cols; }, readKey: () => {
        tty.mode = 'raw';
        tty.echo = false;
        return tty.read(ac.signal);
      } } : undefined,
      tab: tty?.tab,
      exec: (argv, o = {}) => this.subExec(argv, st, { ...io, stdout: o.stdout ?? io.stdout, stderr: o.stderr ?? io.stderr }, o),
      execShell: (src) => this.runString(src, st, io),
    };
    try {
      return await command(ctx);
    } catch (e) {
      if (e instanceof PipeClosed) return 141;
      if (e instanceof Interrupt || ac.signal.aborted || (e instanceof Error && e.name === 'AbortError')) {
        // Ctrl+C で止められた (受け止めずに終わった): 行の残りも止める
        if (!io.signal.aborted) this.onKilled?.();
        return 130;
      }
      io.stderr.write(`${name}: ${errnoText(e)}\n`);
      return 1;
    } finally {
      this.running.delete(pid);
      this.fg.delete(ac);
      io.signal.removeEventListener('abort', onAbort);
      if (tty && ttyMode) Object.assign(tty, ttyMode);
    }
  }

  /** CommandContext.exec: 関数は呼ばずに、引数のとおりにコマンドを動かす */
  private async subExec(argv: string[], st: State, io: IO, o: { stdin?: string; env?: Record<string, string> }): Promise<number> {
    if (!argv.length) return 0;
    const sub = st.clone();
    for (const [k, v] of Object.entries(o.env ?? {})) sub.set(k, v, { export: true });
    const sio: IO = { ...io, stdin: o.stdin === undefined ? io.stdin : Input.of(o.stdin) };
    try {
      return await this.execute(argv, { st: sub, io: sio, sh: this, exp: this.expander(sub, sio) }, true, { functions: false, quiet: true });
    } catch (e) {
      return this.settle(e);
    }
  }

  async callFunction(fn: { name: string; body: Command }, args: string[], st: State, io: IO, cond: boolean): Promise<number> {
    if (st.funcNames.length >= 1000) {
      this.error({ st, io }, `${fn.name}: maximum function nesting level exceeded (1000)`);
      return 1;
    }
    const saved = st.positional;
    st.positional = args;
    st.pushFrame(fn.name);
    try {
      return await this.runCommand(fn.body, st, io, cond);
    } catch (e) {
      if (e instanceof ReturnSignal) return e.status;
      throw e;
    } finally {
      st.popFrame();
      st.positional = saved;
    }
  }

  isKeyword(name: string): boolean {
    return KEYWORDS.has(name);
  }

  /** wait: バックグラウンドのジョブを待つ */
  /** bash の wait: 引数が無ければ全部を待って 0。ID (pid か -ジョブ番号) を渡せば、その終了ステータス。next (-n) なら 1 つ待ってその終了ステータス */
  async wait(ids: number[] | null, next = false): Promise<number> {
    let status = 0;
    for (const job of [...this.jobs.values()]) {
      if (ids && !ids.includes(job.pid) && !ids.includes(-job.id)) continue;
      const s = await job.promise;
      this.jobs.delete(job.id);
      if (ids || next) status = s;
      if (next) break;
    }
    return status;
  }
}


/** set -x で出す [[ ]] の中身 (展開したあとの語) */
async function condWords(e: CondExpr, exp: Expander): Promise<string[]> {
  switch (e.kind) {
    case 'and':
    case 'or': return [...(await condWords(e.left, exp)), e.kind === 'and' ? '&&' : '||', ...(await condWords(e.right, exp))];
    case 'not': return ['!', ...(await condWords(e.expr, exp))];
    case 'unary': return [e.op, quote(await exp.string(e.arg))];
    case 'binary': return [quote(await exp.string(e.left)), e.op, e.op === '=~' || e.op === '==' || e.op === '!=' ? quote(await exp.pattern(e.right)) : quote(await exp.string(e.right))];
    case 'word': return [quote(await exp.string(e.word))];
  }
}

function jobText(ao: AndOr): string {
  return ao.first.commands.map((c) => (c.type === 'simple' ? c.words.map((w) => w.map((p) => p.text).join('')).join(' ') : c.type)).join(' | ');
}

/** time の出力 (bash と同じ形)。user と sys はシミュレーターでは測れないので 0 */
function timeReport(ms: number, mode: 'bash' | 'posix'): string {
  const s = ms / 1000;
  if (mode === 'posix') return `real ${s.toFixed(2)}\nuser 0.00\nsys 0.00\n`;
  const fmt = (x: number) => `${Math.floor(x / 60)}m${(x % 60).toFixed(3)}s`;
  return `\nreal\t${fmt(s)}\nuser\t${fmt(0)}\nsys\t${fmt(0)}\n`;
}
