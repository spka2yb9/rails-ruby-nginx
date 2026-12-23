/* LinuxRuntime — 教材と仮想Linuxの境界
   ------------------------------------------------------------------
   UI（ターミナル・演習エンジン）はこのクラスしか知らない。
   Lifo という名前はこの下（LifoAdapter / lifoVfs）にしか出てこない。

     execute(line)
       ├ adapter.run(line)   Lifo のシェルが parse / pipe / redirect を処理する
       │                     教材で足したコマンド（commands/）も Lifo の registry に載っている
       └ onCommand           演習の判定はこのイベントで行う

   ユーザーは /etc/passwd と /etc/group が正本。su で積み、exit で1段戻る。
   sudo の実行中だけ、実際に動く人（effectiveUser）が root になる。 */
import { now as clockNow } from './clock';
import { CATALOG, type ServiceDef } from './catalog';
import { registerAll } from './commands';
import { LifoAdapter, type CommandContext, type Meta, type Op, type RunOptions, type RunResult, type State } from './lifoAdapter';
import { guard } from './perm';
import { defaultMeta, systemFiles, type ExtraUser } from './system';
import { identityOf, parseGroup, parsePasswd, type Identity } from './users';
import { Gate, JobControl, type Job } from './jobs';
import { logTime, SystemState, type Distro, type ProcSpec } from './sys';
import { encode } from './charset';

export type { Meta, Op, RunResult };
const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
export { tidy };

/* 1回分の仮想Linuxの初期状態。教材データに書く */
export interface DiskSpec {
  name: string; size: string; usb?: boolean; table?: 'gpt' | 'dos';
  parts?: Array<{ size: string; fstype?: string; label?: string; type?: 'linux' | 'swap'; mount?: string; errors?: boolean }>;
}

export interface LinuxEnv {
  user?: string;
  hostname?: string;
  cwd?: string;
  files?: Record<string, string>;
  /* UTF-8 ではない文字コードで置くファイル（Windows で作った Shift_JIS の CSV など。第65回） */
  encoded?: Record<string, { text: string; charset: 'shift_jis' | 'euc-jp' }>;
  /* ファイルの持ち主とモード（files で置いたファイルの ls -l を決める） */
  meta?: Record<string, { mode?: number; owner?: string; group?: string }>;
  /* 空のディレクトリ（files では作れないので） */
  dirs?: string[];
  /* 教材のユーザーのほかに用意しておくユーザー */
  users?: ExtraUser[];
  env?: Record<string, string>;
  /* ---- Phase 6 ---- */
  distro?: Distro;                      // 既定は ubuntu。rhel にすると dnf / rpm になる
  timezone?: string;                    // 既定は Asia/Tokyo。届いたばかりのクラウドのサーバーなら UTC
  packages?: string[];                  // 最初から入れておくパッケージ（nginx など）
  services?: Record<string, 'active' | 'inactive' | 'failed' | 'disabled'>;
  processes?: ProcSpec[];               // 暴走しているプロセスなど
  attacks?: boolean;                    // ゆうべ、外からパスワード当ての攻撃が来ていた（lastb と auth.log。第75回）
  /* usb: USB メモリ（第56回）。table を書かず parts も無ければ、区切っていないディスク（第61回）。
     parts の mount を書くと /etc/fstab に足して起動のときにマウントする。errors は壊れたファイルシステム（第62回）。type: 'swap' は swap 用のパーティション */
  disks?: DiskSpec[];
  /* 実践運用コース: 起動してからの時間・ログインしてからの時間（ms）。書かなければ 3日と2時間14分前に起動、その2時間後にログイン */
  bootAgo?: number;
  loginAgo?: number;
  clientIp?: string;                    // ログインしてきた相手の IP（既定はノートPC 192.168.1.5）
}

export interface CommandEvent {
  command: string;     // 実行したコマンド（!! などは置き換えた後）
  result: RunResult;
  typed?: string;      // 利用者が打ったそのままの文字（!! を使ったか、などを判定するのに使う）
}

export interface Completion {
  start: number;
  end: number;
  items: string[];   // 行に差し込む文字列
  labels: string[];  // 候補一覧に出す短い形
  common: string;
}

