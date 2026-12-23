/* ログ（第43回）: logger / logrotate / last / w と、起動時の /etc/rsyslog.* ・ /etc/logrotate.* ・ローテート済みのログ
   ------------------------------------------------------------------
   ログそのもの（ジャーナルと /var/log/syslog など）は runtime.log() が書く。journalctl は systemd.ts。
   ponytail: logrotate は「いつ回すか」を覚えていない。-f で回したときだけ回す（-f なしは「まだ回さなくてよい」） */
import { now as clockNow } from '../clock';
import type { LinuxRuntime } from '../runtime';
import { formatDate, logTime, upFor } from '../sys';
import { compress } from './archive';
import { loads } from './procs';
import { fail, out, parse, type Ctx } from './util';

const PRIO: Record<string, number> = { emerg: 0, panic: 0, alert: 1, crit: 2, err: 3, error: 3, warning: 4, warn: 4, notice: 5, info: 6, debug: 7 };

/* logger: 自分でログに1行書く。-t は名札、-p は「facility.level」（user.notice が既定） */
function logger(rt: LinuxRuntime, ctx: Ctx): number {
  const p = parse(ctx.args, ['t', 'p', 'tag', 'priority']);
  const msg = p.operands.join(' ');
  if (!msg) return fail(ctx, '\x1b[2m[学習環境] logger はメッセージを引数で渡してください（logger "こんにちは"）\x1b[0m');
  const pri = (p.values.get('p') ?? p.values.get('priority') ?? 'user.notice').toLowerCase();
  const [facility, level] = pri.includes('.') ? pri.split('.') : ['user', pri];
  if (PRIO[level] === undefined) return fail(ctx, `logger: unknown priority name: ${level}`);
  rt.log(p.values.get('t') ?? p.values.get('tag') ?? rt.user, msg, { prio: PRIO[level], auth: facility === 'auth' || facility === 'authpriv' });
  return 0;
}

/* ---- logrotate ---- */
interface Rule { paths: string[]; rotate: number; compress: boolean; delay: boolean; missingok: boolean; notifempty: boolean; create?: string[] }

function parseConf(rt: LinuxRuntime, file: string, base: Partial<Rule>, rules: Rule[], read: string[]): void {
  const text = rt.adapter.peek(file);
  if (text === null) return;
  read.push(file);
  const globals: Partial<Rule> = { ...base };
  let paths: string[] = [];
  let cur: Partial<Rule> | null = null;
  let script = false;
  const apply = (d: Partial<Rule>, words: string[]) => {
    const [k, v] = words;
    if (k === 'rotate') d.rotate = Number(v);
    else if (k === 'compress') d.compress = true;
    else if (k === 'nocompress') d.compress = false;
    else if (k === 'delaycompress') d.delay = true;
    else if (k === 'missingok') d.missingok = true;
    else if (k === 'notifempty') d.notifempty = true;
    else if (k === 'create') d.create = words.slice(1);
  };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    if (script) { if (line === 'endscript') script = false; continue; }
    if (/^(postrotate|prerotate|firstaction|lastaction)$/.test(line)) { script = true; continue; }
    if (cur) {
      if (line === '}') { rules.push({ rotate: 4, compress: false, delay: false, missingok: false, notifempty: false, ...globals, ...cur, paths } as Rule); cur = null; paths = []; }
      else apply(cur, line.split(/\s+/));
      continue;
    }
    if (line.endsWith('{')) { paths.push(...line.slice(0, -1).trim().split(/\s+/).filter(Boolean)); cur = {}; continue; }
    if (line.startsWith('/')) { paths.push(...line.split(/\s+/)); continue; }
    const words = line.split(/\s+/);
    if (words[0] === 'include') {
      const target = words[1];
      const m = rt.adapter.meta(target);
      if (m?.type === 'directory') for (const e of rt.adapter.entries(target).sort((a, b) => a.name.localeCompare(b.name))) parseConf(rt, `${target}/${e.name}`, globals, rules, read);
      else parseConf(rt, target, globals, rules, read);
      continue;
    }
    apply(globals, words);
  }
}

