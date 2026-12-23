/* プロセス: ps / top / kill / pgrep / pkill / killall / nice / renice / nohup / uptime / free
   ------------------------------------------------------------------
   プロセス表は SystemState.procs（サービスや教材が置いたもの）と、
   Lifo が実際に動かしているジョブ（sleep 100 & など）を合わせたもの。
   ponytail: 時間は進まないので、%CPU や TIME は置いた値のまま。 */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import type { Proc } from '../sys';
import { clock, formatDate, upFor } from '../sys';
import { swapTotal } from './storage';
import { serviceKilled } from './systemd';
import { fail, out, parse, width, type Ctx } from './util';

/* kill -l に出す一覧（Linux と同じ番号）。送ったときの動きは signal() で決める */
const SIGNALS: Array<[number, string]> = [
  ...'HUP INT QUIT ILL TRAP ABRT BUS FPE KILL USR1 SEGV USR2 PIPE ALRM TERM STKFLT CHLD CONT STOP TSTP TTIN TTOU URG XCPU XFSZ VTALRM PROF WINCH IO PWR SYS'
    .split(' ').map((n, i): [number, string] => [i + 1, n]),
  ...Array.from({ length: 31 }, (_, i): [number, string] => [34 + i, i === 0 ? 'RTMIN' : i === 30 ? 'RTMAX' : i <= 15 ? `RTMIN+${i}` : `RTMAX-${30 - i}`]),
];
/* 送っても何も起きない（無視される）シグナル */
const HARMLESS = ['CHLD', 'URG', 'WINCH', 'USR1', 'USR2'];
const sigName = (s: string): string | null => {
  const up = s.toUpperCase().replace(/^SIG/, '');
  if (/^\d+$/.test(up)) return SIGNALS.find(([n]) => n === Number(up))?.[1] ?? null;
  return SIGNALS.some(([, n]) => n === up) ? up : null;
};
const sigNum = (name: string) => SIGNALS.find(([, n]) => n === name)![0];

interface Row extends Proc { job?: boolean }

/* サービスなどのプロセスと、Lifo が動かしているジョブ（自分が打ったコマンド）を1つの表にする */
function table(rt: LinuxRuntime): Row[] {
  const jobs: Row[] = rt.adapter.jobs()
    .filter((j) => !['nice', 'nohup'].includes(j.argv[0]) || rt.sys.wrapped.has(j.pid))
    .map((j) => ({
      pid: j.pid, ppid: rt.sys.shellPid, user: rt.user, command: rt.sys.wrapped.get(j.pid)?.command ?? j.argv.join(' '), stat: stateOf(rt, j.pid),
      nice: rt.sys.wrapped.get(j.pid)?.nice ?? 0, cpu: 0, mem: 0.1, vsz: 8000, rss: 2000, tty: 'pts/0', start: j.start, job: true,
    }));
  return [...rt.sys.procs, ...jobs].sort((a, b) => a.pid - b.pid);
}

/* 自分のコマンドの STAT。止めたジョブは T、バックグラウンドは S、前面で動いているもの（ps 自身など）は R+ */
function stateOf(rt: LinuxRuntime, pid: number): string {
  const job = rt.jobs.byPid(pid);
  return !job ? 'R+' : job.state === 'Stopped' ? 'T' : 'S';
}

/* コマンド名（comm）。Linux と同じく15文字で切れる（systemd-resolved → systemd-resolve） */
const cmdName = (p: Proc) => (p.pid === 1 ? 'systemd' : p.command.startsWith('[') ? p.command.slice(1, -1) : p.command.split(/[\s:]/)[0].split('/').pop()!.replace(/^-/, '')).slice(0, 15);
const cpuTime = (p: Proc) => { const s = Math.round(p.cpu * 3); return `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const startCol = (rt: LinuxRuntime, p: Proc) => {
  const c = clock(p.start, rt.sys.timezone), now = clock(clockNow(), rt.sys.timezone);
  return c.d === now.d && c.mo === now.mo ? `${String(c.h).padStart(2, '0')}:${String(c.mi).padStart(2, '0')}` : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][c.mo]}${String(c.d).padStart(2, '0')}`;
};

