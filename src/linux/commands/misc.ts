/* そのほかのコマンド: uname / date / timedatectl / locale / localectl / who / lsb_release / dmesg /
   man / whatis / apropos / help / sh / bash / source と、スクリプトの実行、未インストールの案内 */
import { clockFrozen, now as clockNow } from '../clock';
import { CATALOG } from '../catalog';
import { vendorCommands } from '../lifoAdapter';
import { BUILTIN_HELP, MANPAGES, type ManPage } from '../manpages';
import { allowed } from '../perm';
import type { LinuxRuntime } from '../runtime';
import { clock, formatDate, parseWhen } from '../sys';
import { fullScreen } from './editors';
import { runElf } from './libs';
import { fail, out, parse, type Ctx } from './util';

const DIM = '\x1b[2m', R = '\x1b[0m';

function uname(rt: LinuxRuntime, ctx: Ctx): number {
  const f = parse(ctx.args).flags;
  const rhel = rt.sys.distro === 'rhel';
  const kernel = rhel ? '5.14.0-427.13.1.el9_4.x86_64' : '6.8.0-45-generic';
  const version = rhel ? '#1 SMP PREEMPT_DYNAMIC Wed May 1 19:11:28 UTC 2024' : '#45-Ubuntu SMP PREEMPT_DYNAMIC Fri Aug 30 12:02:04 UTC 2024';
  if (f.has('a')) return out(ctx, `Linux ${rt.hostname} ${kernel} ${version} x86_64 x86_64 x86_64 GNU/Linux\n`), 0;
  const parts: string[] = [];
  if (f.has('s') || f.size === 0) parts.push('Linux');
  if (f.has('n')) parts.push(rt.hostname);
  if (f.has('r')) parts.push(kernel);
  if (f.has('v')) parts.push(version);
  if (f.has('m')) parts.push('x86_64');
  if (f.has('o')) parts.push('GNU/Linux');
  return out(ctx, parts.join(' ') + '\n'), 0;
}

function date(rt: LinuxRuntime, ctx: Ctx): number {
  const dAt = ctx.args.findIndex((x) => x === '-d' || x === '--date');
  const fmt = ctx.args.find((a, i) => a.startsWith('+') && i !== dAt + 1 || (dAt < 0 && a.startsWith('+')));
  const tz = ctx.args.includes('-u') || ctx.args.includes('--utc') ? 'UTC' : ctx.env.TZ ?? rt.sys.timezone;
  if (ctx.args.includes('-s') || ctx.args.some((a) => a.startsWith('--set'))) {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'date: cannot set date: Operation not permitted');
    /* 実践運用コース（止めた時計）では、この台の時計だけをずらす。講座の回では変えられない */
    if (!clockFrozen()) return fail(ctx, `${DIM}[学習環境] 時刻は変えられません${R}`);
    const si = ctx.args.findIndex((a) => a === '-s' || a.startsWith('--set'));
    const v = ctx.args[si].includes('=') ? ctx.args[si].split('=').slice(1).join('=') : ctx.args[si + 1];
    const t = v === undefined ? null : parseWhen(v, tz, clockNow() + rt.sys.skew);
    if (t === null) return fail(ctx, `date: invalid date '${v ?? ''}'`);
    rt.sys.skew = t - clockNow();
    return out(ctx, formatDate(t, tz) + '\n'), 0;
  }
  /* -d "tomorrow" / --date="3 days ago": その日時を表示する */
  const di = ctx.args.findIndex((x) => x === '-d' || x === '--date' || x.startsWith('--date='));
  const spec = di < 0 ? undefined : ctx.args[di].startsWith('--date=') ? ctx.args[di].slice(7) : ctx.args[di + 1];
  /* date の tomorrow / yesterday は「今の時刻の1日後・前」（journalctl の today は 0時なので、ここで分ける） */
  const rel: Record<string, number> = { today: 0, now: 0, tomorrow: 86400e3, yesterday: -86400e3 };
  const now = clockNow() + rt.sys.skew;
  const when = spec === undefined ? now : spec.trim().toLowerCase() in rel ? now + rel[spec.trim().toLowerCase()] : parseWhen(spec, tz, now);
  if (when === null) return fail(ctx, `date: invalid date '${spec}'`);
  /* 日本語のロケール（LANG=ja_JP.UTF-8）なら、曜日や月も日本語で出す（2026年  9月 30日 水曜日 18:54:12 JST） */
  const lang = ctx.env.LC_ALL || ctx.env.LC_TIME || ctx.env.LANG || '';
  if (/^ja_JP/i.test(lang)) {
    const c = clock(when, tz);
    const youbi = '日月火水木金土'[c.wd];
    const ja = (f: string) => f.replace(/%([aAbB])/g, (_, k: string) => (k === 'a' ? youbi : k === 'A' ? `${youbi}曜日` : `${String(c.mo + 1).padStart(2, ' ')}月`));
    return out(ctx, formatDate(when, tz, ja(fmt?.slice(1) ?? '%Y年 %b %e日 %A %H:%M:%S %Z')) + '\n'), 0;
  }
  return out(ctx, formatDate(when, tz, fmt?.slice(1)) + '\n'), 0;
}