async function logrotate(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args);
  const force = p.flags.has('f') || p.flags.has('force');
  const dry = p.flags.has('d') || p.flags.has('debug');
  const verbose = p.flags.has('v') || p.flags.has('verbose') || dry;
  if (!p.operands.length) return fail(ctx, 'logrotate 3.21.0 - Copyright (C) 1995-2001 Red Hat, Inc.\n\nUsage: logrotate [OPTION...] <configfile>', 1);
  if (!dry && rt.identity()?.uid !== 0) return fail(ctx, 'error: error creating state file /var/lib/logrotate/status: Permission denied');
  const rules: Rule[] = [], read: string[] = [];
  for (const f of p.operands) {
    if (!rt.adapter.meta(rt.resolvePath(f, ctx.cwd))) return fail(ctx, `error: cannot stat ${f}: No such file or directory`);
    parseConf(rt, rt.resolvePath(f, ctx.cwd), {}, rules, read);
  }
  const say = (s: string) => { if (verbose) out(ctx, s + '\n'); };
  read.forEach((f) => say(`reading config file ${f}`));
  const a = rt.adapter;
  for (const r of rules) {
    say(`\nrotating pattern: ${r.paths.join(' ')}  ${force ? 'forced from command line ' : ''}(${r.rotate} rotations)`);
    for (const path of r.paths) {
      const m = a.meta(path);
      say(`considering log ${path}`);
      if (!m) { if (!r.missingok) ctx.stderr.write(`error: stat of ${path} failed: No such file or directory\n`); else say('  log does not exist -- skipping'); continue; }
      if (r.notifempty && m.size === 0) { say('  log does not need rotating (log is empty)'); continue; }
      if (!force) { say(`  log does not need rotating (log has been rotated at ${formatDate(rt.sys.bootTime, rt.sys.timezone, '%Y-%m-%d %H:%M')}, which is less than a week ago)`); continue; }
      say(`  log needs rotating\nrotating log ${path}, log->rotateCount is ${r.rotate}`);
      if (dry) continue;
      /* 古いものから1つずつ番号をずらす。いちばん古いものは消える */
      const name = (i: number, gz: boolean) => `${path}.${i}${gz ? '.gz' : ''}`;
      const zipped = (i: number) => r.compress && !(r.delay && i === 1);
      for (const gz of [false, true]) if (a.meta(name(r.rotate, gz))) a.removeFile(name(r.rotate, gz));
      for (let i = r.rotate - 1; i >= 1; i--) {
        for (const gz of [false, true]) {
          if (!a.meta(name(i, gz))) continue;
          say(`renaming ${name(i, gz)} to ${name(i + 1, gz || zipped(i + 1))}`);
          /* delaycompress で .1 のまま置いていたものは、.2 になるときに圧縮する */
          if (!gz && zipped(i + 1)) {
            await putBytes(rt, name(i + 1, true), await compress('gzip', new TextEncoder().encode(a.peek(name(i, false)) ?? '')), a.meta(name(i, false))!);
            a.removeFile(name(i, false));
          } else a.rename(name(i, gz), name(i + 1, gz));
        }
      }
      say(`renaming ${path} to ${name(1, zipped(1))}`);
      if (zipped(1)) await putBytes(rt, name(1, true), await compress('gzip', new TextEncoder().encode(a.peek(path) ?? '')), m);
      else a.rename(path, name(1, false));
      /* 空のログを作り直す（create 0640 syslog adm のように書いてあれば、その持ち主とモード） */
      const [mode, owner, group] = r.create ?? [];
      a.put(path, '');
      a.setMeta(path, { mode: mode ? parseInt(mode, 8) : m.mode, owner: owner ?? m.owner, group: group ?? m.group });
      say(`creating new ${path} mode = 0${(mode ? parseInt(mode, 8) : m.mode).toString(8)} uid = ${rt.userInfo(owner ?? m.owner)?.uid ?? 0} gid = ${rt.groups().find((g) => g.name === (group ?? m.group))?.gid ?? 0}`);
    }
  }
  return 0;
}

async function putBytes(rt: LinuxRuntime, to: string, bytes: Uint8Array, like: { mode: number; owner: string; group: string }): Promise<void> {
  rt.adapter.putBytes(to, bytes);
  rt.adapter.setMeta(to, { mode: like.mode, owner: like.owner, group: like.group });
}

