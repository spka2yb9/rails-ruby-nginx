/* 教材のランタイムを、取り込んだ Lifo のシェルと VFS に接続する。 */
import { now as clockNow } from './clock';
import type { Command, CommandContext } from './lifo/commands/types';
import { Shell, type ExecuteResult } from './lifo/shell/Shell';
import type { Builtin, ShellJob } from './lifo/shell/interpreter';
import type { State } from './lifo/shell/state';
import { Gate, gateStream } from './jobs';
import * as vfsx from './lifoVfs';

export { vendorCommands } from './vendorEditors';
export type { Command, CommandContext, State };
export type { Meta, Op } from './lifoVfs';
export type RunResult = ExecuteResult;

export interface RunOptions {
  onStdout?: (data: string) => void;
  onStderr?: (data: string) => void;
}

export interface FsPolicy {
  creator(): { owner: string; group: string; umask: number };
  guard(op: vfsx.Op, abs: string): string | null;
  defaults(abs: string, type: 'file' | 'directory'): { owner: string; group: string; mode?: number };
}

export interface BootOptions {
  cwd: string;
  home: string;
  env: Record<string, string>;
  files: Record<string, string>;
  dirs: string[];
}

export class LifoAdapter {
  private shell: Shell | null = null;
  private abort: AbortController | null = null;
  private activeRuns = new Set<AbortController>();
  private originals = new Map<string, Command>();
  /* VFS の権限を確かめるのは、コマンドを実行している間だけ。教材の判定やシステムの更新では外す。 */
  private access = { runs: 0, privileged: 0 };

  async reset(opts: BootOptions, policy: FsPolicy): Promise<void> {
    this.destroy();
    this.originals.clear();
    const access = this.access = { runs: 0, privileged: 0 };
    this.shell = new Shell({ cwd: opts.home, env: opts.env, now: clockNow });
    this.state.arg0 = opts.env['0'] ?? 'bash';
    this.state.vars.delete('0');
    this.mkdirp(opts.home);
    for (const [path, body] of Object.entries(opts.files)) this.put(path, body);
    for (const path of opts.dirs) this.mkdirp(path);
    vfsx.assignDefaults(this.vfs, policy.defaults);
    vfsx.install(this.vfs, {
      creator: policy.creator,
      guard: policy.guard,
      active: () => access.runs > 0 && access.privileged === 0,
    });
    this.setCwd(opts.cwd);
  }

  destroy(): void {
    for (const ac of this.activeRuns) ac.abort();
    this.activeRuns.clear();
    this.abort = null;
    for (const job of this.shell?.interp.jobs.values() ?? []) job.abort.abort();
    this.shell = null;
  }

  async run(line: string, opts: RunOptions = {}, ac = new AbortController()): Promise<RunResult> {
    const access = this.access;
    this.abort = ac;
    this.activeRuns.add(ac);
    access.runs++;
    try {
      return await this.box.execute(line, { ...opts, signal: ac.signal });
    } finally {
      access.runs--;
      this.activeRuns.delete(ac);
      if (this.abort === ac) this.abort = null;
    }
  }

  cancel(): void { this.abort?.abort(); }

  start(): Promise<void> { return this.box.start(); }
  incomplete(line: string): boolean { return this.box.incomplete(line); }
  expandHistory(line: string) { return this.box.interp.history.expandInput(line); }
  addHistory(line: string): void { this.box.interp.history.add(this.box.historyLine(line), this.state); }

  onBackground(hook: (job: ShellJob, gate: Gate) => void): void {
    const access = this.access;
    this.box.interp.onBackground = (job, io) => {
      const gate = new Gate();
      io.stdout = gateStream(io.stdout, gate);
      io.stderr = gateStream(io.stderr, gate);
      access.runs++;
      void job.promise.then(() => access.runs--, () => access.runs--);
      hook(job, gate);
    };
  }

  registerSuspended(command: string, promise: Promise<number>, ac: AbortController, pids: number[]) {
    return this.box.interp.registerSuspended(command, promise, ac, pids);
  }

  forgetJob(id: number): void { this.box.interp.jobs.delete(id); }
  pidsFor(signal: AbortSignal): number[] { return this.box.interp.pidsFor(signal); }
  jobTable() { return { list: () => [...this.box.interp.jobs.values()] }; }
  jobs() { return [...this.box.interp.running.values()]; }
  isJob(pid: number): boolean { return this.box.interp.running.has(pid); }
  killJob(pid: number): void { this.box.interp.running.get(pid)?.abort.abort(); }

  privileged<T>(fn: () => T): T {
    this.access.privileged++;
    try { return fn(); } finally { this.access.privileged--; }
  }

  get state(): State { return this.box.state; }
  get cwd(): string { return this.shell?.state.cwd ?? '/'; }
  setCwd(path: string): void {
    this.state.cwd = this.vfs.exists(path) ? path : '/';
    this.state.set('PWD', this.state.cwd, { export: true });
  }

  env(): Record<string, string> {
    return Object.fromEntries([...this.state.vars.keys()].flatMap((name) => {
      const value = this.state.get(name);
      return value === undefined ? [] : [[name, value]];
    }));
  }

  setEnv(key: string, value: string | undefined, exported = false): void {
    if (value === undefined) this.state.unset(key);
    else this.state.set(key, value, { export: exported });
  }