function timezones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
  return intl.supportedValuesOf?.('timeZone') ?? ['Asia/Tokyo', 'UTC', 'America/New_York', 'Europe/London'];
}

async function timedatectl(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const [sub, arg] = parse(ctx.args).operands;
  if (sub === 'list-timezones') return out(ctx, timezones().join('\n') + '\n'), 0;
  if (sub === 'set-timezone') {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to set time zone: Access denied');
    if (!arg || !(arg === 'UTC' || timezones().includes(arg))) return fail(ctx, `Failed to set time zone: Invalid or not installed time zone '${arg ?? ''}'`);
    rt.sys.timezone = arg;
    rt.adapter.put('/etc/timezone', arg + '\n');
    rt.adapter.privileged(() => { try { rt.adapter.removeFile('/etc/localtime'); } catch { /* 無ければそのまま */ } });
    rt.adapter.symlink(`/usr/share/zoneinfo/${arg}`, '/etc/localtime');
    return 0;
  }
  const daemon = rt.sys.distro === 'rhel' ? 'chronyd' : 'systemd-timesyncd';
  const ntp = rt.sys.services.get(daemon)?.active === 'active';
  /* set-ntp true / false: 時刻合わせのサービスを動かす・止める（本物と同じく、何も出さない） */
  if (sub === 'set-ntp') {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to set ntp: Access denied');
    const quiet: Ctx = Object.create(ctx);
    quiet.stdout = { write: () => {} } as unknown as Ctx['stdout'];
    return rt.invoke(quiet, ['systemctl', arg === 'true' || arg === 'yes' || arg === '1' ? 'enable' : 'disable', '--now', daemon]);
  }
  /* set-time: 手で合わせる（時刻合わせのサービスが動いている間はできない） */
  if (sub === 'set-time') {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to set time: Access denied');
    if (ntp) return fail(ctx, 'Failed to set time: Automatic time synchronization is enabled');
    const t = arg === undefined ? null : parseWhen(arg, rt.sys.timezone, clockNow() + rt.sys.skew);
    if (t === null || !clockFrozen()) return fail(ctx, t === null ? `Failed to parse time specification '${arg ?? ''}': Invalid argument` : `${DIM}[学習環境] 時刻は変えられません${R}`);
    rt.sys.skew = t - clockNow();
    return 0;
  }
  if (sub === 'timesync-status' && rt.sys.distro !== 'rhel') {
    if (!ntp) return fail(ctx, "Failed to query server: Could not activate remote peer 'org.freedesktop.timesync1': activation request failed: unknown unit.");
    const srv = ntpServer(rt);
    return out(ctx, `       Server: ${srv.ip} (${srv.name})\nPoll interval: 34min 8s (min: 32s; max 34min 8s)\n         Leap: normal\n      Version: 4\n      Stratum: 2\n    Reference: C0248F84\n    Precision: 1us (-25)\nRoot distance: 30.549ms (max: 5s)\n       Offset: ${(-rt.sys.skew - 1.043).toFixed(3)}ms\n        Delay: 45.201ms\n       Jitter: 1.139ms\n Packet count: 104\n    Frequency: +4.561ppm\n`), 0;
  }
  if (sub && sub !== 'status') return fail(ctx, `Unknown command verb ${sub}.`);
  const now = clockNow() + rt.sys.skew;
  const c = clock(now, rt.sys.timezone);
  const local = formatDate(now, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
  const utc = formatDate(now, 'UTC', '%a %Y-%m-%d %H:%M:%S');
  /* 基板の時計（RTC）は仮想化基盤が正しい時刻で渡すので、この台の時計がずれていても正しい */
  const rtc = formatDate(clockNow(), 'UTC', '%a %Y-%m-%d %H:%M:%S');
  return out(ctx, `               Local time: ${local}\n           Universal time: ${utc} UTC\n                 RTC time: ${rtc}\n                Time zone: ${rt.sys.timezone} (${c.zone}, ${c.offset})\nSystem clock synchronized: ${ntp ? 'yes' : 'no'}\n              NTP service: ${ntp ? 'active' : 'inactive'}\n          RTC in local TZ: no\n`), 0;
}

/* 時刻合わせの相手: Ubuntu は timesyncd.conf（と .conf.d）の NTP=、Rocky は chrony.conf の server / pool の1つ目 */
const NTP_KNOWN: Record<string, string> = { 'ntp.ubuntu.com': '185.125.190.57', '2.rocky.pool.ntp.org': '162.159.200.123' };
export function ntpServers(rt: LinuxRuntime): Array<{ name: string; ip: string }> {
  let names: string[];
  if (rt.sys.distro === 'rhel') {
    names = [...(rt.adapter.peek('/etc/chrony.conf') ?? '').matchAll(/^\s*(?:server|pool)\s+(\S+)/gm)].map((m) => m[1]);
  } else {
    const dir = '/etc/systemd/timesyncd.conf.d';
    let ntp = '';
    for (const f of ['/etc/systemd/timesyncd.conf', ...rt.adapter.entries(dir).filter((e) => e.name.endsWith('.conf')).map((e) => `${dir}/${e.name}`).sort()]) {
      for (const m of (rt.adapter.peek(f) ?? '').matchAll(/^\s*NTP\s*=\s*(.*)$/gm)) ntp = m[1].trim();
    }
    names = ntp ? ntp.split(/\s+/) : ['ntp.ubuntu.com'];
  }
  if (!names.length) names = [rt.sys.distro === 'rhel' ? '2.rocky.pool.ntp.org' : 'ntp.ubuntu.com'];
  const hosts = rt.adapter.peek('/etc/hosts') ?? '';
  const ipOf = (n: string) => (/^\d+\.\d+\.\d+\.\d+$/.test(n) ? n
    : new RegExp(`^(\\S+)\\s.*\\b${n.replace(/\./g, '\\.')}\\b`, 'm').exec(hosts)?.[1] ?? rt.sys.dns[n] ?? NTP_KNOWN[n] ?? rt.sys.gateway);
  return names.map((name) => ({ name, ip: ipOf(name) }));
}
export const ntpServer = (rt: LinuxRuntime) => ntpServers(rt)[0];

/* 時刻合わせのサービスが起動した: 相手に問い合わせ、ずれていれば一気に合わせる（timesyncd の初回・chrony の makestep） */
export function timeSyncStarted(rt: LinuxRuntime, name: string, pid: number): void {
  const unit = `${name}.service`;
  const srv = ntpServer(rt);
  const wrong = -rt.sys.skew / 1000;
  if (name === 'chronyd') {
    rt.log('chronyd', `Selected source ${srv.ip} (${srv.name})`, { unit, pid });
    if (Math.abs(wrong) >= 1) {
      rt.log('chronyd', `System clock wrong by ${wrong.toFixed(6)} seconds`, { unit, pid, prio: 4 });
      rt.sys.skew = 0;
      rt.log('chronyd', `System clock was stepped by ${wrong.toFixed(6)} seconds`, { unit, pid, prio: 4 });
    }
    return;
  }
  rt.log('systemd-timesyncd', `Contacted time server ${srv.ip}:123 (${srv.name}).`, { unit, pid });
  if (rt.sys.skew !== 0) {
    rt.sys.skew = 0;
    rt.log('systemd-timesyncd', `Initial clock synchronization to ${formatDate(clockNow(), rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S')}.402531 ${formatDate(clockNow(), rt.sys.timezone, '%Z')}.`, { unit, pid });
  }
}

function locale(rt: LinuxRuntime, ctx: Ctx): number {
  const lang = ctx.env.LANG ?? rt.adapter.peek('/etc/default/locale')?.match(/LANG=(\S+)/)?.[1] ?? 'C.UTF-8';
  const keys = ['LC_CTYPE', 'LC_NUMERIC', 'LC_TIME', 'LC_COLLATE', 'LC_MONETARY', 'LC_MESSAGES', 'LC_PAPER', 'LC_NAME', 'LC_ADDRESS', 'LC_TELEPHONE', 'LC_MEASUREMENT', 'LC_IDENTIFICATION'];
  if (parse(ctx.args).flags.has('a')) return out(ctx, 'C\nC.utf8\nen_US.utf8\nja_JP.utf8\nPOSIX\n'), 0;
  /* LC_ALL があれば全部それ。なければ LC_xxx、それもなければ LANG（" で囲むのは、LANG などから決まったもの） */
  const all = ctx.env.LC_ALL;
  return out(ctx, `LANG=${lang}\nLANGUAGE=\n${keys.map((k) => (!all && ctx.env[k] ? `${k}=${ctx.env[k]}` : `${k}="${all || lang}"`)).join('\n')}\nLC_ALL=${all ?? ''}\n`), 0;
}

function localectl(rt: LinuxRuntime, ctx: Ctx): number {
  const [sub, arg] = parse(ctx.args).operands;
  if (sub === 'set-locale') {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to issue method call: Access denied');
    if (!arg || !/^LANG=/.test(arg)) return fail(ctx, `Failed to issue method call: Invalid locale assignment: ${arg ?? ''}`);
    rt.adapter.put('/etc/default/locale', `${arg}\n`);
    return 0;
  }
  if (sub === 'list-locales') return out(ctx, 'C.UTF-8\nen_US.UTF-8\nja_JP.UTF-8\n'), 0;
  const lang = rt.adapter.peek('/etc/default/locale')?.match(/LANG=(\S+)/)?.[1] ?? 'C.UTF-8';
  return out(ctx, `System Locale: LANG=${lang}\n    VC Keymap: (unset)\n   X11 Layout: us\n    X11 Model: pc105\n`), 0;
}

/* ---- man ---- */

const findPages = (name: string, section?: number) => MANPAGES.filter((p) => p.name === name && (section === undefined || p.section === section));
const whatisLine = (p: ManPage) => `${`${p.name} (${p.section})`.padEnd(22)} - ${p.summary}`;

function renderMan(p: ManPage): string {
  const title = `${p.name.toUpperCase()}(${p.section})`;
  const kind = p.section === 5 ? 'File Formats Manual' : p.section === 8 ? 'System Manager\'s Manual' : 'User Commands';
  const pad = Math.max(1, 78 - title.length * 2 - kind.length);
  return `${title}${' '.repeat(Math.ceil(pad / 2))}${kind}${' '.repeat(Math.floor(pad / 2))}${title}\n\nNAME\n       ${p.name} - ${p.summary}\n\n${p.body}\n`;
}

async function man(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args);
  if (p.flags.has('k')) return apropos(ctx, p.operands[0]);
  if (p.flags.has('f')) return whatis(ctx, p.operands);
  let [first, second] = p.operands;
  if (!first) return fail(ctx, 'What manual page do you want?\nFor example, try \'man man\'.', 1);
  let section: number | undefined;
  if (second && /^\d$/.test(first)) { section = Number(first); first = second; }
  const pageHit = findPages(first, section).sort((a, b) => a.section - b.section)[0];
  if (!pageHit) return fail(ctx, section ? `No manual entry for ${first} in section ${section}` : `No manual entry for ${first}`, 16);
  const text = renderMan(pageHit);
  if (!rt.isInteractive() || !rt.isTty(ctx)) return out(ctx, text), 0;
  /* less で開く。less はファイルを読むので、一時ファイルに書いてから渡す。
     less は画面に収まる内容だとすぐ終わってしまうので、本物の man と同じく
     画面の下まで空行で埋めて、最後にフッターを置く（q を押すまで待つようにする） */
  const tmp = `/tmp/.man-${pageHit.name}.${pageHit.section}`;
  const title = `${pageHit.name.toUpperCase()}(${pageHit.section})`;
  const lines = text.split('\n').length;
  const pad = '\n'.repeat(Math.max(1, rt.viewport().rows - lines));
  rt.adapter.put(tmp, `${text}${pad}${'Ubuntu 24.04'.padEnd(Math.max(1, rt.viewport().cols - title.length - 1))}${title}\n`);
  const sub: Ctx = Object.create(ctx);
  sub.args = [tmp];
  try {
    return await fullScreen(rt, vendorCommands.less, sub);
  } finally {
    rt.adapter.removeFile(tmp);
  }
}

