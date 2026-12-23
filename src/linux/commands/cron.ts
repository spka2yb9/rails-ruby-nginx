/* cron: crontab -l / -e / -r / crontab ファイル
   ------------------------------------------------------------------
   ユーザーの crontab は /var/spool/cron/crontabs/<ユーザー>（RHEL 系は /var/spool/cron/<ユーザー>）に置く。
   判定はこのファイルを読めば済む。
   ponytail: 時間は進まないので、書いたジョブが実際に動くことはない。 */
import { now as clockNow } from '../clock';
import { vendorCommands } from '../lifoAdapter';
import type { LinuxRuntime } from '../runtime';
import { fullScreen } from './editors';
import { formatDate, parseWhen } from '../sys';
import { fail, out, parse, type Ctx } from './util';

const TEMPLATE = `# Edit this file to introduce tasks to be run by cron.
#
# Each task to run has to be defined through a single line
# indicating with different fields when the task will be run
# and what command to run for the task
#
# m h  dom mon dow   command
`;

export const spoolDir = (rt: LinuxRuntime) => (rt.sys.distro === 'rhel' ? '/var/spool/cron' : '/var/spool/cron/crontabs');
export const crontabPath = (rt: LinuxRuntime, user: string) => `${spoolDir(rt)}/${user}`;

const FIELDS: Array<[string, number, number]> = [['minute', 0, 59], ['hour', 0, 23], ['day-of-month', 1, 31], ['month', 1, 12], ['day-of-week', 0, 7]];
const NAMES = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|sun|mon|tue|wed|thu|fri|sat)$/i;

/* crontab の書式を確かめる。間違いがあれば cron と同じ書き方のエラー */
export function checkCrontab(text: string, file: string): string | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
    if (/^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)\s+\S/.test(line)) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 6) return `"${file}":${i + 1}: bad ${FIELDS[Math.min(parts.length, 5) - 1]?.[0] ?? 'command'}`;
    for (let f = 0; f < 5; f++) {
      const [name, min, max] = FIELDS[f];
      const ok = parts[f].split(',').every((item) => {
        const m = /^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(item);
        if (!m) return NAMES.test(item);
        const nums = [m[2], m[3]].filter(Boolean).map(Number);
        return nums.every((n) => n >= min && n <= max) && (m[4] === undefined || Number(m[4]) > 0);
      });
      if (!ok) return `"${file}":${i + 1}: bad ${name}`;
    }
  }
  return null;
}

function install(rt: LinuxRuntime, user: string, text: string): void {
  const path = crontabPath(rt, user);
  rt.adapter.mkdirp(spoolDir(rt));
  rt.adapter.put(path, text);
  rt.adapter.setMeta(path, { owner: user, group: rt.sys.distro === 'rhel' ? user : 'crontab', mode: 0o600 });
  rt.log('crontab', `(${user}) REPLACE (${user})`, { pid: 4321 });
}

/* /etc/cron.allow（at.allow）があれば、そこに書いた人だけ。無ければ /etc/cron.deny（at.deny）に書いた人は使えない。root はいつでも使える */
function permitted(rt: LinuxRuntime, kind: 'cron' | 'at', name: string): boolean {
  const list = (f: string) => { const t = rt.adapter.peek(`/etc/${kind}.${f}`); return t === null ? null : t.split('\n').map((l) => l.trim()).filter(Boolean); };
  const allow = list('allow');
  if (allow) return allow.includes(name);
  return !(list('deny') ?? []).includes(name);
}