  aliases(): Map<string, string> { return this.state.aliases; }
  commandNames(): string[] { return this.shell?.commandNames() ?? []; }
  define(name: string, fn: Command): void { this.box.registry.register(name, fn); }
  defineBuiltin(name: string, fn: Builtin): void { this.box.interp.builtins.set(name, fn); }
  isBuiltin(name: string): boolean { return this.box.interp.builtins.has(name); }
  has(name: string): boolean { return this.box.registry.has(name); }
  unregister(name: string): void { this.box.registry.unregister(name); }
  resolve(name: string): Promise<Command | undefined> { return this.box.registry.resolve(name); }

  async original(name: string): Promise<Command | undefined> {
    if (!this.originals.has(name)) {
      const command = await this.resolve(name);
      if (command) this.originals.set(name, command);
    }
    return this.originals.get(name);
  }

  async wrap(name: string, fn: (ctx: CommandContext, original: Command) => Promise<number>): Promise<void> {
    const original = await this.original(name);
    if (original) this.define(name, (ctx) => fn(ctx, original));
  }

  wrapBuiltin(name: string, fn: (args: string[], x: Parameters<Builtin>[1], original: Builtin) => ReturnType<Builtin>): void {
    const original = this.box.interp.builtins.get(name);
    if (original) this.defineBuiltin(name, (args, x) => fn(args, x, original));
  }

  setBinary(fn: NonNullable<Shell['interp']['binary']>): void { this.box.interp.binary = fn; }
  setCanExecute(fn: NonNullable<Shell['interp']['canExecute']>): void { this.box.interp.canExecute = fn; }
  setCommandNotFound(fn: NonNullable<Shell['interp']['commandNotFound']>): void { this.box.interp.commandNotFound = fn; }

  async readdir(path: string): Promise<Array<{ name: string; type: 'file' | 'directory' }>> {
    return this.entries(path).map(({ name, meta }) => ({
      name, type: meta.type === 'symlink' ? this.meta(`${path}/${name}`)?.type === 'directory' ? 'directory' : 'file' : meta.type,
    }));
  }

  async readFile(path: string): Promise<string | null> { return this.peek(path); }

  async stat(path: string): Promise<{ type: 'file' | 'directory'; size: number } | null> {
    const m = this.meta(path);
    return m ? { type: m.type === 'directory' ? 'directory' : 'file', size: m.size } : null;
  }

  meta(path: string, follow = true) { return vfsx.meta(this.vfs, path, follow); }
  entries(path: string) { try { return vfsx.entries(this.vfs, path); } catch { return []; } }
  realpath(path: string) { return vfsx.realpath(this.vfs, path); }
  setMeta(path: string, patch: { mode?: number; owner?: string; group?: string; mtime?: number }, follow = true) { vfsx.setMeta(this.vfs, path, patch, follow); }
  setDevices(list: () => vfsx.Device[]) { vfsx.setDevices(this.vfs, list); }
  mountVirtual(path: string, build: () => vfsx.VTree, write?: (sub: string, text: string) => boolean) { vfsx.mountVirtual(this.vfs, path, build, write); }
  swapTree(path: string, next: vfsx.Tree) { return vfsx.swapTree(this.vfs, path, next); }
  emptyTree(lostFound: boolean) { return vfsx.emptyTree(this.vfs, lostFound); }
  hardlink(existing: string, path: string) { vfsx.hardlink(this.vfs, existing, path); }
  /* 実践運用コース: ファイルの実体・見かけの大きさ・使用量 */
  inode(path: string, follow = true) { return vfsx.inode(this.vfs, path, follow); }
  setPad(path: string, bytes: number) { this.privileged(() => vfsx.setPad(this.vfs, path, bytes)); }
  usage(path: string, skip: string[]) { return vfsx.usage(this.vfs, path, skip); }
  treeUsage(tree: vfsx.Tree) { return vfsx.treeUsage(tree); }
  symlink(target: string, path: string) { vfsx.symlink(this.vfs, target, path); }

  peek(path: string): string | null {
    return this.privileged(() => {
      try { return this.vfs.readFileString(path); } catch { return null; }
    });
  }

  put(path: string, content: string): void { this.writeFile(path, content); }
  putBytes(path: string, bytes: Uint8Array): void { this.writeFile(path, bytes); }

  private writeFile(path: string, content: string | Uint8Array): void {
    this.privileged(() => {
      this.vfs.mkdir(path.slice(0, path.lastIndexOf('/')) || '/', { recursive: true });
      this.vfs.writeFile(path, content);
    });
  }

  removeFile(path: string): void { this.privileged(() => this.vfs.unlink(path)); }
  rename(from: string, to: string): void { this.privileged(() => this.vfs.rename(from, to)); }
  mkdirp(path: string): void { this.privileged(() => this.vfs.mkdir(path, { recursive: true })); }
  rmdir(path: string): void { this.privileged(() => this.vfs.rmdir(path)); }
  removeTree(path: string): void {
    this.privileged(() => {
      if (this.vfs.exists(path)) this.vfs.rmdirRecursive(path);
    });
  }

  private get vfs() { return this.box.vfs; }
  private get box(): Shell {
    if (!this.shell) throw new Error('LifoAdapter: reset() の前に呼ばれました');
    return this.shell;
  }
}
