/* ファイルに現れない、マシンの状態（Phase 6）
   ------------------------------------------------------------------
   ユーザーは /etc/passwd、サービスの有効/無効は wants のシンボリックリンク、というように、
   ファイルで表せるものはファイルを正本にしている。ここに持つのは、ファイルに無いものだけ。
     プロセス表 / サービスが動いているか / ジャーナル / インストール済みパッケージ /
     ディスクとマウント / ネットワーク / 時刻 */
import { now as clockNow } from './clock';
import type { FileNode, Tree } from './lifoVfs';
import type { ServiceDef } from './catalog';

export interface Proc {
  pid: number;
  ppid: number;
  user: string;
  command: string;     // ps に出るコマンドライン
  stat: string;        // S（待機）・R（実行中）・T（停止）
  nice: number;
  cpu: number;         // %CPU
  mem: number;         // %MEM
  vsz: number;         // KB
  rss: number;         // KB
  tty: string;         // ? / pts/0
  start: number;       // 起動した時刻（ms）
  unit?: string;       // 属している systemd のサービス
  ignore?: string[];   // 無視するシグナル（TERM を無視する、固まったプロセスなど）
  hup?: 'reload';      // HUP で設定を読み直すデーモン
  exe?: string;        // /proc/PID/exe・cwd の行き先（ps に出る名前と違うことがある）
  cwd?: string;
  /* ---- 実践運用コースだけが使う ---- */
  fds?: OpenFile[];                     // 開いているファイル（lsof・/proc/PID/fd）
  environ?: Record<string, string>;     // /proc/PID/environ
  limits?: { nofile?: [number, number]; nproc?: [number, number] };   // /proc/PID/limits（soft, hard）
  threads?: number;
  /* つながっている相手（ss・lsof -i に出る）。lport を書かなければ、こちらから出ていく接続 */
  conns?: Array<{ remote: string; rport: number; lport?: number; state?: 'ESTAB' | 'SYN-SENT' | 'CLOSE-WAIT' | 'TIME-WAIT'; sendq?: number }>;
}

/* プロセスが開いているファイル。node は開いたときの実体（rm で名前が消えても残る） */
export interface OpenFile { fd: number; path: string; node: FileNode; mode: 'r' | 'w' | 'u' }

/* GnuPG の鍵（第74回）。secret は秘密鍵のパスフレーズの印（'' はパスフレーズ無し、無いなら公開鍵だけ）。
   trust: 自分の鍵は ultimate、取り込んだだけの鍵は unknown、自分の鍵で署名して確かめた鍵は full */
export interface GpgKey { uid: string; fpr: string; sub: string; created: number; expires: number; secret?: string; trust: 'ultimate' | 'full' | 'unknown' }

export interface LogEntry {
  t: number;
  unit?: string;
  ident: string;       // systemd / sshd / kernel …
  pid?: number;
  msg: string;
  prio: number;        // 3: err, 4: warning, 6: info
}

export interface Disk {
  name: string;        // sda / sda1
  size: number;        // バイト
  kind: 'disk' | 'part' | 'lvm' | 'raid';   // lvm は論理ボリューム（name は mapper/VG-LV）、raid はソフトウェア RAID のアレイ（md0）
  fstype?: string;
  uuid?: string;
  tree?: Tree;         // フォーマットしたパーティションの中身（マウントしていない間はここにしまっておく）
  usb?: boolean;       // USB でつないだディスク（lsusb に出る。usb_storage が無いと /dev に現れない）
  /* ディスク: パーティションの区切り方（無ければ、まだ区切っていない） */
  table?: 'gpt' | 'dos';
  diskId?: string;
  /* パーティション: 何セクタ目から何セクタ分か、種類（fdisk の Type）。ファイルシステム: 名札（LABEL）、壊れているか、マウントした回数 */
  start?: number;
  sectors?: number;
  ptype?: string;
  label?: string;
  errors?: boolean;
  mounts?: number;
  checked?: number;    // 最後に fsck した時刻
  lastOn?: string;     // 最後にマウントした場所（tune2fs -l の Last mounted on）
  /* 論理ボリューム: ファイルシステムの大きさ（lvextend で広げても、resize2fs するまでは前のまま） */
  fsSize?: number;
  /* RAID のアレイ（kind: 'raid'）: 部品のパーティション（sdb1 など。lsblk でその下に出す）。部品の状態は実践運用コースの mdraid が持つ */
  members?: string[];
}