type Col = [header: string, width: number, value: (p: Row) => string, left?: boolean];
function columns(rt: LinuxRuntime): Record<string, Col> {
  return {
    user: ['USER', 8, (p) => p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, true],
    uid: ['UID', 8, (p) => p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, true],
    pid: ['PID', 7, (p) => String(p.pid)],
    ppid: ['PPID', 7, (p) => String(p.ppid)],
    '%cpu': ['%CPU', 4, (p) => p.cpu.toFixed(1)], pcpu: ['%CPU', 4, (p) => p.cpu.toFixed(1)],
    '%mem': ['%MEM', 4, (p) => p.mem.toFixed(1)], pmem: ['%MEM', 4, (p) => p.mem.toFixed(1)],
    vsz: ['VSZ', 6, (p) => String(p.vsz)], rss: ['RSS', 5, (p) => String(p.rss)],
    tty: ['TTY', 8, (p) => p.tty, true], tt: ['TT', 8, (p) => p.tty, true],
    stat: ['STAT', 4, (p) => p.stat + (p.nice > 0 ? 'N' : p.nice < 0 ? '<' : ''), true], s: ['S', 1, (p) => p.stat[0], true],
    start: ['START', 5, (p) => startCol(rt, p)], stime: ['STIME', 5, (p) => startCol(rt, p), true],
    lstart: ['STARTED', 24, (p) => formatDate(p.start, rt.sys.timezone, '%a %b %e %H:%M:%S %Y'), true],
    etime: ['ELAPSED', 11, (p) => elapsed(clockNow() - p.start)], etimes: ['ELAPSED', 7, (p) => String(Math.floor((clockNow() - p.start) / 1000))],
    time: ['TIME', 8, (p) => cpuTime(p)], c: ['C', 1, (p) => String(Math.round(p.cpu))],
    ni: ['NI', 3, (p) => String(p.nice)], nice: ['NI', 3, (p) => String(p.nice)], pri: ['PRI', 3, (p) => String(80 + p.nice)],
    comm: ['COMMAND', 0, (p) => cmdName(p), true], ucmd: ['CMD', 0, (p) => cmdName(p), true], cmd: ['CMD', 0, (p) => p.command, true],
    args: ['COMMAND', 0, (p) => p.command, true], command: ['COMMAND', 0, (p) => p.command, true],
  };
}