/* ---- last / w（ログインの記録と、今ログインしている人） ---- */
function last(rt: LinuxRuntime, ctx: Ctx): number {
  const t = (ms: number) => formatDate(ms, rt.sys.timezone, '%a %b %e %H:%M');
  const hm = (ms: number) => formatDate(ms, rt.sys.timezone, '%H:%M');
  const span = (a: number, b: number) => {
    const m = Math.floor((b - a) / 60e3), d = Math.floor(m / 1440);
    return `(${d ? `${d}+` : ''}${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')})`;
  };
  const k = rt.sys.distro === 'rhel' ? '5.14.0-427.13.1.el9_4.x86_64' : '6.8.0-45-generic';
  /* ログインと起動を、新しい順に */
  const rows = [
    ...rt.sys.logins.map((l) => ({ t: l.start, text: `${(l.user ?? rt.user).padEnd(8)} ${(l.tty ?? 'pts/0').padEnd(12)} ${(l.from ?? rt.sys.clientIp).padEnd(16)} ${t(l.start)}   ${l.end === undefined ? 'still logged in' : `- ${rt.sys.boots.some((b) => b.end === l.end) ? 'down ' : hm(l.end)}  ${span(l.start, l.end)}`}` })),
    ...rt.sys.boots.map((b) => ({ t: b.start - 1, text: `reboot   system boot  ${k.padEnd(16)} ${t(b.start)}   ${b.end === undefined ? 'still running' : `- ${hm(b.end)}  ${span(b.start, b.end)}`}` })),
  ].sort((a, b) => b.t - a.t);
  return out(ctx, rows.map((r) => r.text).join('\n') + `\n\nwtmp begins ${formatDate(rt.sys.boots[0]?.start ?? rt.sys.bootTime, rt.sys.timezone, '%a %b %e %H:%M:%S %Y')}\n`), 0;
}

/* lastb: 入れなかったログイン（/var/log/btmp）。読めるのは root だけ */
function lastb(rt: LinuxRuntime, ctx: Ctx): number {
  if (rt.identity()?.uid !== 0) return fail(ctx, 'lastb: cannot open /var/log/btmp: Permission denied', 1);
  const n = Number(parse(ctx.args, ['n']).values.get('n') ?? /^-(\d+)$/.exec(ctx.args[0] ?? '')?.[1] ?? Infinity);
  const t = (ms: number) => formatDate(ms, rt.sys.timezone, '%a %b %e %H:%M');
  const rows = [...rt.sys.badLogins].sort((a, b) => b.t - a.t).slice(0, n);
  const first = Math.min(...rt.sys.badLogins.map((b) => b.t));
  return out(ctx, rows.map((b) => `${b.user.slice(0, 8).padEnd(8)} ssh:notty    ${b.from.padEnd(16)} ${t(b.t)} - ${formatDate(b.t, rt.sys.timezone, '%H:%M')}  (00:00)\n`).join('')
    + `\nbtmp begins ${formatDate(rt.sys.badLogins.length ? first : clockNow(), rt.sys.timezone, '%a %b %e %H:%M:%S %Y')}\n`), 0;
}

/* ゆうべの、外からのパスワード当て（第75回）。auth.log と journal にも書く */
export function bootAttacks(rt: LinuxRuntime): void {
  const night = clockNow() - 20 * 3600e3;   // 20時間前から
  const tries: Array<[string, string]> = [
    ...['root', 'admin', 'test', 'ubuntu', 'oracle', 'root', 'admin', 'postgres', 'root', 'git'].map((u): [string, string] => [u, '203.0.113.45']),
    ...Array.from({ length: 12 }, (): [string, string] => ['carol', '198.51.100.7']),
  ];
  const real = new Set(rt.users().map((u) => u.name));
  let text = '';
  tries.forEach(([user, from], i) => {
    const t = night + i * 97e3 + (i % 3) * 13e3;
    const pid = 30211 + i * 3, port = 40122 + i * 17;
    rt.sys.badLogins.push({ user, from, t });
    const msgs = real.has(user) ? [`Failed password for ${user} from ${from} port ${port} ssh2`] : [`Invalid user ${user} from ${from} port ${port}`, `Failed password for invalid user ${user} from ${from} port ${port} ssh2`];
    for (const m of msgs) {
      rt.sys.log('sshd', m, { pid, unit: 'ssh.service', prio: 5, t });
      text += `${logTime(t, rt.sys.timezone)} ${rt.hostname} sshd[${pid}]: ${m}\n`;
    }
  });
  rt.sys.journal.sort((a, b) => a.t - b.t);
  rt.adapter.put('/var/log/auth.log', (rt.adapter.peek('/var/log/auth.log') ?? '') + text);
  rt.adapter.put('/var/log/btmp', '');
  rt.adapter.setMeta('/var/log/btmp', { owner: 'root', group: 'utmp', mode: 0o660 });
}