/* LVM（第67回）: 物理ボリュームは Disk の fstype が LVM2_member のもの。ボリュームグループと論理ボリューム。大きさはエクステント（4MiB）の数 */
export interface VolumeGroup { name: string; pvs: string[]; uuid: string }
export interface LogicalVolume { vg: string; name: string; extents: number; on: Array<{ pv: string; extents: number }> }

/* 使っている swap（swapon）。size は KiB */
export interface Swap { name: string; type: 'file' | 'partition'; size: number; prio: number }

export interface Mount {
  source: string;
  target: string;
  fstype: string;
  options: string;
  under?: Tree;        // マウントする前にそのディレクトリにあった中身（umount で戻す）
  squash?: boolean;    // NFS の root_squash: この下では root も nobody として権限を調べる
}

export interface ServiceState {
  active: 'active' | 'inactive' | 'failed';
  since: number;
  result?: string;     // failed の理由（exit-code / signal）
  /* Type=oneshot の最後の実行（終了コード・PID）と、.timer の前回・次回の時刻（commands/timers.ts） */
  exit?: number;
  pid?: number;
  last?: number;
  next?: number;
}

export type Distro = 'ubuntu' | 'rhel';

/* ufw の規則。to は「22/tcp」「Nginx Full」の書き方。実践運用コースでは from（送り元）・out（外向き）・REJECT・LIMIT も使う */
export interface UfwRule { action: 'ALLOW' | 'DENY' | 'REJECT' | 'LIMIT'; to: string; from?: string; out?: boolean; comment?: string }

/* 教材の env に書けるプロセス（書かなかった項目は既定値） */
export type ProcSpec = Partial<Omit<Proc, 'command'>> & { command: string };