async function crontab(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['u']);
  const me = rt.identity()!;
  const user = p.values.get('u') ?? me.name;
  if (user !== me.name && me.uid !== 0) return fail(ctx, 'must be privileged to use -u');
  if (me.uid !== 0 && !permitted(rt, 'cron', me.name)) return fail(ctx, `You (${me.name}) are not allowed to use this program (crontab)\nSee crontab(1) for more information`);
  if (!rt.userInfo(user)) return fail(ctx, `crontab: user '${user}' unknown`);
  const path = crontabPath(rt, user);
  const current = rt.adapter.peek(path);

  if (p.flags.has('l')) return current === null ? fail(ctx, `no crontab for ${user}`) : (out(ctx, current), 0);
  if (p.flags.has('r')) {
    if (current === null) return fail(ctx, `no crontab for ${user}`);
    rt.adapter.removeFile(path);
    return 0;
  }
  if (p.flags.has('e')) {
    const tmp = `/tmp/crontab.${Math.random().toString(36).slice(2, 8)}/crontab`;
    rt.adapter.mkdirp(tmp.slice(0, tmp.lastIndexOf('/')));
    const before = current ?? TEMPLATE;
    rt.adapter.put(tmp, before);
    rt.adapter.setMeta(tmp, { owner: me.name, group: me.group, mode: 0o600 });
    rt.adapter.setMeta(tmp.slice(0, tmp.lastIndexOf('/')), { owner: me.name, group: me.group, mode: 0o700 });
    if (current === null) out(ctx, `no crontab for ${user} - using an empty one\n`);
    const sub: Ctx = Object.create(ctx);
    sub.args = [tmp];
    const code = await fullScreen(rt, vendorCommands.vi, sub);
    const after = rt.adapter.peek(tmp) ?? before;
    rt.adapter.privileged(() => { try { ctx.vfs.rmdirRecursive(tmp.slice(0, tmp.lastIndexOf('/'))); } catch { /* 消せなくても困らない */ } });
    if (code !== 0) return code;
    if (after === before) return fail(ctx, 'No modification made', 0);
    const err = checkCrontab(after, tmp);
    if (err) return fail(ctx, `${err}\nerrors in crontab file, can't install.`);
    out(ctx, 'crontab: installing new crontab\n');
    install(rt, user, after);
    return 0;
  }
  const file = p.operands[0];
  if (!file) return fail(ctx, 'usage:\tcrontab [-u user] file\n\tcrontab [-u user] { -e | -l | -r }', 1);
  let text: string;
  try { text = file === '-' ? (await ctx.stdin?.readAll()) ?? '' : ctx.vfs.readFileString(rt.resolvePath(file, ctx.cwd)); } catch { return fail(ctx, `${file}: No such file or directory`); }
  const err = checkCrontab(text, file);
  if (err) return fail(ctx, `${err}\nerrors in crontab file, can't install.`);
  install(rt, user, text);
  return 0;
}

export function bootCron(rt: LinuxRuntime): void {
  const rhel = rt.sys.distro === 'rhel';
  rt.adapter.put('/etc/crontab', `# /etc/crontab: system-wide crontab\nSHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n\n# Example of job definition:\n# .---------------- minute (0 - 59)\n# |  .------------- hour (0 - 23)\n# |  |  .---------- day of month (1 - 31)\n# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...\n# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat\n# |  |  |  |  |\n# *  *  *  *  * user-name command to be executed\n17 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly\n25 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }\n`);
  for (const d of ['/etc/cron.d', '/etc/cron.hourly', '/etc/cron.daily', '/etc/cron.weekly', '/etc/cron.monthly']) rt.adapter.mkdirp(d);
  rt.adapter.put('/etc/cron.daily/logrotate', '#!/bin/sh\n# ログを1日1回ローテートする\n/usr/sbin/logrotate /etc/logrotate.conf\n');
  rt.adapter.setMeta('/etc/cron.daily/logrotate', { mode: 0o755 });
  rt.adapter.mkdirp(spoolDir(rt));
  rt.adapter.setMeta(spoolDir(rt), rhel ? { mode: 0o700 } : { group: 'crontab', mode: 0o1730 });
}

/* ---- at / atq / atrm（at パッケージを入れると使える） ----
   ponytail: 予約するだけで、時刻が来ても動かない */