function w(rt: LinuxRuntime, ctx: Ctx): number {
  const now = clockNow();
  return out(ctx, ` ${formatDate(now, rt.sys.timezone, '%H:%M:%S')} up ${upFor(rt.sys.bootTime)},  1 user,  load average: ${loads(rt).join(', ')}\n`
    + 'USER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT\n'
    + `${rt.user.padEnd(8)} pts/0    ${rt.sys.clientIp.padEnd(16)} ${formatDate(rt.sys.loginTime, rt.sys.timezone, '%H:%M')}    0.00s  0.05s  0.00s w\n`), 0;
}

/* ---- 起動時に置くもの ---- */
const RSYSLOG_DEFAULT = `#  Default rules for rsyslog.
#
#			For more information see rsyslog.conf(5) and /etc/rsyslog.conf

#
# First some standard log files.  Log by facility.
#
auth,authpriv.*			/var/log/auth.log
*.*;auth,authpriv.none		-/var/log/syslog
#cron.*				/var/log/cron.log
#daemon.*			-/var/log/daemon.log
kern.*				-/var/log/kern.log
#lpr.*				-/var/log/lpr.log
mail.*				-/var/log/mail.log
#user.*				-/var/log/user.log

#
# Logging for the mail system.  Split it up so that
# it is easy to write scripts to parse these files.
#
#mail.info			-/var/log/mail.info
#mail.warn			-/var/log/mail.warn
mail.err			/var/log/mail.err

#
# Emergencies are sent to everybody logged in.
#
*.emerg				:omusrmsg:*
`;

const LOGROTATE_CONF = `# see "man logrotate" for details

# global options do not affect preceding include directives

# rotate log files weekly
weekly

# use the adm group by default, since this is the owning group
# of /var/log/.
su root adm

# keep 4 weeks worth of backlogs
rotate 4

# create new (empty) log files after rotating old ones
create

# use date as a suffix of the rotated file
#dateext

# uncomment this if you want your log files compressed
#compress

# packages drop log rotation information into this directory
include /etc/logrotate.d

# system-specific logs may also be configured here.
`;

const rotateBlock = (paths: string[], extra: string[]) =>
  `${paths.join('\n')}\n{\n${['rotate 4', 'weekly', 'missingok', 'notifempty', 'compress', 'delaycompress', ...extra].map((l) => `\t${l}`).join('\n')}\n}\n`;