export class SystemState {
  procs: Proc[] = [];
  /* マシンの大きさ（実践運用コースでホストごとに変える） */
  hw = { cpus: 2, memKb: 4009164 };
  /* ログインしてきた相手の IP（w・last・ss・auth.log に出る）。教材ではノートPC */
  clientIp = '192.168.1.5';
  /* /etc/systemd/system に置いた、パッケージに属さないサービス（自作アプリなど） */
  localUnits = new Map<string, ServiceDef>();
  /* この台の時計のずれ（ms）。時刻同期が止まった台など。date・timedatectl・ログの時刻に足す */
  skew = 0;
  /* systemd が読み込んだユニットの設定（ユニットファイル＋ドロップイン）。起動時と daemon-reload で読み直す。無ければファイルのまま */
  unitLoaded = new Map<string, { files: string[]; text: string }>();
  /* Restart= で systemd が起動し直した回数（systemctl show の NRestarts）。手で start・restart・stop すると 0 に戻る */
  nRestarts = new Map<string, number>();
  private nextPid = 1400;
  /* サービスに振った最後の PID。止めたサービスの番号を、次に起動したものへ使い回さない（再起動で 0 に戻す） */
  lastServicePid = 0;
  services = new Map<string, ServiceState>();
  journal: LogEntry[] = [];
  installed = new Set<string>();
  disks: Disk[] = [];
  mounts: Mount[] = [];
  /* 実践運用コース: ネットワークのファイルシステム（NFS など、ホスト:/パス）をつなぐ。運用のエンジンが差し込む。だめならエラー文 */
  netMount?: (spec: string, target: string, opts: string) => string | null;
  /* du がディレクトリに足すバイト数（VFS に置いていない OS のファイルのぶん。実践運用コースが /usr/lib に足す） */
  duExtra?: (abs: string) => number;
  /* 実践運用コース: /proc に足すファイル（/proc/mdstat など。名前 → 中身）と、path に書き込む速さ（バイト/秒。dd が使う） */
  procExtra?: () => Record<string, string>;
  ioRate?: (abs: string) => number;
  distro: Distro = 'ubuntu';
  bootTime = clockNow() - ((3 * 24 + 2) * 60 + 14) * 60e3;   // 3日と2時間14分前に起動した（reboot で今になる）
  loginTime = this.bootTime + 7200e3;                           // ssh でログインしてきた時刻（起動の2時間後）
  /* 起動とログインの記録（last と journalctl --list-boots）。end が無いものは続いている */
  boots: Array<{ start: number; end?: number; id: string }> = [];
  logins: Array<{ start: number; end?: number; user?: string; from?: string; tty?: string }> = [];   // user・from が無いものは自分（rt.user）
  /* 今のターゲット（runlevel / systemctl isolate） */
  target = 'graphical.target';
  prevTarget = '';
  shutdownAt?: number;   // shutdown +10 の予約
  /* at の予約（時刻が来ても動かない。atq で見て、atrm で消すだけ） */
  atJobs: Array<{ id: number; t: number; user: string; commands: string }> = [];
  timezone = 'Asia/Tokyo';   // 日本に置いたサーバー（動かしているパソコンのタイムゾーンには合わせない）
  /* カーネル: GRUB から渡された引数（/proc/cmdline）、読み込んでいるモジュール（新しく読んだものが先頭）、sysctl の値（/proc/sys） */
  cmdline = '';
  modules: string[] = [];
  sysctl: Record<string, string> = {};
  /* USB でつないでいるが、ドライバ（usb_storage）を外したので /dev に見えていないディスク */
  unplugged: Disk[] = [];
  swaps: Swap[] = [];
  /* ssh -L で開いたトンネル（port に来たものを host:hostport へ送る）。pid のプロセスが消えたら閉じる */
  forwards: Array<{ port: number; host: string; hostport: number; pid?: number }> = [];
  /* ssh-agent（第72回）: 預かっている鍵（開けたままの秘密鍵）。sock は SSH_AUTH_SOCK に入れる場所 */
  agents: Array<{ pid: number; sock: string; keys: Array<{ file: string; pub: string }> }> = [];
  /* GnuPG: ホームごとの鍵の束、gpg-agent が覚えているパスフレーズ（開けた鍵）、trustdb を点検したホーム */
  gpg: Record<string, GpgKey[]> = {};
  gpgCache = new Set<string>();
  gpgChecked = new Set<string>();
  /* 入れなかったログイン（lastb。/var/log/btmp の中身） */
  badLogins: Array<{ user: string; from: string; t: number }> = [];
  /* locate の索引（updatedb で作る。作ったあとにできたファイルは、次の updatedb まで見つからない） */
  locateDb: string[] | null = null;
  /* systemd-run --on-active で作ったタイマー（時刻が来ても動かない。list-timers に出るだけ） */
  runTimers: Array<{ unit: string; at: number; command: string }> = [];
  /* ldconfig が作る、共有ライブラリの索引（/etc/ld.so.cache） */
  ldCache: Array<{ name: string; path: string }> | null = null;
  /* メール（第70回）: newaliases で読んだ別名、送れずに残っているもの（mailq）、ログの番号 */
  mail: { aliases: Record<string, string[]>; queue: Array<{ id: string; from: string; to: string[]; size: number; t: number; reason: string }>; seq: number } = { aliases: { postmaster: ['root'] }, queue: [], seq: 0 };
  /* 印刷（第71回。CUPS を入れたときに作る） */
  cups: { printers: import('./commands/cups').Printer[]; jobs: Array<{ id: number; printer: string; user: string; file: string; size: number; t: number; text: string; copies: number }>; next: number; default: string } | null = null;
  vgs: VolumeGroup[] = [];
  lvs: LogicalVolume[] = [];
  readonly shellPid = 1234;
  /* パッケージ: apt update したか（しないと、新しい版があることを知らない）、上げた版、設定だけ残っているもの（dpkg -l の rc） */
  listsFresh = false;
  versions = new Map<string, string>();
  leftover = new Set<string>();
  /* dnf history（RHEL 系）。1番は OS を入れたとき */
  dnfHistory: Array<{ cmd: string; t: number; action: string; n: number }> = [];
  /* nice / nohup で動かしている自分のコマンド（PID は Lifo の registry のもの）。ps には中のコマンドを NI 付きで出す */
  wrapped = new Map<number, { command: string; nice: number }>();
  /* ネットワーク */
  ip = '192.168.1.10';
  gateway = '192.168.1.1';
  /* ip addr add で足したアドレス（192.168.1.20/24 など）。reboot で消える */
  extraAddrs: string[] = [];
  /* eth0 が動いているか（ip link set eth0 down / up） */
  linkUp = true;
  /* ufw（Ubuntu のファイアウォール）。規則は「22/tcp」のような書き方で持つ */
  ufw: { active: boolean; rules: UfwRule[]; logging?: boolean } = { active: false, rules: [] };
  /* sshd が起動・reload したときに読んだ設定（sshd_config を書き換えても、reload するまでは前のまま） */
  sshd: Record<string, string> = {};
  dns: Record<string, string> = {
    'example.com': '93.184.215.14',
    'www.example.com': '93.184.215.14',
    'linux-kouza.example': '203.0.113.20',
    'dns.google': '8.8.8.8',
  };

