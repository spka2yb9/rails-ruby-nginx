/* ジョブ制御（第38回）: & ・ jobs ・ fg ・ bg ・ Ctrl+Z ・ kill %1 ・ 終わったジョブのお知らせ
   ------------------------------------------------------------------
   & で始めたジョブはシェルに登録される。教材では bash と同じ状態
   （Running / Stopped / Done / Exit / Terminated / Killed）と、+ と - の印を持つ。
   Ctrl+Z で止めた前面のコマンドも、jobTable に足してジョブにする。
   「止める」は、そのジョブの出力をためておくこと（Gate）。
   ponytail: 止めている間もコマンドの中身は動き続ける（sleep は時を刻み続ける）。
   止めている間に終わったジョブは、再開したときに終わったことにするので、画面の上では区別がつかない。 */
import type { ShellJob } from './lifo/shell/interpreter';

export type JobState = 'Running' | 'Stopped' | 'Done' | 'Exit' | 'Terminated' | 'Killed';

/* 止めている間、書き込みをためておく。再開したら順に流す（ためすぎたら捨てる。yes のようなもの対策） */
export class Gate {
  private paused = false;
  private held: Array<() => void> = [];
  write(fn: () => void): void {
    if (!this.paused) fn();
    else if (this.held.length < 1000) this.held.push(fn);
  }
  pause(): void { this.paused = true; }
  resume(): void {
    this.paused = false;
    this.held.splice(0).forEach((fn) => fn());
  }
}

export const gateStream = <T extends { write(d: string): void }>(s: T, gate: Gate): T =>
  ({ ...s, write: (d: string) => gate.write(() => s.write(d)) });

export interface Job {
  id: number;
  command: string;
  state: JobState;
  code?: number;
  signal?: string;        // kill で送ったシグナル（Terminated / Killed の表示に使う）
  finished: boolean;
  promise: Promise<number>;
  abort: AbortController;
  gate: Gate;
  pid: number;            // ジョブの PID（$! と jobs -p）
  pids: number[];         // このジョブで起動したプロセス
  touched: number;        // + と - を決める。最後に始めた・止めたものが +
}

export class JobControl {
  private jobs = new Map<number, Job>();
  private seq = 0;
  private stopWaiters = new Map<number, () => void>();
  /* fg で前面に出しているジョブ。Ctrl+C と Ctrl+Z はこれに届く */
  foreground: Job | null = null;

  constructor(
    private registerSuspended: (command: string, promise: Promise<number>, ac: AbortController, pids: number[]) => ShellJob,
    private forgetFromShell: (id: number) => void,
  ) {}

  reset(): void {
    this.jobs.clear();
    this.seq = 0;
    this.stopWaiters.clear();
    this.foreground = null;
  }

  list(): Job[] { return [...this.jobs.values()].sort((a, b) => a.id - b.id); }

  /* シェルのジョブを引き取る。state は、& なら Running、Ctrl+Z なら Stopped */
  adopt(lj: ShellJob, gate: Gate, state: 'Running' | 'Stopped'): Job {
    const { id, command, promise, abort, pid, pids } = lj;
    const job: Job = { id, command, state, finished: false, promise, abort, gate, pid, pids, touched: ++this.seq };
    lj.promise.then((code) => this.finish(job, code), () => this.finish(job, 1));
    this.jobs.set(job.id, job);
    if (state === 'Stopped') gate.pause();
    return job;
  }

  /* Ctrl+Z: 前面で動いていたものを、止まったジョブにする */
  suspend(command: string, promise: Promise<number>, ac: AbortController, gate: Gate, pids: number[]): Job {
    return this.adopt(this.registerSuspended(command, promise, ac, pids), gate, 'Stopped');
  }

  private finish(job: Job, code: number): void {
    job.code = code;
    job.finished = true;
    if (job.state !== 'Stopped') job.state = this.ended(job);
  }

  private ended(job: Job): JobState {
    if (job.signal === 'KILL') return 'Killed';
    if (job.signal) return 'Terminated';
    return job.code === 0 ? 'Done' : 'Exit';
  }

  stop(job: Job): void {
    if (job.state !== 'Running') return;
    job.state = 'Stopped';
    job.touched = ++this.seq;
    job.gate.pause();
    this.stopWaiters.get(job.id)?.();
  }

  resume(job: Job): void {
    job.state = job.finished ? this.ended(job) : 'Running';
    job.gate.resume();
  }

  /* kill %1 など。送れなければ理由 */
  signal(job: Job, sig: string): void {
    if (sig === 'STOP' || sig === 'TSTP') return this.stop(job);
    if (sig === 'CONT') return this.resume(job);
    if (['USR1', 'USR2'].includes(sig)) return;
    job.signal = sig;
    job.abort.abort();
    /* bash は、止まっているジョブに kill を送るときは CONT も送るので、止まったままにはならない */
    if (job.state === 'Stopped') this.resume(job);
  }

  byPid(pid: number): Job | undefined {
    return this.list().find((j) => (!j.finished || j.state === 'Stopped') && j.pids.includes(pid));
  }

  /* %1 %+ %% %- や、ただの番号。書かなければ今のジョブ（+） */
  pick(spec?: string): Job | undefined {
    const order = this.ordered();
    if (spec === undefined || spec === '%' || spec === '%%' || spec === '%+' || spec === '+') return order[0];
    if (spec === '%-' || spec === '-') return order[1];
    const id = Number(spec.replace(/^%/, ''));
    return Number.isInteger(id) ? this.jobs.get(id) : undefined;
  }

  /* 最近始めた・止めた順 */
  private ordered(): Job[] { return this.list().sort((a, b) => b.touched - a.touched); }

  private mark(job: Job): string {
    const order = this.ordered();
    return order[0] === job ? '+' : order[1] === job ? '-' : ' ';
  }

  /* [1]+  Running                 sleep 100 &  （-l なら番号の後ろに PID） */
  line(job: Job, withPid = false): string {
    const state = job.state === 'Exit' ? `Exit ${job.code}` : job.state;
    const pid = withPid ? ` ${job.pid}` : ' ';
    return `[${job.id}]${this.mark(job)}${pid} ${state.padEnd(24)}${job.command}${job.state === 'Running' ? ' &' : ''}`;
  }

  /* bg のときの表示: [1]+ sleep 100 & */
  short(job: Job): string { return `[${job.id}]${this.mark(job)} ${job.command} &`; }

  /* 終わったジョブのお知らせ（bash が次のプロンプトの前に出すもの）。出したジョブは表から消す */
  notices(): string {
    const done = this.list().filter((j) => j.state !== 'Running' && j.state !== 'Stopped');
    const text = done.map((j) => this.line(j) + '\n').join('');
    for (const j of done) this.forget(j);
    return text;
  }

  forget(job: Job): void {
    this.jobs.delete(job.id);
    this.forgetFromShell(job.id);
    if (this.foreground === job) this.foreground = null;
  }

  /* fg: 終わるか、また止められるまで待つ */
  async wait(job: Job): Promise<'stopped' | number> {
    this.foreground = job;
    try {
      const stopped = new Promise<'stopped'>((r) => this.stopWaiters.set(job.id, () => r('stopped')));
      return await Promise.race([job.promise, stopped]);
    } finally {
      this.stopWaiters.delete(job.id);
      if (this.foreground === job) this.foreground = null;
    }
  }
}