export async function bootLogs(rt: LinuxRuntime): Promise<void> {
  const a = rt.adapter;
  const rhel = rt.sys.distro === 'rhel';
  if (rhel) {
    a.put('/etc/rsyslog.conf', '# rsyslog configuration file\n\n*.info;mail.none;authpriv.none;cron.none                /var/log/messages\nauthpriv.*                                              /var/log/secure\nmail.*                                                  -/var/log/maillog\ncron.*                                                  /var/log/cron\n*.emerg                                                 :omusrmsg:*\n');
    a.put('/etc/logrotate.d/rsyslog', ['/var/log/cron', '/var/log/maillog', '/var/log/messages', '/var/log/secure', '/var/log/spooler'].join('\n') + '\n{\n    missingok\n    sharedscripts\n    postrotate\n        /usr/bin/systemctl -s HUP kill rsyslog.service >/dev/null 2>&1 || true\n    endscript\n}\n');
  } else {
    a.put('/etc/rsyslog.conf', '# /etc/rsyslog.conf configuration file for rsyslog\n#\n# For more information install rsyslog-doc and see\n# /usr/share/doc/rsyslog-doc/html/configuration/index.html\n\n$FileOwner syslog\n$FileGroup adm\n$FileCreateMode 0640\n\n#\n# Include all config files in /etc/rsyslog.d/\n#\n$IncludeConfig /etc/rsyslog.d/*.conf\n');
    a.put('/etc/rsyslog.d/50-default.conf', RSYSLOG_DEFAULT);
    a.put('/etc/logrotate.d/rsyslog', rotateBlock(['/var/log/syslog', '/var/log/mail.log', '/var/log/kern.log', '/var/log/auth.log', '/var/log/user.log', '/var/log/cron.log'], ['sharedscripts', 'postrotate', '\t/usr/lib/rsyslog/rsyslog-rotate', 'endscript']));
    a.put('/etc/logrotate.d/apt', '/var/log/apt/term.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n\n/var/log/apt/history.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n');
    a.put('/etc/logrotate.d/dpkg', '/var/log/dpkg.log {\n\tmonthly\n\trotate 12\n\tcompress\n\tdelaycompress\n\tmissingok\n\tnotifempty\n\tcreate 644 root root\n}\n');
  }
  a.put('/etc/logrotate.conf', LOGROTATE_CONF);
  /* journald の設定。Storage=auto は、/var/log/journal があればディスクに、無ければメモリ（/run/log/journal）に残す */
  a.put('/etc/systemd/journald.conf', '#  This file is part of systemd.\n#\n# Entries in this file show the compile time defaults. Local configuration\n# should be created by either modifying this file (or a copy of it placed in\n# /etc/ if the original file is shipped in /usr/), or by creating "drop-ins" in\n# the /etc/systemd/journald.conf.d/ directory.\n\n[Journal]\n#Storage=auto\n#Compress=yes\n#Seal=yes\n#SplitMode=uid\n#SyncIntervalSec=5m\n#RateLimitIntervalSec=30s\n#RateLimitBurst=10000\n#SystemMaxUse=\n#SystemKeepFree=\n#SystemMaxFileSize=\n#MaxRetentionSec=0\n#MaxFileSec=1month\n#ForwardToSyslog=no\n#ForwardToKMsg=no\n#ForwardToConsole=no\n#ForwardToWall=yes\n#MaxLevelStore=debug\n#MaxLevelSyslog=debug\n');

  /* 先週までに回されたログ（syslog.1 と syslog.2.gz）。中身は、ふだんの cron と logrotate の記録 */
  const main = rhel ? '/var/log/messages' : '/var/log/syslog';
  const week = (days: number) => [0, 3600e3, 7200e3, 86400e3 * 0.5].map((dt) => rt.sys.bootTime - days * 86400e3 + dt);
  const lines = (days: number) => week(days).map((t, i) => `${logTime(t, rt.sys.timezone)} ${rt.hostname} ${i % 2 ? 'systemd[1]: Starting logrotate.service - Rotate log files...' : `CRON[${2100 + days * 10 + i}]: (root) CMD (   cd / && run-parts --report /etc/cron.hourly)`}\n`).join('');
  const meta = a.meta(main)!;
  a.put(`${main}.1`, lines(2));
  a.setMeta(`${main}.1`, { mode: meta.mode, owner: meta.owner, group: meta.group });
  if (!rhel) {
    await putBytes(rt, `${main}.2.gz`, await compress('gzip', new TextEncoder().encode(lines(9))), meta);
    const auth = a.meta('/var/log/auth.log')!;
    a.put('/var/log/auth.log.1', `${logTime(rt.sys.bootTime - 86400e3, rt.sys.timezone)} ${rt.hostname} sshd[1987]: Accepted publickey for ${rt.user} from ${rt.sys.clientIp} port 50211 ssh2: ED25519 SHA256:k3yF1ngerPr1nt\n`);
    a.setMeta('/var/log/auth.log.1', { mode: auth.mode, owner: auth.owner, group: auth.group });
  }
}

export function registerLogs(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('logger', async (ctx) => logger(rt, ctx));
  a.define('logrotate', (ctx) => logrotate(rt, ctx));
  a.define('last', async (ctx) => last(rt, ctx));
  a.define('lastb', async (ctx) => lastb(rt, ctx));
  a.define('w', async (ctx) => w(rt, ctx));
}