  spawn(spec: ProcSpec): Proc {
    /* 番号を指定しなければ、まだ使われていない番号を振る（サービスのメインが先に番号を取っていることがある） */
    let pid = spec.pid;
    if (pid === undefined) {
      while (this.procs.some((x) => x.pid === this.nextPid)) this.nextPid++;
      pid = this.nextPid++;
    }
    const p: Proc = {
      ppid: 1, user: 'root', stat: 'S', nice: 0, cpu: 0, mem: 0.1,
      vsz: 10000, rss: 5000, tty: '?', start: clockNow(),
      ...(Object.fromEntries(Object.entries(spec).filter(([, v]) => v !== undefined)) as ProcSpec), pid,
    };
    /* 仮想メモリ（VSZ）は、使っている実メモリ（RSS）より小さくならない */
    if (spec.vsz === undefined && p.rss > 0) p.vsz = Math.max(p.vsz, Math.round(p.rss * 1.6 + 8000));
    this.procs.push(p);
    return p;
  }

  /* プロセスが消える。子プロセスも一緒に消える */
  remove(pid: number): void {
    const gone = new Set([pid]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const p of this.procs) if (!gone.has(p.pid) && gone.has(p.ppid)) { gone.add(p.pid); grew = true; }
    }
    this.procs = this.procs.filter((p) => !gone.has(p.pid));
  }

  log(ident: string, msg: string, opts: { unit?: string; pid?: number; prio?: number; t?: number } = {}): void {
    this.journal.push({ t: opts.t ?? clockNow() + this.skew, ident, msg, unit: opts.unit, pid: opts.pid, prio: opts.prio ?? 6 });
  }
}

/* ---- 時刻の表示（timedatectl で変えたタイムゾーンで出す） ---- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface Clock {
  y: number; mo: number; d: number; h: number; mi: number; s: number; wd: number;
  zone: string;        // JST / UTC
  offset: string;      // +0900
}

export function clock(ms: number, timeZone: string): Clock {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short', timeZoneName: 'longOffset',
  }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const off = /GMT([+-]\d\d):?(\d\d)?/.exec(parts.timeZoneName ?? '');
  const offset = off ? `${off[1]}${off[2] ?? '00'}` : '+0000';
  const zone = offset === '+0900' ? 'JST' : offset === '+0000' ? 'UTC' : `GMT${offset}`;
  return {
    y: Number(parts.year), mo: Number(parts.month) - 1, d: Number(parts.day), h: Number(parts.hour) % 24,
    mi: Number(parts.minute), s: Number(parts.second), wd: DAYS.indexOf(parts.weekday), zone, offset,
  };
}

const p2 = (n: number) => String(n).padStart(2, '0');

/* journalctl / syslog の日時（Sep 30 12:34:56） */
export function logTime(ms: number, tz: string): string {
  const c = clock(ms, tz);
  return `${MONTHS[c.mo]} ${p2(c.d)} ${p2(c.h)}:${p2(c.mi)}:${p2(c.s)}`;
}