function whatis(ctx: Ctx, names: string[]): number {
  let code = 0;
  for (const n of names) {
    const hits = findPages(n);
    if (hits.length) out(ctx, hits.map(whatisLine).join('\n') + '\n');
    else code = fail(ctx, `${n}: nothing appropriate.`, 16);
  }
  return code;
}

function apropos(ctx: Ctx, kw: string | undefined): number {
  if (!kw) return fail(ctx, 'apropos what?', 1);
  const re = new RegExp(kw, 'i');
  const hits = MANPAGES.filter((p) => re.test(p.name) || re.test(p.summary));
  if (!hits.length) return fail(ctx, `${kw}: nothing appropriate.`, 16);
  return out(ctx, hits.map(whatisLine).join('\n') + '\n'), 0;
}

/* expr の中身: | & < <= = != >= > + - * / % と length。数でなければ文字として比べる */
function expr(t: string[]): string | { error: string } {
  let i = 0;
  const num = (v: string) => /^-?\d+$/.test(v);
  const atom = (): string => {
    if (t[i] === '(') { i++; const v = orx(); i++; return v; }
    if (t[i] === 'length') { i++; return String((t[i++] ?? '').length); }
    if (i >= t.length) throw new Error('syntax error: missing argument after \'' + (t[i - 1] ?? '') + "'");
    return t[i++];
  };
  const mul = (): string => {
    let v = atom();
    while (['*', '/', '%'].includes(t[i])) {
      const op = t[i++], w = atom();
      if (!num(v) || !num(w)) throw new Error('non-integer argument');
      if (op !== '*' && Number(w) === 0) throw new Error('division by zero');
      v = String(op === '*' ? Number(v) * Number(w) : op === '/' ? Math.trunc(Number(v) / Number(w)) : Number(v) % Number(w));
    }
    return v;
  };
  const add = (): string => {
    let v = mul();
    while (t[i] === '+' || t[i] === '-') {
      const op = t[i++], w = mul();
      if (!num(v) || !num(w)) throw new Error('non-integer argument');
      v = String(op === '+' ? Number(v) + Number(w) : Number(v) - Number(w));
    }
    return v;
  };
  const cmp = (): string => {
    let v = add();
    while (['<', '<=', '=', '==', '!=', '>=', '>'].includes(t[i])) {
      const op = t[i++], w = add();
      const [x, y]: Array<number | string> = num(v) && num(w) ? [Number(v), Number(w)] : [v, w];
      v = ({ '<': x < y, '<=': x <= y, '=': x === y, '==': x === y, '!=': x !== y, '>=': x >= y, '>': x > y } as Record<string, boolean>)[op] ? '1' : '0';
    }
    return v;
  };
  const andx = (): string => { let v = cmp(); while (t[i] === '&') { i++; const w = cmp(); v = v !== '' && v !== '0' && w !== '' && w !== '0' ? v : '0'; } return v; };
  const orx = (): string => { let v = andx(); while (t[i] === '|') { i++; const w = andx(); v = v !== '' && v !== '0' ? v : w; } return v; };
  try {
    if (!t.length) return { error: 'missing operand' };
    const v = orx();
    if (i < t.length) return { error: `syntax error: unexpected argument '${t[i]}'` };
    return v;
  } catch (e) { return { error: (e as Error).message }; }
}