interface InputStream {
  read(): Promise<string | null>;
  readAll(): Promise<string>;
  close(): void;
}

interface Session {
  user: string;
  umask: number;
  cwd: string;   // su する前にいた場所（exit で戻る）
  login?: boolean;   // su - / sudo -i。exit で logout と出る（su だけなら exit）
  via?: string;      // ssh で入ったときの相手の名前（exit で Connection to localhost closed. と出る）
  /* 入れ子のシェル（bash・su・ssh）に入る前のシェルの状態。exit で戻す。 */
  saved?: State;
  forwards?: number[];   // ssh -L で開いた、この接続のあいだだけのポート
  /* ulimit で変えた上限（soft・hard）。入れ子のシェルは親のものを受け継ぐ。ログインすると limits.conf が効く */
  limits?: Record<string, [string, string]>;
}

const DIM = '\x1b[2m', R = '\x1b[0m';

/* /etc/security/limits.conf と limits.d/*.conf のうち、この人に当てはまるもの（pam_limits がログインのときに読む） */
const ITEMS: Record<string, string> = { core: 'c', data: 'd', fsize: 'f', memlock: 'l', nofile: 'n', rss: 'm', stack: 's', cpu: 't', nproc: 'u', as: 'v', locks: 'x', sigpending: 'i', msgqueue: 'q', rtprio: 'r', nice: 'e' };
export function limitsConf(rt: LinuxRuntime, name: string): Record<string, [string, string]> {
  const id = rt.identity(name);
  const files = ['/etc/security/limits.conf', ...rt.adapter.entries('/etc/security/limits.d').filter((e) => e.name.endsWith('.conf')).map((e) => `/etc/security/limits.d/${e.name}`).sort()];
  const got: Record<string, [string, string]> = {};
  for (const f of files) {
    for (const line of (rt.adapter.peek(f) ?? '').split('\n')) {
      const [domain, type, item, value] = line.replace(/#.*/, '').trim().split(/\s+/);
      const flag = ITEMS[item];
      if (!value || !flag) continue;
      const mine = domain === name || domain === '*' && id?.uid !== 0 || (domain.startsWith('@') && id?.groups.includes(domain.slice(1)));
      if (!mine) continue;
      const v = value === '-1' || value === 'infinity' ? 'unlimited' : value;
      const cur = got[flag] ?? ['', ''];
      got[flag] = [type === 'hard' ? cur[0] : v, type === 'soft' ? cur[1] : v];
    }
  }
  return got;
}

/* Lifo のエラー（ENOENT: '/x': no such file or directory）を Linux の書き方にそろえる
     cat: /x: ENOENT: '/x': no such …  → cat: /x: No such …
     cp: EACCES: '/x': permission …    → cp: /x: Permission …
     EACCES: '/x': permission …（リダイレクト） → bash: /x: Permission … */
const CODE = '(?:ENOENT|EEXIST|ENOTDIR|EISDIR|ENOTEMPTY|EINVAL|EACCES|ELOOP|EPERM)';
const up = (c: string) => c.toUpperCase();
const tidy = (s: string) => s
  .replace(new RegExp(`^${CODE}: '([^'\\n]*)': ([a-z])`, 'gm'), (_, p: string, c: string) => `bash: ${p}: ${up(c)}`)
  .replace(new RegExp(`^([\\w.-]+): ${CODE}: '([^'\\n]*)': ([a-z])`, 'gm'), (_, cmd: string, p: string, c: string) => `${cmd}: ${p}: ${up(c)}`)
  .replace(new RegExp(`\\b${CODE}: '[^'\\n]*': ([a-z])`, 'g'), (_, c: string) => up(c))
  /* Lifo の書き方（mkdir: x: File exists）を GNU の書き方にそろえる */
  .replace(/^mkdir: (?!cannot )([^:\n]+): /gm, "mkdir: cannot create directory '$1': ")
  .replace(/^rmdir: (?!failed )([^:\n]+): /gm, "rmdir: failed to remove '$1': ")
  .replace(/^rm: (?!cannot )([^:\n]+): /gm, "rm: cannot remove '$1': ")
  .replace(/^touch: (?!cannot )([^:\n]+): /gm, "touch: cannot touch '$1': ")
  .replace(/^(\w+): parameter null or not set$/gm, 'bash: $1: parameter null or not set')
  .replace(/^(cp|mv): (?!cannot )([^:\n]+): No such file or directory/gm, "$1: cannot stat '$2': No such file or directory")
  /* Lifo の構文エラー（Expected 'done' but got ''）を bash の書き方にそろえる */
  .replace(/^Expected Word but got EOF \(''\)$/gm, "bash: syntax error near unexpected token `newline'")   // ls >
  .replace(/^Expected .+ but got (?:EOF \(''\)|'')$/gm, 'bash: syntax error: unexpected end of file')
  .replace(/^(?:Expected .+ but got \w* ?\('([^'\n]+)'\)|Expected .+ but got '([^'\n]+)'|unexpected token '([^'\n]+)')$/gm,
    (...m: string[]) => `bash: syntax error near unexpected token \`${m[1] ?? m[2] ?? m[3]}'`);

export class LinuxRuntime {
  readonly adapter = new LifoAdapter();
  hostname = 'lab';
  /* ファイルに現れないマシンの状態（プロセス・サービス・パッケージ・ディスク・ネットワーク） */
  sys = new SystemState();
  /* false の間（起動中）はジャーナルを /var/log のファイルへ書かない */
  /* false の間は、ジャーナルにだけ書く（あとで時刻を付け直してから /var/log に書くとき） */
  logFiles = false;

  private listeners = new Set<(e: CommandEvent) => void>();
  private input: { push(s: string): void; close(): void } | null = null;
  private vp = { cols: 80, rows: 24 };
  /* reset() のたびに進む。リセット前に打ったコマンドの結果を、新しい環境の判定に流さないため */
  private generation = 0;
  sessions: Session[] = [{ user: 'node', umask: 0o022, cwd: '/' }];
  private sudoAs: string | null = null;
  /* 利用者がターミナルから打ったコマンドの実行中か。false の間（再生・テスト）は入力を待たない */
  private interactive = false;
  private said = new Set<string>();
  /* ジョブ（& ・ Ctrl+Z ・ fg ・ bg） */
  readonly jobs = new JobControl(
    (command, promise, ac, pids) => this.adapter.registerSuspended(command, promise, ac, pids),
    (id) => this.adapter.forgetJob(id),
  );
  private front: { command: string; gate: Gate; ac: AbortController; run: Promise<RunResult>; stop: (r: RunResult) => void; say?: (d: string) => void } | null = null;
  private started: Job[] = [];
  /* reboot でログインし直すときのシェルの状態 */
  private loginState: State | null = null;

  async reset(env: LinuxEnv = {}): Promise<void> {
    this.generation++;
    this.closeInput();
    this.said.clear();
    const user = env.user ?? 'node';
    const home = user === 'root' ? '/root' : `/home/${user}`;
    this.hostname = env.hostname ?? 'lab';
    this.sessions = [{ user, umask: 0o022, cwd: home }];
    this.sys = new SystemState();
    this.sys.distro = env.distro ?? 'ubuntu';
    if (env.bootAgo !== undefined) this.sys.bootTime = clockNow() - env.bootAgo;
    this.sys.loginTime = env.loginAgo !== undefined ? clockNow() - env.loginAgo : this.sys.bootTime + 7200e3;
    if (env.timezone) this.sys.timezone = env.timezone;
    if (env.clientIp) this.sys.clientIp = env.clientIp;
    this.logFiles = false;
    this.sudoAs = 'root';   // 起動中に作るファイルは root のもの
    let users: ReturnType<typeof parsePasswd> | null = null;
    let groupName: (gid: number) => string = String;
    await this.adapter.reset({
      cwd: env.cwd ?? home,
      home,
      env: {
        USER: user, LOGNAME: user, HOME: home, HOSTNAME: this.hostname,
        SHELL: '/bin/bash', TERM: 'xterm-256color', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C.UTF-8',
        /* ssh でログインしてきたシェル（$0 は -bash）。画面はつながっていない（XDG_SESSION_TYPE は tty、DISPLAY は無い） */
        '0': '-bash', BASH_VERSION: '5.2.21(1)-release', XDG_SESSION_TYPE: 'tty', SSH_CONNECTION: `${this.sys.clientIp} 52814 192.168.1.10 22`,
        HISTSIZE: '1000', HISTFILESIZE: '2000', HISTFILE: `${home}/.bash_history`,
        ...env.env,
      },
      files: { ...systemFiles(user, this.hostname, env.users ?? [], this.sys.distro), ...env.files },
      dirs: env.dirs ?? [],
    }, {
      creator: () => {
        const id = this.identity();
        return { owner: id?.name ?? 'root', group: id?.group ?? 'root', umask: this.session.umask };
      },
      guard: (op, abs) => this.access(op, abs),
      defaults: (abs, type) => {
        if (!users) {
          users = parsePasswd(this.adapter.peek('/etc/passwd') ?? '');
          const groups = parseGroup(this.adapter.peek('/etc/group') ?? '');
          groupName = (gid) => groups.find((g) => g.gid === gid)?.name ?? String(gid);
        }
        return defaultMeta(abs, type, users, groupName);
      },
    });
    for (const [p, f] of Object.entries(env.encoded ?? {})) {
      const bytes = encode(f.text, f.charset);
      if (bytes instanceof Uint8Array) this.adapter.putBytes(p, bytes);
      const owner = /^\/home\/([^/]+)\//.exec(p)?.[1];
      if (owner) this.adapter.setMeta(p, { owner, group: owner });
    }
    for (const [p, m] of Object.entries(env.meta ?? {})) this.adapter.setMeta(p, m);
    this.jobs.reset();
    this.started = [];
    this.front = null;
    this.adapter.onBackground((job, gate) => {
      const adopted = this.jobs.adopt(job, gate, 'Running');
      if (this.interactive) this.started.push(adopted);
    });
    await registerAll(this, env);
    this.sudoAs = null;
    await this.adapter.start();
    this.loginState = this.adapter.state.clone();
    this.logFiles = true;
  }

  /* インストール済みのパッケージが持っているサービス */
  services(): Map<string, ServiceDef> {
    const map = new Map<string, ServiceDef>();
    const cat = CATALOG[this.sys.distro];
    for (const pkg of [...cat.base, ...cat.extra]) {
      if (this.sys.installed.has(pkg.name)) for (const s of pkg.services ?? []) map.set(s.unit, s);
    }
    for (const [name, def] of this.sys.localUnits) map.set(name, def);
    return map;
  }

  /* ジャーナルに書き、rsyslog と同じく /var/log のファイルにも書く */
  log(ident: string, msg: string, opts: { unit?: string; pid?: number; prio?: number; auth?: boolean } = {}): void {
    this.sys.log(ident, msg, opts);
    if (!this.logFiles) return;
    const rhel = this.sys.distro === 'rhel';
    const line = `${logTime(clockNow() + this.sys.skew, this.sys.timezone)} ${this.hostname} ${ident}${opts.pid ? `[${opts.pid}]` : ''}: ${msg}\n`;
    const file = opts.auth ? (rhel ? '/var/log/secure' : '/var/log/auth.log') : rhel ? '/var/log/messages' : '/var/log/syslog';
    this.adapter.put(file, (this.adapter.peek(file) ?? '') + line);
  }

  destroy(): void {
    this.closeInput();
    this.adapter.destroy();
  }

  /* ---- ユーザー ---- */
  private get session(): Session { return this.sessions[this.sessions.length - 1]; }
  /* 今のシェルの ulimit の上限 */
  get limits(): Record<string, [string, string]> { return (this.session.limits ??= {}); }
  get user(): string { return this.session.user; }
  get effectiveUser(): string { return this.sudoAs ?? this.user; }
  /* root として（作るファイルを root のものにして）同期の処理をする。実践運用コースのホストの準備で使う */
  asRoot<T>(fn: () => T): T {
    const prev = this.sudoAs;
    this.sudoAs = 'root';
    try { return fn(); } finally { this.sudoAs = prev; }
  }
  get home(): string { return this.userInfo(this.user)?.home ?? `/home/${this.user}`; }
  get umask(): number { return this.session.umask; }
  set umask(v: number) { this.session.umask = v & 0o777; }

  users() { return parsePasswd(this.adapter.peek('/etc/passwd') ?? ''); }
  groups() { return parseGroup(this.adapter.peek('/etc/group') ?? ''); }
  userInfo(name: string) { return this.users().find((u) => u.name === name); }
  identity(name = this.effectiveUser): Identity | null { return identityOf(name, this.users(), this.groups()); }

  /* 今の人（sudo 中なら root）が abs に対して op できるか。できなければ理由 */
  access(op: Op, abs: string): string | null {
    let id = this.identity();
    /* NFS の root_squash: サーバーから見ると root は nobody。利用者のディレクトリには書けない */
    if (id?.uid === 0 && this.sys.mounts.some((m) => m.squash && (abs === m.target || abs.startsWith(`${m.target}/`)))) {
      id = { name: 'nobody', uid: 65534, gid: 65534, group: 'nogroup', groups: ['nogroup'] };
    }
    return id ? guard(op, abs, id, (p, follow) => this.adapter.meta(p, follow)) : null;
  }

  /* sudo: fn の実行中だけ、実際に動く人を差し替える */
  async withUser<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.sudoAs;
    this.sudoAs = name;
    try { return await fn(); } finally { this.sudoAs = prev; }
  }

  /* 新しいシェルを積む（su・sudo -i・bash・ssh）。login はログインシェル（$0 が -bash）、cd なら相手のホームへ移る */
  pushUser(name: string, login: boolean, via?: string, cd = login): void {
    const info = this.userInfo(name);
    const saved = this.adapter.state.clone();
    this.sessions.push({ user: name, umask: login ? 0o022 : this.session.umask, cwd: this.cwd, login, via, saved, limits: { ...this.session.limits, ...(login ? limitsConf(this, name) : {}) } });
    this.applyUserEnv(name, info?.home ?? '/');
    this.adapter.state.arg0 = login ? '-bash' : 'bash';
    if (cd) this.adapter.setCwd(info?.home ?? '/');
  }

  private popUser(): void {
    const s = this.sessions.pop()!;
    if (s.saved) Object.assign(this.adapter.state, s.saved);
    else this.applyUserEnv(this.user, this.home);
    /* ssh を出ると、その ssh が開いていたトンネル（-L）も閉じる */
    for (const f of this.sys.forwards.filter((x) => s.forwards?.includes(x.port))) if (f.pid) this.sys.remove(f.pid);
    this.adapter.setCwd(s.cwd);
  }

  /* 積んだシェルが起動ファイルを読む（bash と同じ順）。
     ログインシェル: /etc/profile → ~/.bash_profile・~/.bash_login・~/.profile のうち最初にあるもの1つ。
     そうでない対話シェル: /etc/bash.bashrc → ~/.bashrc。読めないものは飛ばす */
  async startShell(run: NonNullable<CommandContext['execShell']>, login: boolean): Promise<void> {
    const home = this.home;
    const own = ['.bash_profile', '.bash_login', '.profile'].map((f) => `${home}/${f}`).find((f) => this.adapter.meta(f));
    const files = login ? ['/etc/profile', ...(own ? [own] : [])] : ['/etc/bash.bashrc', `${home}/.bashrc`];
    for (const f of files) {
      if (!this.adapter.meta(f) || this.access('read', f)) continue;
      await run(`. ${f}`);
    }
  }

  private applyUserEnv(name: string, home: string): void {
    this.adapter.setEnv('USER', name);
    this.adapter.setEnv('LOGNAME', name);
    this.adapter.setEnv('HOME', home);
  }

  /* ---- コマンド実行 ---- */

  /* 利用者が打ったコマンド。終わったら onCommand へ流す */
  async execute(line: string, opts: RunOptions = {}): Promise<RunResult> {
    const typed = line.trim();
    const generation = this.generation;
    const expanded = this.adapter.expandHistory(line);
    if ('error' in expanded) {
      const result = { stdout: '', stderr: `bash: ${expanded.error}\n`, exitCode: 1 };
      this.adapter.state.status = 1;
      this.listeners.forEach((fn) => fn({ command: typed, result, typed }));
      return result;
    }
    const command = expanded.line;
    if (expanded.changed) opts.onStdout?.(command + '\n');
    this.recordHistory(command);
    this.interactive = true;
    /* 出力は Gate を通す。Ctrl+Z で止めたら、ためておいて fg / bg で流す */
    const gate = new Gate();
    const ac = new AbortController();
    const through = (fn?: (d: string) => void) => fn && ((d: string) => gate.write(() => fn(d)));
    const run = this.run(command, { onStdout: through(opts.onStdout), onStderr: through(opts.onStderr) }, ac);
    const stopped = new Promise<RunResult>((stop) => {
      this.front = { command, gate, ac, run, stop, say: opts.onStdout };
    });
    const result = await Promise.race([run, stopped]);
    if (this.front?.ac === ac) {
      this.front = null;
      this.interactive = false;
    }
    /* 判定には色を抜いた出力を渡す（grep の色付けで、合った文字の途中に色の印が入るため） */
    const plain = { ...result, stdout: stripAnsi(result.stdout), stderr: stripAnsi(result.stderr) };
    if (generation === this.generation) this.listeners.forEach((fn) => fn({ command: command.trim(), result: plain, typed }));
    return result;
  }

  /* reboot: ジョブを全部終わらせ、su も抜けて、ログインした直後の状態に戻る（ファイルはそのまま） */
  relogin(): void {
    for (const j of this.jobs.list()) this.jobs.signal(j, 'KILL');
    this.jobs.reset();
    this.started = [];
    this.closeInput();
    const user = this.sessions[0].user;
    const home = this.userInfo(user)?.home ?? `/home/${user}`;
    /* ssh でログインし直すと、pam_limits が limits.conf を読み直す */
    this.sessions = [{ user, umask: 0o022, cwd: home, limits: limitsConf(this, user) }];
    this.sudoAs = null;
    if (this.loginState) Object.assign(this.adapter.state, this.loginState.clone());
    this.adapter.setCwd(home);
  }

  /* プロンプトの前に出すもの: 始まったジョブ（[1] 20003）と、終わったジョブ（[1]+  Done …）。bash と同じ */
  jobNotices(): string {
    const start = this.started.map((j) => `[${j.id}] ${j.pid}\n`).join('');
    this.started = [];
    return start + this.jobs.notices();
  }

  /* Ctrl+Z。vi のように入力を読んでいるものは止めない */
  suspend(): boolean {
    if (this.acceptsInput()) return false;
    if (this.jobs.foreground) { this.jobs.stop(this.jobs.foreground); return true; }
    const f = this.front;
    if (!f) return false;
    const job = this.jobs.suspend(f.command, f.run.then((r) => r.exitCode), f.ac, f.gate, this.adapter.pidsFor(f.ac.signal));
    f.say?.(`\n${this.jobs.line(job)}\n`);
    f.stop({ stdout: '', stderr: '', exitCode: 148 });
    return true;
  }

  recordHistory(line: string): void { this.adapter.addHistory(line); }
  incomplete(line: string): boolean { return this.adapter.incomplete(line); }

  /* 判定に流さない実行（リセット時の再生など）。interactive を付けると入力を待てる（テスト用） */
  async run(line: string, opts: RunOptions & { interactive?: boolean } = {}, ac?: AbortController): Promise<RunResult> {
    if (!line.trim()) return { stdout: '', stderr: '', exitCode: 0 };
    if (/^(exit|logout)$/.test(line.trim())) return this.exit();
    const wasInteractive = this.interactive;
    if (opts.interactive) this.interactive = true;
    try {
      const res = await this.adapter.run(line, {
        onStdout: opts.onStdout,
        onStderr: opts.onStderr && ((d) => opts.onStderr!(tidy(d))),
      }, ac);
      return { ...res, stderr: tidy(res.stderr) };
    } catch (e) {
      return { stdout: '', stderr: `${e instanceof Error ? e.message : String(e)}\n`, exitCode: 1 };
    } finally {
      /* Ctrl+Z で止めたコマンドは、あとで終わる。そのときに、別のコマンドの interactive を書き換えない */
      if (opts.interactive) this.interactive = wasInteractive;
    }
  }

  /* 実践運用コース: このホストから抜けたとき（ssh で入ってきた先から exit した）に、つなぎ先を戻す */
  onLogout: (() => RunResult | null) | null = null;

  private exit(): RunResult {
    if (this.sessions.length === 1 && this.onLogout) {
      const r = this.onLogout();
      if (r) return r;
    }
    if (this.sessions.length > 1) {
      const { login, via } = this.sessions[this.sessions.length - 1];
      this.popUser();
      return { stdout: (login ? 'logout\n' : 'exit\n') + (via ? `Connection to ${via} closed.\n` : ''), stderr: '', exitCode: 0 };
    }
    return { stdout: '', stderr: `${DIM}[学習環境] ここからはログアウトできません。やり直すときはリセットボタンを使ってください。${R}\n`, exitCode: 1 };
  }

  onCommand(fn: (e: CommandEvent) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  /* 1つの環境の中で、最初の1回だけ true（案内を何度も出さないため） */
  once(key: string): boolean {
    if (this.said.has(key)) return false;
    this.said.add(key);
    return true;
  }

  /* Ctrl+C。fg で前面に出したジョブがあれば、そちらに届く */
  cancel(): void {
    if (this.jobs.foreground) this.jobs.signal(this.jobs.foreground, 'INT');
    else this.adapter.cancel();
  }

  get cwd(): string {
    return this.adapter.cwd;
  }

  /* 別のコマンドを、今のコマンドの中から呼ぶ（sudo / nice / nohup など） */
  async invoke(ctx: CommandContext, argv: string[], env: Record<string, string> = {}): Promise<number> {
    return ctx.exec?.(argv, { env, stdout: ctx.stdout, stderr: ctx.stderr }) ?? 127;
  }

  /* ---- 判定・コマンドから使うファイル参照（権限は確かめない） ---- */
  readFile(path: string) { return this.adapter.readFile(this.resolvePath(path)); }
  stat(path: string) { return this.adapter.stat(this.resolvePath(path)); }
  meta(path: string, follow = true) { return this.adapter.meta(this.resolvePath(path), follow); }

  /* ---- 全画面コマンド（vi / less）とパスワード入力 ----
     vi はキーを1つずつ await stdin.read() で待つ。TerminalController が押されたキーをここへ流す */
  isInteractive(): boolean { return this.interactive; }

  /* 出力が人の見ている画面へ行くか。ls の色付けと列並べはこのときだけ（パイプの先やテストでは1行に1つ） */
  isTty(ctx: CommandContext): boolean { return this.interactive && ctx.tty === true; }

  openInput(): InputStream {
    const queue: string[] = [];
    const waiters: Array<(s: string | null) => void> = [];
    let closed = false;
    const channel = {
      push(s: string) {
        if (closed) return;
        const w = waiters.shift();
        if (w) w(s); else queue.push(s);
      },
      close() {
        closed = true;
        while (waiters.length) waiters.shift()!(null);
      },
    };
    this.input = channel;
    return {
      close: () => {
        channel.close();
        if (this.input === channel) this.input = null;
      },
      read: () => {
        if (queue.length) return Promise.resolve(queue.shift()!);
        if (closed) return Promise.resolve(null);
        return new Promise((resolve) => waiters.push(resolve));
      },
      readAll: () => Promise.resolve(queue.splice(0).join('')),
    };
  }

  closeInput(): void {
    this.input?.close();
    this.input = null;
  }

  acceptsInput(): boolean { return this.input !== null; }
  /* 貼り付けや日本語の確定は、何文字かまとめて届く。vi は1回の読み取りを1つのキーとして扱うので、
     1文字ずつ（矢印キーなどのエスケープ列はひとかたまりのまま）に分けて渡す */
  pushInput(data: string): void {
    for (const key of data.match(/\x1b\[[0-9;?]*[A-Za-z~]|\x1bO.|\x1b.|[\s\S]/gu) ?? []) this.input?.push(key);
  }

  /* 1行読む（パスワードなど）。echo=false なら打った文字を画面に出さない。
     画面が無いとき（再生・テスト）と Ctrl+C のときは null */
  async readLine(target: CommandContext | CommandContext['stdout'], prompt: string, echo: boolean): Promise<string | null> {
    if (!this.interactive) return null;
    const stdout = 'stdout' in target ? target.stdout : target;
    stdout.write(prompt);
    const input = this.openInput();
    let line = '';
    try {
      for (;;) {
        const key = await input.read();
        if (key === null || key === '\x03') { stdout.write('\n'); return null; }
        for (const ch of key) {
          if (ch === '\r' || ch === '\n') { stdout.write('\n'); return line; }
          if (ch === '\x7f' || ch === '\b') {
            if (line && echo) stdout.write('\b \b');
            line = line.slice(0, -1);
          } else if (ch >= ' ') {
            line += ch;
            if (echo) stdout.write(ch);
          }
        }
      }
    } finally {
      input.close();
    }
  }

  /* ターミナルの実サイズ。vi が画面を組み立て、ls が列に並べるのに使う */
  setViewport(cols: number, rows: number): void { this.vp = { cols, rows }; }
  viewport() { return this.vp; }

  /* ---- パス ---- */
  resolvePath(p: string, cwd = this.cwd): string {
    if (!p) return cwd;
    if (p === '~' || p.startsWith('~/')) p = this.home + p.slice(1);
    const abs = p.startsWith('/') ? p : `${cwd}/${p}`;
    const out: string[] = [];
    for (const s of abs.split('/')) {
      if (!s || s === '.') continue;
      if (s === '..') out.pop(); else out.push(s);
    }
    return '/' + out.join('/');
  }

  /* ---- Tab補完 ----
     先頭の語ならコマンド名、それ以降ならパスを補完する。
     ponytail: クォートの中は見ていない。実際の bash ほど賢くはない */
  async complete(line: string, cursor: number): Promise<Completion> {
    const head = line.slice(0, cursor);
    const word = /(\S*)$/.exec(head)![1];
    const start = cursor - word.length;
    const before = head.slice(0, start).replace(/\s+$/, '');
    const isCommandPos = before === '' || /(\||;|&&|\|\||\bsudo)$/.test(before);

    const done = (list: string[], labels = list): Completion => {
      const items = [...new Set(list)].sort();
      return { start, end: cursor, items, labels: [...new Set(labels)].sort(), common: commonPrefix(items) };
    };

    if (isCommandPos && !word.includes('/')) {
      return done(this.adapter.commandNames().filter((n) => n.startsWith(word)));
    }

    const slash = word.lastIndexOf('/');
    const dirPart = slash < 0 ? '' : word.slice(0, slash + 1);
    const prefix = slash < 0 ? word : word.slice(slash + 1);
    const entries = await this.adapter.readdir(this.resolvePath(dirPart || '.'));
    const hits = entries.filter((e) => e.name.startsWith(prefix) && (prefix.startsWith('.') || !e.name.startsWith('.')));
    const suffix = (e: { name: string; type: string }) => e.name + (e.type === 'directory' ? '/' : '');
    return done(hits.map((e) => dirPart + suffix(e)), hits.map(suffix));
  }

  /* ---- プロンプト ---- */
  promptText(): string {
    return `${this.user}@${this.hostname}:${this.shortCwd()}${this.user === 'root' ? '#' : '$'} `;
  }

  promptAnsi(): string {
    return `\x1b[1;32m${this.user}@${this.hostname}\x1b[0m:\x1b[1;34m${this.shortCwd()}\x1b[0m${this.user === 'root' ? '#' : '$'} `;
  }

  private shortCwd(): string {
    const cwd = this.cwd, home = this.home;
    if (cwd === home) return '~';
    return cwd.startsWith(home + '/') ? '~' + cwd.slice(home.length) : cwd;
  }
}

/* シェルに渡し直すときの引用 */

function commonPrefix(list: string[]): string {
  if (!list.length) return '';
  let p = list[0];
  for (const s of list.slice(1)) while (p && !s.startsWith(p)) p = p.slice(0, -1);
  return p;
}