/* journalctl --since / date -d の日時。today・yesterday・「10 minutes ago」・「-1h」・「2026-09-30 12:00」・「12:00」。読めなければ null */
export function parseWhen(spec: string, tz: string, now = clockNow()): number | null {
  const s = spec.trim().toLowerCase();
  const c = clock(now, tz);
  const offMin = (Number(c.offset.slice(0, 3)) * 60) + Math.sign(Number(c.offset.slice(0, 3)) || 1) * Number(c.offset.slice(3));
  const midnight = (y: number, mo: number, d: number) => Date.UTC(y, mo, d) - offMin * 60000;
  const today = midnight(c.y, c.mo, c.d);
  if (s === 'now') return now;
  if (s === 'today') return today;
  if (s === 'yesterday') return today - 86400e3;
  if (s === 'tomorrow') return today + 86400e3;
  const units: Record<string, number> = { s: 1e3, sec: 1e3, second: 1e3, m: 60e3, min: 60e3, minute: 60e3, h: 3600e3, hour: 3600e3, d: 86400e3, day: 86400e3, w: 604800e3, week: 604800e3 };
  const ago = /^(\d+)\s*(s|sec|second|m|min|minute|h|hour|d|day|w|week)s?\s+ago$/.exec(s) ?? /^-(\d+)\s*(s|sec|second|m|min|minute|h|hour|d|day|w|week)s?$/.exec(s);
  if (ago) return now - Number(ago[1]) * units[ago[2]];
  /* 先の時刻: 「3 days」「+2 hours」「now + 10 minutes」（at の書き方） */
  const ahead = /^(?:now\s*)?\+?\s*(\d+)\s*(s|sec|second|m|min|minute|h|hour|d|day|w|week)s?$/.exec(s);
  if (ahead) return now + Number(ahead[1]) * units[ahead[2]];
  const dt = /^(?:(\d{4})-(\d{1,2})-(\d{1,2}))?\s*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (dt && (dt[1] || dt[4])) {
    const base = dt[1] ? midnight(Number(dt[1]), Number(dt[2]) - 1, Number(dt[3])) : today;
    return base + (Number(dt[4] ?? 0) * 3600 + Number(dt[5] ?? 0) * 60 + Number(dt[6] ?? 0)) * 1000;
  }
  return null;
}

/* date の書式（+%Y-%m-%d など）。書式が無ければ Wed Sep 30 12:34:56 JST 2026 */
export function formatDate(ms: number, tz: string, fmt?: string): string {
  const c = clock(ms, tz);
  const map: Record<string, string> = {
    Y: String(c.y), m: p2(c.mo + 1), d: p2(c.d), H: p2(c.h), M: p2(c.mi), S: p2(c.s),
    a: DAYS[c.wd], b: MONTHS[c.mo], e: String(c.d).padStart(2, ' '), Z: c.zone, z: c.offset,
    s: String(Math.floor(ms / 1000)), j: String(Math.floor((Date.UTC(c.y, c.mo, c.d) - Date.UTC(c.y, 0, 0)) / 864e5)).padStart(3, '0'),
    F: `${c.y}-${p2(c.mo + 1)}-${p2(c.d)}`, T: `${p2(c.h)}:${p2(c.mi)}:${p2(c.s)}`, n: '\n', '%': '%',
  };
  if (fmt === undefined) return `${DAYS[c.wd]} ${MONTHS[c.mo]} ${String(c.d).padStart(2, ' ')} ${map.T} ${c.zone} ${c.y}`;
  return fmt.replace(/%(.)/g, (all, k: string) => map[k] ?? all);
}

/* uptime の「3 days,  2:14」 */
export function upFor(bootTime: number, now = clockNow()): string {
  const min = Math.max(0, Math.floor((now - bootTime) / 60e3));   // reboot の直後は、起動が少し先の時刻になっている
  const days = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return `${days ? `${days} day${days > 1 ? 's' : ''}, ` : ''}${String(h).padStart(2, ' ')}:${p2(m)}`;
}