function atTime(rt: LinuxRuntime, words: string[]): number | null {
  const s = words.join(' ').toLowerCase().trim();
  const now = clockNow();
  if (s === 'now') return now;
  const rel = /^now\s*\+\s*(\d+)\s*(minute|hour|day|week)s?$/.exec(s);
  if (rel) return now + Number(rel[1]) * { minute: 60e3, hour: 3600e3, day: 86400e3, week: 604800e3 }[rel[2]]!;
  const clockish = /^(\d{1,2}):(\d{2})(?:\s+(tomorrow))?$/.exec(s) ?? /^(noon|midnight)(?:\s+(tomorrow))?$/.exec(s);
  if (!clockish) return null;
  const [h, m] = clockish[1] === 'noon' ? [12, 0] : clockish[1] === 'midnight' ? [0, 0] : [Number(clockish[1]), Number(clockish[2])];
  const today = parseWhen('today', rt.sys.timezone, now)!;
  let t = today + (h * 60 + m) * 60e3;
  if (clockish.at(-1) === 'tomorrow' || t <= now) t += 86400e3;
  return t;
}

export function atCommands(rt: LinuxRuntime): Record<string, (ctx: Ctx) => Promise<number>> {
  const when = (t: number) => formatDate(t, rt.sys.timezone, '%a %b %e %H:%M:%S %Y');
  const mine = () => rt.sys.atJobs.filter((j) => rt.identity()?.uid === 0 || j.user === rt.effectiveUser);
  const atq = async (ctx: Ctx) => (out(ctx, mine().map((j) => `${j.id}\t${when(j.t)} a ${j.user}\n`).join('')), 0);
  const atrm = async (ctx: Ctx, ids: string[]) => {
    let code = 0;
    for (const id of ids) {
      const j = mine().find((x) => x.id === Number(id));
      if (!j) { code = fail(ctx, `Cannot find jobid ${id}`); continue; }
      rt.sys.atJobs = rt.sys.atJobs.filter((x) => x !== j);
    }
    return code;
  };
  const denied = (ctx: Ctx) => rt.identity()?.uid !== 0 && !permitted(rt, 'at', rt.effectiveUser) ? (fail(ctx, 'You do not have permission to use at.'), true) : false;
  return {
    at: async (ctx) => {
      if (denied(ctx)) return 1;
      const p = parse(ctx.args, ['c', 'd', 'f']);
      if (p.flags.has('l')) return atq(ctx);
      if (p.values.has('d')) return atrm(ctx, [p.values.get('d')!, ...p.operands]);
      if (p.values.has('c')) {
        const j = mine().find((x) => x.id === Number(p.values.get('c')));
        return j ? (out(ctx, `#!/bin/sh\n# atrun uid=${rt.userInfo(j.user)?.uid ?? 0} gid=${rt.userInfo(j.user)?.gid ?? 0}\ncd ${rt.userInfo(j.user)?.home ?? '/'} || exit 1\n${j.commands}`), 0) : fail(ctx, `Cannot find jobid ${p.values.get('c')}`);
      }
      const t = atTime(rt, p.operands);
      if (t === null) return fail(ctx, 'syntax error. Last token seen: ' + (p.operands.at(-1) ?? '') + '\nGarbled time');
      const commands = (await ctx.stdin?.readAll()) ?? '';
      if (!commands.trim()) return fail(ctx, '\x1b[2m[学習環境] 「at> 」への入力はできません。echo "コマンド" | at 時刻 の形で渡してください\x1b[0m');
      const id = Math.max(0, ...rt.sys.atJobs.map((j) => j.id)) + 1;
      rt.sys.atJobs.push({ id, t, user: rt.effectiveUser, commands: commands.endsWith('\n') ? commands : commands + '\n' });
      ctx.stderr.write(`warning: commands will be executed using /bin/sh\njob ${id} at ${when(t)}\n`);
      return 0;
    },
    atq: async (ctx) => (denied(ctx) ? 1 : atq(ctx)),
    atrm: async (ctx) => (denied(ctx) ? 1 : atrm(ctx, parse(ctx.args).operands)),
  };
}

export function registerCron(rt: LinuxRuntime): void {
  rt.adapter.define('crontab', (ctx) => crontab(rt, ctx));
}