export function registerMisc(rt: LinuxRuntime): void {
  const a = rt.adapter;
  a.define('uname', async (ctx) => uname(rt, ctx));
  a.define('date', async (ctx) => date(rt, ctx));
  a.define('timedatectl', async (ctx) => timedatectl(rt, ctx));
  a.define('locale', async (ctx) => locale(rt, ctx));
  a.define('localectl', async (ctx) => localectl(rt, ctx));
  a.define('who', async (ctx) => {
    /* who -b: 起動した時刻。who -r: 今のランレベル（ターゲット）と、起動した時刻 */
    if (parse(ctx.args).flags.has('b')) return out(ctx, `         system boot  ${formatDate(rt.sys.bootTime, rt.sys.timezone, '%Y-%m-%d %H:%M')}\n`), 0;
    if (parse(ctx.args).flags.has('r')) {
      const lv = { 'multi-user.target': '3', 'graphical.target': '5', 'rescue.target': '1' }[rt.sys.target] ?? '5';
      return out(ctx, `         run-level ${lv}  ${formatDate(rt.sys.bootTime, rt.sys.timezone, '%Y-%m-%d %H:%M')}\n`), 0;
    }
    const t = formatDate(rt.sys.loginTime, rt.sys.timezone, '%Y-%m-%d %H:%M');
    /* ssh localhost で入っていれば、その分も（pts/1 …） */
    const nested = rt.sessions.filter((x) => x.via).map((x, i) => `${x.user.padEnd(8)} pts/${i + 1}        ${formatDate(clockNow(), rt.sys.timezone, '%Y-%m-%d %H:%M')} (127.0.0.1)\n`).join('');
    return out(ctx, `${rt.sessions[0].user.padEnd(8)} pts/0        ${t} (${rt.sys.clientIp})\n${nested}`), 0;
  });
  a.define('lsb_release', async (ctx) => {
    if (rt.sys.distro !== 'ubuntu') return fail(ctx, 'bash: lsb_release: command not found', 127);
    return out(ctx, parse(ctx.args).flags.has('a') ? 'Distributor ID:\tUbuntu\nDescription:\tUbuntu 24.04.1 LTS\nRelease:\t24.04\nCodename:\tnoble\n' : 'LSB Version:\tcore-11.1.0ubuntu4-noarch:security-11.1.0ubuntu4-noarch\n'), 0;
  });
  a.define('dmesg', async (ctx) => {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'dmesg: read kernel buffer failed: Operation not permitted');
    /* -T は読める時刻で、--level=err,warn は重さで絞る（kern.err などが無いものは info） */
    const lv = ctx.args.find((x) => x.startsWith('--level='))?.slice(8) ?? (ctx.args.includes('-l') ? ctx.args[ctx.args.indexOf('-l') + 1] : undefined);
    const LV: Record<string, number> = { emerg: 0, alert: 1, crit: 2, err: 3, warn: 4, notice: 5, info: 6, debug: 7 };
    const want = lv?.split(',').map((x) => LV[x]);
    const rows = rt.sys.journal.filter((e) => e.ident === 'kernel' && (!want || want.includes(e.prio)));
    const human = ctx.args.some((x) => /^-[a-zA-Z]*T/.test(x) || x === '--ctime');
    return out(ctx, rows.map((e) => `[${human ? formatDate(e.t, rt.sys.timezone, '%a %b %e %T %Y') : ((e.t - rt.sys.bootTime) / 1000).toFixed(6).padStart(12)}] ${e.msg}`).join('\n') + (rows.length ? '\n' : '')), 0;
  });
  a.define('man', (ctx) => man(rt, ctx));
  a.define('whatis', async (ctx) => whatis(ctx, ctx.args));
  a.define('apropos', async (ctx) => apropos(ctx, ctx.args[0]));
  a.defineBuiltin('help', (args, { io: ctx }) => {
    const name = args[0];
    if (!name) return out(ctx, `GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)\nThese shell commands are defined internally.  Type \`help' to see this list.\nType \`help name' to find out more about the function \`name'.\n\n${Object.keys(BUILTIN_HELP).join('  ')}\n`), 0;
    const text = BUILTIN_HELP[name];
    return text ? (out(ctx, text + '\n'), 0) : fail(ctx, `bash: help: no help topics match \`${name}'.  Try \`help help' or \`man -k ${name}' or \`info ${name}'.`);
  });
  a.wrapBuiltin('bash', async (args, x, original) => {
    if (!x.st.interactive || x.st !== a.state || !args.every((arg) => arg === '-l' || arg === '--login')) {
      return original(args, x);
    }
    const login = args.length > 0;
    rt.pushUser(rt.user, login, undefined, false);
    await rt.startShell((src) => x.sh.runString(src, x.st, x.io), login);
    return 0;
  });
  /* info: GNU の説明書。Ubuntu のサーバーには info の文書が少ないので、無ければ man ページを見せる（本物と同じ） */
  a.define('info', async (ctx) => {
    const name = ctx.args.find((x) => !x.startsWith('-'));
    if (!name) return fail(ctx, `${DIM}[学習環境] info は、info コマンド名 の形で使ってください${R}`);
    if (!findPages(name).length) return fail(ctx, `info: No menu item '${name}' in node '(dir)Top'`);
    return man(rt, Object.assign(Object.create(ctx), { args: [name] }));
  });
  /* expr: 数の計算と比べ（* はシェルに展開されないよう \* と書く） */
  a.define('expr', async (ctx) => {
    const r = expr(ctx.args);
    if (typeof r === 'object') return fail(ctx, `expr: ${r.error}`, 2);
    out(ctx, `${r}\n`);
    return r === '0' || r === '' ? 1 : 0;
  });
  a.define('nano', async (ctx) => fail(ctx, `${DIM}[学習環境] nano は使えません。この講座のエディタは vi です（第20回）${R}`));
  for (const t of ['tmux', 'screen']) a.define(t, async (ctx) => fail(ctx, `${DIM}[学習環境] ${t} は、画面を分けたり、切断しても動き続けるシェルを作ったりするコマンドです。この画面では使えません${R}`));
  a.setCanExecute((path) => {
    const m = a.meta(path);
    const id = rt.identity();
    return !!m && !!id && !rt.access('read', path) && allowed(m, id, 1);
  });
  a.setCommandNotFound((name, { st }) => {
    if (!st.interactive) return undefined;
    const pkg = CATALOG[rt.sys.distro].extra.find((p) => p.commands?.includes(name) && !rt.sys.installed.has(p.name));
    return pkg && rt.sys.distro === 'ubuntu'
      ? `Command '${name}' not found, but can be installed with:\nsudo apt install ${pkg.name}`
      : `${name}: command not found`;
  });
  a.setBinary(async (_path, source, shown) => {
    const name = /^\x7fELF\nCOMMAND ([\w.-]+)\n/.exec(source)?.[1];
    if (!name) return async (ctx) => runElf(rt, ctx, source, shown);
    if (a.isBuiltin(name) && !a.has(name)) return async (ctx) => rt.invoke(ctx, [name, ...ctx.args]);
    return a.resolve(name);
  });
}