/* ps の ELAPSED（[[日-]時:]分:秒） */
function elapsed(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86400), h = Math.floor(t / 3600) % 24, m = Math.floor(t / 60) % 60, s = t % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d ? `${d}-` : ''}${d || h ? `${p(h)}:` : ''}${p(m)}:${p(s)}`;
}

function render(rt: LinuxRuntime, rows: Row[], fields: string[], width: number): string {
  const cols = columns(rt);
  const use = fields.map((f) => cols[f.toLowerCase()] ?? cols.cmd);
  const line = (vals: string[]) => vals.map((v, i) => {
    const [, w, , left] = use[i];
    return i === vals.length - 1 ? v : left ? v.padEnd(w) : v.padStart(w);
  }).join(' ').slice(0, width);
  return [line(use.map((c) => c[0])), ...rows.map((r) => line(use.map((c) => c[2](r))))].join('\n') + '\n';
}

/* --sort=-%cpu のような並べ替え（- で降順） */
function sortRows(rows: Row[], spec: string | undefined): Row[] {
  if (!spec) return rows;
  const desc = spec.startsWith('-');
  const key = spec.replace(/^[-+]/, '').toLowerCase();
  const v = (r: Row) => (key.includes('cpu') ? r.cpu : key.includes('mem') ? r.mem : key === 'rss' ? r.rss : key.includes('start') ? r.start : r.pid);
  return [...rows].sort((a, b) => (desc ? v(b) - v(a) : v(a) - v(b)));
}

/* --forest（BSD の f）: 親子の順に並べ、子のコマンドに \_ を付ける */
function forest(rows: Row[]): Row[] {
  const pids = new Set(rows.map((r) => r.pid));
  const kids = new Map<number, Row[]>();
  for (const r of rows) {
    const k = pids.has(r.ppid) && r.ppid !== r.pid ? r.ppid : -1;
    kids.set(k, [...(kids.get(k) ?? []), r]);
  }
  const list: Row[] = [];
  const walk = (r: Row, depth: number) => {
    list.push(depth ? { ...r, command: `${'    '.repeat(depth - 1)} \\_ ${r.command}` } : r);
    for (const c of kids.get(r.pid) ?? []) walk(c, depth + 1);
  };
  for (const r of kids.get(-1) ?? []) walk(r, 0);
  return list;
}

function ps(rt: LinuxRuntime, ctx: Ctx): number {
  const width = rt.isTty(ctx) ? rt.viewport().cols : 1000;
  let rows = table(rt);
  const bsd = ctx.args.length > 0 && /^[auxwf]+$/.test(ctx.args[0]);
  if (bsd) {
    const f = ctx.args[0];
    if (!f.includes('a')) rows = rows.filter((r) => r.user === rt.user);
    if (!f.includes('x')) rows = rows.filter((r) => r.tty !== '?');
    rows = sortRows(rows, parse(ctx.args.slice(1), ['sort']).values.get('sort'));
    if (f.includes('f') || ctx.args.includes('--forest')) rows = forest(rows);
    const fields = f.includes('u') ? ['user', 'pid', '%cpu', '%mem', 'vsz', 'rss', 'tty', 'stat', 'start', 'time', 'command'] : ['pid', 'tty', 'stat', 'time', 'command'];
    return out(ctx, render(rt, rows, fields, width)), 0;
  }
  const p = parse(ctx.args, ['u', 'U', 'p', 'o', 'sort', 'C']);
  if (!(p.flags.has('e') || p.flags.has('A'))) {
    if (p.values.has('u') || p.values.has('U')) rows = rows.filter((r) => (p.values.get('u') ?? p.values.get('U'))!.split(',').includes(r.user));
    else if (p.values.has('p')) rows = rows.filter((r) => p.values.get('p')!.split(',').map(Number).includes(r.pid));
    else if (p.values.has('C')) rows = rows.filter((r) => cmdName(r) === p.values.get('C'));
    else rows = rows.filter((r) => r.tty === 'pts/0' && r.user === rt.user);
  }
  rows = sortRows(rows, p.values.get('sort'));
  if (p.flags.has('forest') || p.flags.has('H')) rows = forest(rows);
  let fields = ['pid', 'tty', 'time', 'ucmd'];
  if (p.flags.has('f')) fields = ['uid', 'pid', 'ppid', 'c', 'stime', 'tty', 'time', 'cmd'];
  if (p.flags.has('l')) fields = ['s', 'uid', 'pid', 'ppid', 'c', 'pri', 'ni', 'tty', 'time', 'comm'];
  if (p.values.has('o')) fields = p.values.get('o')!.split(',');
  const headerless = fields.map((f) => f.split('=')[0]);
  let text = render(rt, rows, headerless, width);
  if (fields.some((f) => f.endsWith('='))) text = text.split('\n').slice(1).join('\n');
  return out(ctx, text), 0;
}

export function memory(rt: LinuxRuntime) {
  const total = rt.sys.hw.memKb;
  const used = 402000 + rt.sys.procs.reduce((t, p) => t + p.rss, 0);
  const cache = 891200;
  return { total, used, cache, free: total - used - cache, avail: total - used, swap: swapTotal(rt) };
}

export const loads = (rt: LinuxRuntime) => {
  const busy = rt.sys.procs.reduce((t, p) => t + (p.stat.startsWith('T') ? 0 : p.cpu), 0) / 100;
  return [0.08 + busy, 0.03 + busy * 0.9, 0.01 + busy * 0.6].map((x) => x.toFixed(2));
};

export function topText(rt: LinuxRuntime, maxRows: number, sortBy: 'cpu' | 'mem' = 'cpu'): string {
  const rows = table(rt);
  const now = clock(clockNow(), rt.sys.timezone);
  const m = memory(rt);
  const busy = rows.reduce((t, r) => t + (r.stat.startsWith('T') ? 0 : r.cpu), 0);
  const us = Math.min(99, busy / rt.sys.hw.cpus + 1.3);
  const running = rows.filter((r) => r.stat.startsWith('R') || r.cpu > 50).length || 1;
  const mib = (kb: number) => (kb / 1024).toFixed(1).padStart(8);
  const head = `top - ${String(now.h).padStart(2, '0')}:${String(now.mi).padStart(2, '0')}:${String(now.s).padStart(2, '0')} up ${upFor(rt.sys.bootTime)},  1 user,  load average: ${loads(rt).join(', ')}\n`
    + `Tasks: ${String(rows.length + 100).padStart(3)} total,   ${running} running, ${rows.length + 100 - running} sleeping,   ${rows.filter((r) => r.stat.startsWith('T')).length} stopped,   0 zombie\n`
    + `%Cpu(s):${us.toFixed(1).padStart(5)} us,  0.7 sy,  0.0 ni,${(99.3 - us).toFixed(1).padStart(5)} id,  0.0 wa,  0.0 hi,  0.0 si,  0.0 st\n`
    + `MiB Mem : ${mib(m.total)} total, ${mib(m.free)} free, ${mib(m.used)} used, ${mib(m.cache)} buff/cache\n`
    + `MiB Swap: ${mib(m.swap)} total, ${mib(m.swap)} free, ${mib(0)} used. ${mib(m.avail)} avail Mem\n\n`
    + '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n';
  const list = [...rows].sort((a, b) => (sortBy === 'mem' ? b.mem - a.mem : b.cpu - a.cpu) || a.pid - b.pid).slice(0, maxRows);
  return head + list.map((r) => `${String(r.pid).padStart(7)} ${r.user.slice(0, 8).padEnd(8)}  ${String(20 + r.nice).padStart(2)} ${String(r.nice).padStart(3)} ${String(r.vsz).padStart(7)} ${String(r.rss).padStart(6)} ${String(Math.round(r.rss / 2)).padStart(6)} ${r.stat[0]} ${r.cpu.toFixed(1).padStart(5)} ${r.mem.toFixed(1).padStart(5)} ${(cpuTime(r).slice(3) + '.00').padStart(9)} ${cmdName(r)}`).join('\n') + '\n';
}

async function top(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const batch = parse(ctx.args, ['n', 'd']).flags.has('b') || !rt.isInteractive();
  const rows = batch ? 1000 : Math.max(5, rt.viewport().rows - 8);
  out(ctx, topText(rt, rows));
  if (batch) return 0;
  /* 本物の top は数秒ごとに描き直す。ここでは1回描いて、キーを待つ（P で CPU 順、M でメモリ順、q か Ctrl+C で終わる） */
  out(ctx, '\x1b[2m（P: CPU の順 / M: メモリの順 / q: 終了）\x1b[0m');
  const input = rt.openInput();
  try {
    for (;;) {
      const k = await input.read();
      if (k === null || k === 'q' || k === '\x03') break;
      if (k === 'P' || k === 'M') out(ctx, `\x1b[2J\x1b[H${topText(rt, rows, k === 'M' ? 'mem' : 'cpu')}\x1b[2m（P: CPU の順 / M: メモリの順 / q: 終了）\x1b[0m`);
    }
  } finally {
    rt.closeInput();
  }
  out(ctx, '\n');
  return 0;
}

/* 止めるシグナル（kill -STOP、Ctrl+Z の TSTP、端末の入出力の TTIN / TTOU） */
const stopish = (sig: string) => ['STOP', 'TSTP', 'TTIN', 'TTOU'].includes(sig);

/* pstree: 親子関係を木にして出す。同じ名前の兄弟は 2*[sleep] のようにまとめる */
function pstree(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args);
  const rows = table(rt);
  const root = p.operands[0] ? Number(p.operands[0]) : 1;
  if (!rows.some((r) => r.pid === root)) return 1;
  const label = (r: Row) => (p.flags.has('p') ? `${cmdName(r)}(${r.pid})` : cmdName(r));
  const draw = (r: Row): string[] => {
    /* 兄弟は名前の順（-n なら PID の順） */
    const kids = rows.filter((c) => c.ppid === r.pid && c.pid !== r.pid)
      .sort((a, b) => (p.flags.has('n') ? a.pid - b.pid : cmdName(a) < cmdName(b) ? -1 : cmdName(a) > cmdName(b) ? 1 : a.pid - b.pid));
    const name = label(r);
    if (!kids.length) return [name];
    /* 1行に収まる子は、同じ見た目のものをまとめる */
    const drawn: string[][] = [];
    for (const k of kids) {
      const lines = draw(k);
      const same = !p.flags.has('p') && lines.length === 1 ? drawn.find((d) => d.length === 1 && d[0].replace(/^\d+\*\[(.*)\]$/, '$1') === lines[0]) : undefined;
      if (same) {
        const n = Number(/^(\d+)\*/.exec(same[0])?.[1] ?? 1) + 1;
        same[0] = `${n}*[${lines[0]}]`;
      } else drawn.push(lines);
    }
    const pad = ' '.repeat(width(name));
    if (drawn.length === 1) return [`${name}───${drawn[0][0]}`, ...drawn[0].slice(1).map((l) => `${pad}   ${l}`)];
    return drawn.flatMap((lines, i) => {
      const last = i === drawn.length - 1;
      const head = i === 0 ? `${name}─┬─` : `${pad} ${last ? '└─' : '├─'}`;
      return [head + lines[0], ...lines.slice(1).map((l) => `${pad} ${last ? '  ' : '│ '}${l}`)];
    });
  };
  return out(ctx, draw(rows.find((r) => r.pid === root)!).join('\n') + '\n'), 0;
}

/* シグナルを1つのプロセスへ送る。送れなければ理由 */
function signal(rt: LinuxRuntime, pid: number, sig: string): string | null {
  const p = rt.sys.procs.find((x) => x.pid === pid);
  const me = rt.identity()!;
  if (!p) {
    /* ジョブのプロセスなら、ジョブごと（止める・再開する・終わらせる） */
    const job = rt.jobs.byPid(pid);
    if (job) { rt.jobs.signal(job, stopish(sig) ? 'STOP' : sig); return null; }
    if (!rt.adapter.isJob(pid)) return 'No such process';
    if (sig !== 'CONT' && !HARMLESS.includes(sig) && !stopish(sig)) rt.adapter.killJob(pid);
    return null;
  }
  if (me.uid !== 0 && p.user !== me.name) return 'Operation not permitted';
  if (stopish(sig)) { p.stat = 'T' + p.stat.slice(1); return null; }
  if (sig === 'CONT') { p.stat = (p.cpu > 1 ? 'R' : 'S') + p.stat.slice(1); return null; }
  if (HARMLESS.includes(sig)) return null;
  if (p.pid === 1 || p.command.startsWith('[')) return null;   // init とカーネルスレッドはシグナルでは死なない
  if (p.pid === rt.sys.shellPid) {
    if (sig !== 'KILL') return null;   // 対話中の bash は TERM を無視する
    return '\x1b[2m[学習環境] 自分のログインシェルを kill -9 しました。本物のサーバーなら、ここで接続が切れてログアウトしています\x1b[0m';
  }
  if (sig !== 'KILL' && p.ignore?.includes(sig)) return null;
  if (sig === 'HUP' && p.hup === 'reload') {
    if (p.unit) rt.log(cmdName(p), 'Received SIGHUP, reloading configuration.', { unit: `${p.unit}.service`, pid: p.pid });
    return null;
  }
  const main = p.unit && rt.sys.procs.find((x) => x.unit === p.unit)?.pid === p.pid;
  if (main) serviceKilled(rt, p.unit!, sig === 'KILL' ? 'KILL' : sig);
  else rt.sys.remove(p.pid);
  return null;
}

function kill(rt: LinuxRuntime, ctx: Ctx): number {
  const args = [...ctx.args];
  if (args[0] === '-l' || args[0] === '-L') {
    if (args[1]) { const n = sigName(args[1]); return n ? (out(ctx, (/^\d+$/.test(args[1]) ? n : String(sigNum(n))) + '\n'), 0) : fail(ctx, `bash: kill: ${args[1]}: invalid signal specification`); }
    /* bash と同じく、5つずつ並べる */
    const cells = SIGNALS.map(([n, s]) => `${String(n).padStart(2)}) SIG${s}`);
    return out(ctx, Array.from({ length: Math.ceil(cells.length / 5) }, (_, i) => cells.slice(i * 5, i * 5 + 5).join('\t')).join('\n') + '\n'), 0;
  }
  let sig = 'TERM';
  if (args[0] === '-s' || args[0] === '-n') { args.shift(); sig = sigName(args.shift() ?? '') ?? ''; }
  else if (args[0]?.startsWith('-')) sig = sigName(args.shift()!.slice(1)) ?? '';
  if (!sig) return fail(ctx, 'bash: kill: invalid signal specification');
  if (!args.length) return fail(ctx, 'kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]', 2);
  let code = 0;
  for (const target of args) {
    if (target.startsWith('%')) {
      const job = rt.jobs.pick(target);
      if (job) rt.jobs.signal(job, sig);
      else code = fail(ctx, `bash: kill: ${target}: no such job`);
      continue;
    }
    const pid = Number(target);
    if (pid === undefined || Number.isNaN(pid)) { code = fail(ctx, `bash: kill: ${target}: arguments must be process or job IDs`); continue; }
    const why = signal(rt, pid, sig);
    if (why?.startsWith('\x1b')) ctx.stderr.write(why + '\n');
    else if (why) code = fail(ctx, `bash: kill: (${pid}) - ${why}`);
  }
  return code;
}

/* sleep は壁時計で待つ。長い時間を setTimeout の上限以下に分け、途中でもシグナルで止める */
async function sleep(ctx: Ctx): Promise<number> {
  const args = ctx.args[0] === '--' ? ctx.args.slice(1) : ctx.args;
  if (!args.length) return fail(ctx, 'sleep: missing operand');
  const units: Record<string, number> = { '': 1000, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  let ms = 0;
  for (const arg of args) {
    const match = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/.exec(arg);
    if (!match) return fail(ctx, `sleep: invalid time interval '${arg}'`);
    ms += Number(match[1]) * units[match[2]];
    if (!Number.isFinite(ms)) return fail(ctx, `sleep: invalid time interval '${arg}'`);
  }

  const signal = ctx.signal;
  while (ms > 0 && !signal.aborted) {
    const interval = Math.min(ms, 0x7fffffff);
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, interval);
      signal.addEventListener('abort', finish, { once: true });
    });
    ms -= interval;
  }
  return signal.aborted ? 130 : 0;
}

/* pgrep / pkill / killall で使う: 名前（-f ならコマンドライン全体）で探す */
function match(rt: LinuxRuntime, p: ReturnType<typeof parse>, pattern: string, exact: boolean): Row[] {
  const re = new RegExp(exact ? `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$` : pattern);
  const user = p.values.get('u');
  return table(rt).filter((r) => r.pid !== 1 && !r.command.startsWith('[') && re.test(p.flags.has('f') ? r.command : cmdName(r)) && (!user || r.user === user)
    && !['pgrep', 'pkill', 'killall'].includes(cmdName(r)));
}

function pgrep(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['u']);
  if (!p.operands[0] && !p.values.has('u')) return fail(ctx, 'pgrep: no matching criteria specified\nTry `pgrep --help\' for more information.', 2);
  const hits = match(rt, p, p.operands[0] ?? '', false);
  out(ctx, hits.map((r) => (p.flags.has('a') ? `${r.pid} ${r.command}` : p.flags.has('l') ? `${r.pid} ${cmdName(r)}` : String(r.pid))).join('\n') + (hits.length ? '\n' : ''));
  return hits.length ? 0 : 1;
}

function pkill(rt: LinuxRuntime, ctx: Ctx, exact: boolean): number {
  const args = [...ctx.args];
  let sig = 'TERM';
  if (args[0]?.startsWith('-') && sigName(args[0].slice(1))) sig = sigName(args.shift()!.slice(1))!;
  if (args[0] === '-s') { args.shift(); sig = sigName(args.shift() ?? '') ?? 'TERM'; }
  const p = parse(args, ['u']);
  const name = exact ? 'killall' : 'pkill';
  if (!p.operands[0] && !(p.values.has('u') && !exact)) return fail(ctx, `${name}: no process name specified`, 2);
  const hits = match(rt, p, p.operands[0] ?? '', exact && !!p.operands[0]);
  if (!hits.length) return exact ? fail(ctx, `${p.operands[0]}: no process found`) : 1;
  let code = 0;
  for (const r of hits) {
    const why = signal(rt, r.pid, sig);
    if (why && !why.startsWith('\x1b')) code = fail(ctx, `${name}: killing pid ${r.pid} failed: ${why}`);
  }
  return code;
}

async function nice(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const args = [...ctx.args];
  /* nice -n 5 cmd / nice -n5 cmd / nice -5 cmd（5）/ nice --5 cmd（-5）。指定が無ければ 10 */
  let n = 10;
  if (args[0] === '-n') { args.shift(); n = Number(args.shift()); }
  else if (/^-n-?\d+$/.test(args[0] ?? '')) n = Number(args.shift()!.slice(2));
  else if (/^--?\d+$/.test(args[0] ?? '')) n = Number(args.shift()!.slice(1));
  if (!args.length) return out(ctx, '0\n'), 0;
  if (n < 0 && rt.identity()?.uid !== 0) {
    ctx.stderr.write('nice: cannot set niceness: Permission denied\n');
    n = 0;
  }
  /* nice はコマンドに置き換わるので、ps には中のコマンドが NI 付きで出る（PID は nice のものをそのまま使う） */
  n = Math.max(-20, Math.min(19, n));
  return wrapping(rt, 'nice', ctx.args, args, n, () => rt.invoke(ctx, args));
}

/* nice / nohup が、自分のプロセス（registry の PID）を中のコマンドとして見せる。
   sudo nice … のように registry に載らない呼ばれ方なら、別の PID で表に足す */
async function wrapping(rt: LinuxRuntime, name: string, own: string[], inner: string[], nice: number, run: () => Promise<number>): Promise<number> {
  const self = rt.adapter.jobs().filter((j) => j.argv[0] === name && j.argv.slice(1).join(' ') === own.join(' ')).at(-1);
  const pid = self?.pid ?? rt.sys.spawn({ ppid: rt.sys.shellPid, user: rt.effectiveUser, command: inner.join(' '), nice, tty: 'pts/0', cpu: 0 }).pid;
  if (self) rt.sys.wrapped.set(pid, { command: inner.join(' '), nice });
  try {
    return await run();
  } finally {
    if (self) rt.sys.wrapped.delete(pid);
    else rt.sys.remove(pid);
  }
}

function renice(rt: LinuxRuntime, ctx: Ctx): number {
  const args = ctx.args.filter((a) => a !== '-n' && a !== '-p');
  const n = Number(args.shift());
  if (Number.isNaN(n) || !args.length) return fail(ctx, 'renice: not enough arguments\nTry \'renice --help\' for more information.');
  const me = rt.identity()!;
  let code = 0;
  for (const a of args) {
    const pid = Number(a);
    /* nice で動かしている自分のコマンドなら、そちらの NI を変える */
    const p = rt.sys.procs.find((x) => x.pid === pid)
      ?? (rt.sys.wrapped.has(pid) ? Object.assign(rt.sys.wrapped.get(pid)!, { user: rt.user }) : rt.adapter.jobs().some((j) => j.pid === pid) ? wrap(rt, pid) : undefined);
    if (!p) { code = fail(ctx, `renice: failed to set priority for ${a} (process ID): No such process`); continue; }
    if (me.uid !== 0 && (p.user !== me.name || n < p.nice)) { code = fail(ctx, `renice: failed to set priority for ${pid} (process ID): Permission denied`); continue; }
    out(ctx, `${pid} (process ID) old priority ${p.nice}, new priority ${n}\n`);
    p.nice = n;
  }
  return code;
}

/* renice で、NI をまだ持っていない自分のコマンド（sleep 100 & など）の NI を変えられるように */
function wrap(rt: LinuxRuntime, pid: number) {
  const j = rt.adapter.jobs().find((x) => x.pid === pid)!;
  const w = { command: j.argv.join(' '), nice: 0, user: rt.user };
  rt.sys.wrapped.set(pid, w);
  return w;
}

async function nohup(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  if (!ctx.args.length) return fail(ctx, "nohup: missing operand\nTry 'nohup --help' for more information.", 125);
  const file = rt.resolvePath('nohup.out', ctx.cwd);
  try { ctx.vfs.appendFile(file, ''); } catch { /* 書けなければそのまま */ }
  ctx.stderr.write("nohup: ignoring input and appending output to 'nohup.out'\n");
  const sub: Ctx = Object.create(ctx);
  sub.stdout = { write: (s: string) => { try { ctx.vfs.appendFile(file, s); } catch { /* 書けなければ捨てる */ } } };
  return wrapping(rt, 'nohup', ctx.args, ctx.args, 0, () => rt.invoke(sub, ctx.args));
}

/* ulimit（第75回）: 1つのシェルと、そこから動かすプロセスが使えるものの上限。soft は今の上限、hard は soft を上げられる天井 */
const LIMITS: Array<[string, string, string, string, string]> = [
  ['R', 'real-time non-blocking time', 'microseconds', 'unlimited', 'unlimited'], ['c', 'core file size', 'blocks', '0', 'unlimited'],
  ['d', 'data seg size', 'kbytes', 'unlimited', 'unlimited'], ['e', 'scheduling priority', '', '0', '0'],
  ['f', 'file size', 'blocks', 'unlimited', 'unlimited'], ['i', 'pending signals', '', '15237', '15237'],
  ['l', 'max locked memory', 'kbytes', '497168', '497168'], ['m', 'max memory size', 'kbytes', 'unlimited', 'unlimited'],
  ['n', 'open files', '', '1024', '1048576'], ['p', 'pipe size', '512 bytes', '8', '8'],
  ['q', 'POSIX message queues', 'bytes', '819200', '819200'], ['r', 'real-time priority', '', '0', '0'],
  ['s', 'stack size', 'kbytes', '8192', 'unlimited'], ['t', 'cpu time', 'seconds', 'unlimited', 'unlimited'],
  ['u', 'max user processes', '', '15237', '15237'], ['v', 'virtual memory', 'kbytes', 'unlimited', 'unlimited'],
  ['x', 'file locks', '', 'unlimited', 'unlimited'],
];
const LIMITS_CONF = `# /etc/security/limits.conf
#
#Each line describes a limit for a user in the form:
#
#<domain>        <type>  <item>  <value>
#
#Where:
#<domain> can be:
#        - a user name
#        - a group name, with @group syntax
#        - the wildcard *, for default entry
#
#<type> can have the two values:
#        - "soft" for enforcing the soft limits
#        - "hard" for enforcing hard limits
#
#<item> can be one of the following:
#        - core - limits the core file size (KB)
#        - fsize - maximum filesize (KB)
#        - nofile - max number of open file descriptors
#        - cpu - max CPU time (MIN)
#        - nproc - max number of processes
#        - maxlogins - max number of logins for this user
#
#<domain>      <type>  <item>         <value>
#

#*               soft    core            0
#root            hard    core            100000
#*               hard    rss             10000
#@student        hard    nproc           20
#@faculty        soft    nproc           20
#@faculty        hard    nproc           50
#ftp             hard    nproc           0
#@student        -       maxlogins       4

# End of file
`;

function ulimit(rt: LinuxRuntime, args: string[], io: { stdout: { write(s: string): void }; stderr: { write(s: string): void } }): number {
  const root = rt.identity()?.uid === 0;
  let hard = false, soft = false, all = false, value: string | undefined;
  const flags: string[] = [];
  for (const a of args) {
    if (/^-[A-Za-z]+$/.test(a)) for (const c of a.slice(1)) { if (c === 'H') hard = true; else if (c === 'S') soft = true; else if (c === 'a') all = true; else flags.push(c); }
    else value = a;
  }
  const cur = (f: string) => { const d = LIMITS.find((l) => l[0] === f)!; const o = rt.limits[f]; return [o?.[0] || d[3], o?.[1] || d[4]]; };
  const show = (f: string) => cur(f)[hard && !soft ? 1 : 0];
  if (all) {
    io.stdout.write(LIMITS.map(([f, desc, unit]) => `${desc.padEnd(20)} ${`(${unit ? `${unit}, ` : ''}-${f}) `.padStart(20)}${show(f)}\n`).join(''));
    return 0;
  }
  const f = flags[0] ?? 'f';
  const def = LIMITS.find((l) => l[0] === f);
  if (!def) { io.stderr.write(`bash: ulimit: -${f}: invalid option\nulimit: usage: ulimit [-SHabcdefiklmnpqrstuvxPRT] [limit]\n`); return 2; }
  if (value === undefined) { io.stdout.write(`${show(f)}\n`); return 0; }
  if (value !== 'unlimited' && !/^\d+$/.test(value)) { io.stderr.write(`bash: ulimit: ${value}: invalid number\n`); return 1; }
  const n = (v: string) => (v === 'unlimited' ? Infinity : Number(v));
  const [s0, h0] = cur(f);
  /* -H も -S も付けなければ、両方を変える。hard を上げられるのは root だけ（一般ユーザーは下げたら戻せない） */
  const setHard = hard || !soft, setSoft = soft || !hard;
  if ((setHard && n(value) > n(h0) && !root) || (setSoft && !setHard && n(value) > n(h0))) { io.stderr.write(`bash: ulimit: ${def[1]}: cannot modify limit: ${setHard ? 'Operation not permitted' : 'Invalid argument'}\n`); return 1; }
  rt.limits[f] = [setSoft ? value : n(s0) > n(value) ? value : s0, setHard ? value : h0];
  return 0;
}

export function registerProcs(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.defineBuiltin('ulimit', (args, { io }) => ulimit(rt, args, io));
  if (!a.meta('/etc/security/limits.conf')) { a.mkdirp('/etc/security/limits.d'); a.put('/etc/security/limits.conf', LIMITS_CONF); }
  a.define('ps', async (ctx) => ps(rt, ctx));
  a.define('top', (ctx) => top(rt, ctx));
  a.define('kill', async (ctx) => kill(rt, ctx));
  a.define('sleep', sleep);
  a.define('pstree', async (ctx) => pstree(rt, ctx));

  /* ジョブ制御の組み込み。表示は bash と同じ（[1]+  Running                 sleep 100 &） */
  a.defineBuiltin('jobs', (args, { io }) => {
    const list = rt.jobs.list();
    io.stdout.write(list.map((j) => (args.includes('-p') ? String(j.pid) : rt.jobs.line(j, args.includes('-l'))) + '\n').join(''));
    rt.jobs.notices();   // 終わったジョブは、一度見せたら消える
    return 0;
  });
  a.defineBuiltin('fg', async (args, { io }) => {
    const job = rt.jobs.pick(args[0]);
    if (!job) { io.stderr.write(`bash: fg: ${args[0] ?? 'current'}: no such job\n`); return 1; }
    io.stdout.write(`${job.command}\n`);
    rt.jobs.resume(job);
    const r = await rt.jobs.wait(job);
    if (r === 'stopped') { io.stdout.write(`\n${rt.jobs.line(job)}\n`); return 148; }
    rt.jobs.forget(job);
    return r;
  });
  a.defineBuiltin('bg', (args, { io }) => {
    const job = rt.jobs.pick(args[0]);
    if (!job) { io.stderr.write(`bash: bg: ${args[0] ?? 'current'}: no such job\n`); return 1; }
    if (job.state !== 'Stopped') { io.stderr.write(`bash: bg: job ${job.id} already in background\n`); return 0; }
    rt.jobs.resume(job);
    io.stdout.write(`${rt.jobs.short(job)}\n`);
    return 0;
  });
  a.define('pgrep', async (ctx) => pgrep(rt, ctx));
  a.define('pkill', async (ctx) => pkill(rt, ctx, false));
  a.define('killall', async (ctx) => pkill(rt, ctx, true));
  a.define('nice', (ctx) => nice(rt, ctx));
  a.define('renice', async (ctx) => renice(rt, ctx));
  a.define('nohup', (ctx) => nohup(rt, ctx));
  a.define('uptime', async (ctx) => {
    const now = clock(clockNow(), rt.sys.timezone);
    if (parse(ctx.args).flags.has('p')) {
      const min = Math.floor((clockNow() - rt.sys.bootTime) / 60e3);
      return out(ctx, `up ${Math.floor(min / 1440)} days, ${Math.floor((min % 1440) / 60)} hours, ${min % 60} minutes\n`), 0;
    }
    return out(ctx, ` ${String(now.h).padStart(2, '0')}:${String(now.mi).padStart(2, '0')}:${String(now.s).padStart(2, '0')} up ${upFor(rt.sys.bootTime)},  1 user,  load average: ${loads(rt).join(', ')}\n`), 0;
  });
  a.define('free', async (ctx) => {
    const f = parse(ctx.args).flags;
    const m = memory(rt);
    const unit = (kb: number) => (f.has('h') ? (kb >= 1048576 ? `${(kb / 1048576).toFixed(1)}Gi` : `${Math.round(kb / 1024)}Mi`) : f.has('m') ? String(Math.round(kb / 1024)) : f.has('g') ? String(Math.round(kb / 1048576)) : String(kb));
    const row = (vals: number[]) => vals.map((v) => unit(v).padStart(11)).join(' ');
    return out(ctx, `               total        used        free      shared  buff/cache   available\nMem:    ${row([m.total, m.used, m.free, 1200, m.cache, m.avail])}\nSwap:   ${row([m.swap, 0, m.swap])}\n`), 0;
  });
}
