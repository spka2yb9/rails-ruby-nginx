/* systemd: systemctl と journalctl
   ------------------------------------------------------------------
   ユニットファイルは /usr/lib/systemd/system に本物のファイルとして置く。
   有効かどうかは multi-user.target.wants のシンボリックリンクがあるか（enable は本当にリンクを張る）。
   動いているかどうか（active / failed）と、そのプロセスだけを SystemState に持つ。 */
import { now as clockNow } from '../clock';
import { checkNginx, type ServiceDef } from '../catalog';
import type { LinuxRuntime } from '../runtime';
import { formatDate, logTime, parseWhen } from '../sys';
import { fstab, mountOne } from './disks';
import { rebootMachine } from './power';
import { sshdReload } from './ssh';
import { fail, out, parse, type Ctx } from './util';
import { fullScreen } from './editors';
import { vendorCommands } from '../lifoAdapter';
import { timeSyncStarted } from './misc';
import { listTimerUnits, oneshotStatus, runOneshot, timerCommand, timerRows, timerStatus } from './timers';

const VENDOR = '/usr/lib/systemd/system';
/* ユニットファイルの場所。管理者が置いたもの（実践運用コースの自作アプリ）は /etc/systemd/system */
export const unitPath = (rt: LinuxRuntime, name: string) => `${rt.sys.localUnits.has(name) && !rt.sys.localUnits.get(name)!.vendor ? '/etc/systemd/system' : VENDOR}/${name}.service`;
const WANTS = '/etc/systemd/system/multi-user.target.wants';
/* 色は画面へ出すときだけ（パイプの先やテストでは付けない） */
let G = '', RED = '', R = '', B = '';
const colors = (on: boolean) => { [G, RED, R, B] = on ? ['\x1b[0;1;32m', '\x1b[0;1;31m', '\x1b[0m', '\x1b[0;1;39m'] : ['', '', '', '']; };

/* Ubuntu では sshd.service は ssh.service の別名 */
const ALIASES: Record<string, string> = { sshd: 'ssh' };
const unitName = (rt: LinuxRuntime, arg: string) => {
  const n = arg.replace(/\.service$/, '');
  return rt.sys.distro === 'ubuntu' ? ALIASES[n] ?? n : n;
};

export function unitFile(def: ServiceDef): string {
  return `[Unit]\nDescription=${def.description}\n${def.docs ? `Documentation=${def.docs}\n` : ''}After=network.target\n\n`
    + `[Service]\n${def.user ? `User=${def.user}\n` : ''}${def.envFile ? `EnvironmentFile=${def.envFile}\n` : ''}ExecStart=${def.exec}\nRestart=${def.restart ?? 'on-failure'}\n${def.extra ?? ''}\n[Install]\nWantedBy=multi-user.target\n`;
}

/* ---- ユニットの設定の読み込み（実践運用コース: LimitNOFILE・Restart・ドロップイン・daemon-reload） ----
   systemd はユニットファイルと /etc/systemd/system/X.service.d/*.conf（ドロップイン）を、起動時と daemon-reload のときに読む。
   ファイルを書き換えても、daemon-reload するまでは前に読んだ内容で動く（start・status で警告が出る） */
export const dropInDir = (name: string) => `/etc/systemd/system/${name}.service.d`;
export function unitSources(rt: LinuxRuntime, name: string): { files: string[]; text: string } {
  const dir = dropInDir(name);
  const drops = rt.adapter.entries(dir).filter((e) => e.name.endsWith('.conf')).map((e) => `${dir}/${e.name}`).sort();
  const files = [unitPath(rt, name), ...drops].filter((f) => rt.adapter.peek(f) !== null);
  return { files, text: files.map((f) => `# ${f}\n${rt.adapter.peek(f)}`).join('\n') };
}
export function daemonReload(rt: LinuxRuntime, only?: string): void {
  for (const [name] of rt.services()) if (!only || only === name) rt.sys.unitLoaded.set(name, unitSources(rt, name));
}
const loadedUnit = (rt: LinuxRuntime, name: string) => rt.sys.unitLoaded.get(name) ?? unitSources(rt, name);
const stale = (rt: LinuxRuntime, name: string) => { const l = rt.sys.unitLoaded.get(name); return !!l && l.text !== unitSources(rt, name).text; };
const staleWarning = (u: string) => `Warning: The unit file, source configuration file or drop-ins of ${u}.service changed on disk. Run 'systemctl daemon-reload' to reload units.\n`;
/* 読み込んだ設定の [Service] の値（ドロップインが後から上書きする） */
export function unitProps(rt: LinuxRuntime, name: string): Record<string, string> {
  const props: Record<string, string> = {};
  let section = '';
  for (const raw of loadedUnit(rt, name).text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const sec = /^\[(\w+)\]$/.exec(line);
    if (sec) { section = sec[1]; continue; }
    const kv = /^(\w+)\s*=\s*(.*)$/.exec(line);
    if (kv && section === 'Service') props[kv[1]] = kv[2].trim();
  }
  return props;
}
/* サービスのプロセスが開けるファイルの数（soft, hard）。書かなければ systemd の既定（1024:524288） */
export function unitNofile(rt: LinuxRuntime, name: string): [number, number] {
  const v = unitProps(rt, name).LimitNOFILE;
  const n = (x: string) => (x === 'infinity' ? 1048576 : /^\d+$/.test(x) ? Number(x) : NaN);
  const [s, h] = (v ?? '').split(':').map(n);
  return Number.isNaN(s) ? [1024, 524288] : [s, Number.isNaN(h ?? NaN) ? s : h];
}

const masked = (rt: LinuxRuntime, name: string) => rt.adapter.meta(`/etc/systemd/system/${name}.service`, false)?.target === '/dev/null';
export const isEnabled = (rt: LinuxRuntime, name: string) => rt.adapter.meta(`${WANTS}/${name}.service`, false)?.type === 'symlink';
const state = (rt: LinuxRuntime, name: string) => rt.sys.services.get(name)?.active ?? 'inactive';

/* ポートを使っているサービス（ss と、起動時の衝突の検査で使う） */
export function portOwner(rt: LinuxRuntime, port: number, except?: string): string | undefined {
  for (const [name, def] of rt.services()) {
    if (name !== except && state(rt, name) === 'active' && def.ports?.some((p) => p.port === port)) return name;
  }
  return undefined;
}

const hashId = (s: string) => [...s].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261).toString(16).padStart(8, '0').repeat(4);

/* 起動する。失敗したら systemctl が出すエラー文を返す */
export function startService(rt: LinuxRuntime, name: string): string | null {
  const def = rt.services().get(name);
  if (!def) return `Failed to start ${name}.service: Unit ${name}.service not found.`;
  if (masked(rt, name)) return `Failed to start ${name}.service: Unit ${name}.service is masked.`;
  if (state(rt, name) === 'active') return null;
  if (def.oneshot) return runOneshot(rt, name, def);
  const unit = `${name}.service`;
  const sys = rt.sys;
  rt.log('systemd', `Starting ${unit} - ${def.description}...`, { unit, pid: 1 });

  const pid = sys.procs.length || sys.lastServicePid ? Math.max(sys.lastServicePid, ...sys.procs.map((p) => p.pid)) + 1 : 600;
  sys.lastServicePid = pid;
  let problem: string[] | null = null;
  if (def.check === 'nginx') {
    const files = ['/etc/nginx/nginx.conf', ...rt.adapter.entries('/etc/nginx/sites-enabled').map((e) => `/etc/nginx/sites-enabled/${e.name}`),
      ...rt.adapter.entries('/etc/nginx/conf.d').map((e) => `/etc/nginx/conf.d/${e.name}`)];
    for (const f of files) {
      const text = rt.adapter.peek(f);
      const err = text === null ? `nginx: [emerg] open() "${f}" failed (2: No such file or directory)` : checkNginx(text, f);
      if (err) { problem = [err, 'nginx: configuration file /etc/nginx/nginx.conf test failed']; break; }
    }
  }
  /* sshd は起動する前に sshd -t で設定を確かめる（Ubuntu の ssh.service の ExecStartPre） */
  if (!problem && (name === 'ssh' || name === 'sshd')) {
    const bad = sshdReload(rt);
    if (bad) problem = bad.split('\n');
  }
  if (!problem && def.preflight) problem = def.preflight(rt);
  /* ロックファイルが残っていたら、ほかのが動いていると思って起動しない（kill -9 のあと） */
  if (!problem && def.lock && rt.adapter.meta(def.lock)) {
    problem = [`Lock file ${def.lock} exists. Is another instance running? (pid ${rt.adapter.peek(def.lock)?.trim() || '?'})`];
  }
  const busy = def.ports?.map((p) => ({ p, by: portOwner(rt, p.port, name) })).find((x) => x.by);
  if (!problem && busy) {
    problem = [def.check === 'nginx'
      ? `nginx: [emerg] bind() to ${busy.p.addr}:${busy.p.port} failed (98: Address already in use)`
      : `(98)Address already in use: AH00072: make_sock: could not bind to address ${busy.p.addr}:${busy.p.port}`];
  }
  if (problem) {
    for (const line of problem) rt.log(name, line, { unit, pid, prio: 3 });
    rt.log('systemd', `${unit}: Control process exited, code=exited, status=1/FAILURE`, { unit, pid: 1, prio: 5 });
    rt.log('systemd', `${unit}: Failed with result 'exit-code'.`, { unit, pid: 1, prio: 4 });
    rt.log('systemd', `Failed to start ${unit} - ${def.description}.`, { unit, pid: 1, prio: 3 });
    sys.services.set(name, { active: 'failed', since: clockNow(), result: 'exit-code' });
    return `Job for ${unit} failed because the control process exited with error code.\nSee "systemctl status ${unit}" and "journalctl -xeu ${unit}" for details.`;
  }

  const main = sys.spawn({ pid, ppid: 1, user: def.procs[0].user, command: def.procs[0].command, rss: def.procs[0].rss, cpu: def.procs[0].cpu, mem: def.procs[0].mem, hup: def.procs[0].hup, unit: name });
  def.procs.slice(1).forEach((p) => sys.spawn({ ppid: main.pid, user: p.user, command: p.command, rss: p.rss, cpu: p.cpu, mem: p.mem, unit: name }));
  /* LimitNOFILE= はサービスのプロセスにだけ効く（limits.conf はログインのときに読まれるもので、ここでは読まない） */
  const nofile = unitNofile(rt, name);
  for (const p of sys.procs.filter((x) => x.unit === name)) p.limits = { ...p.limits, nofile };
  def.onStart?.(rt, main.pid);
  if (name === 'systemd-timesyncd' || name === 'chronyd') timeSyncStarted(rt, name, main.pid);
  const ident = def.exec.split(' ')[0].split('/').pop()!;
  if (def.lock) rt.adapter.put(def.lock, `${main.pid}\n`);
  for (const line of def.started ?? []) rt.log(ident, line, { unit, pid: main.pid });
  rt.log('systemd', `Started ${unit} - ${def.description}.`, { unit, pid: 1 });
  sys.services.set(name, { active: 'active', since: clockNow() });
  return null;
}

export function stopService(rt: LinuxRuntime, name: string): void {
  const def = rt.services().get(name);
  if (!def || state(rt, name) === 'inactive') return;
  const unit = `${name}.service`;
  if (state(rt, name) === 'active') {
    rt.log('systemd', `Stopping ${unit} - ${def.description}...`, { unit, pid: 1 });
    cleanUp(rt, def);
    rt.log('systemd', `${unit}: Deactivated successfully.`, { unit, pid: 1 });
    rt.log('systemd', `Stopped ${unit} - ${def.description}.`, { unit, pid: 1 });
  }
  for (const p of rt.sys.procs.filter((x) => x.unit === name)) rt.sys.remove(p.pid);
  rt.sys.services.set(name, { active: 'inactive', since: clockNow() });
}

/* TERM で止まるとき、サービスは自分で後片付けをする（ログを書き、ロックファイルを消す）。kill -9 ではできない */
function cleanUp(rt: LinuxRuntime, def: ServiceDef): void {
  const main = rt.sys.procs.find((x) => x.unit === def.unit);
  const ident = def.exec.split(' ')[0].split('/').pop()!;
  for (const line of def.stopped ?? []) rt.log(ident, line, { unit: `${def.unit}.service`, pid: main?.pid });
  if (def.lock) rt.adapter.privileged(() => { try { rt.adapter.removeFile(def.lock!); } catch { /* 無ければそのまま */ } });
}

/* サービスのメインのプロセスが kill されたとき（kill -9 など） */
export function serviceKilled(rt: LinuxRuntime, name: string, signal: string): void {
  const unit = `${name}.service`;
  const def = rt.services().get(name);
  if (def && signal !== 'KILL') cleanUp(rt, def);
  rt.log('systemd', `${unit}: Main process exited, code=killed, status=${signal === 'KILL' ? '9/KILL' : `15/${signal}`}`, { unit, pid: 1, prio: signal === 'KILL' ? 4 : 6 });
  for (const p of rt.sys.procs.filter((x) => x.unit === name)) rt.sys.remove(p.pid);
  if (signal === 'KILL') {
    rt.log('systemd', `${unit}: Failed with result 'signal'.`, { unit, pid: 1, prio: 4 });
    rt.sys.services.set(name, { active: 'failed', since: clockNow(), result: 'signal' });
  } else {
    rt.log('systemd', `${unit}: Deactivated successfully.`, { unit, pid: 1 });
    /* systemctl stop ではなく kill で止まった印（Restart=always なら systemd が起動し直す） */
    rt.sys.services.set(name, { active: 'inactive', since: clockNow(), result: 'signal-term' });
  }
}

function ago(ms: number): string {
  const s = Math.max(1, Math.floor((clockNow() - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min ago`;
  return `${Math.floor(s / 86400)} days ago`;
}

function journalLine(rt: LinuxRuntime, e: { t: number; ident: string; pid?: number; msg: string }): string {
  return `${logTime(e.t, rt.sys.timezone)} ${rt.hostname} ${e.ident}${e.pid ? `[${e.pid}]` : ''}: ${e.msg}`;
}

/* fstab の行から systemd が作るマウントのユニット（/mnt/share → mnt-share.mount）。
   つながっていれば active、起動のときに失敗した印（sys.services）があれば failed */
const mountTarget = (unit: string) => `/${unit.replace(/\.mount$/, '').replace(/-/g, '/')}`;
export const mountUnit = (target: string) => `${target.replace(/^\//, '').replace(/\//g, '-')}.mount`;

function mountStatus(rt: LinuxRuntime, ctx: Ctx, unit: string): number {
  const where = mountTarget(unit);
  const line = fstab(rt).find((f) => f[1] === where);
  const m = rt.sys.mounts.find((x) => x.target === where);
  if (!line && !m) return fail(ctx, `Unit ${unit} could not be found.`, 4);
  const s = m ? { active: 'active' } : rt.sys.services.get(unit) ?? { active: 'inactive' };
  const since = 'since' in s && typeof s.since === 'number' ? `since ${formatDate(s.since, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z')}; ${ago(s.since)}` : '';
  const dot = s.active === 'active' ? `${G}●${R}` : s.active === 'failed' ? `${RED}×${R}` : '○';
  const act = s.active === 'active' ? `${G}active (mounted)${R}` : s.active === 'failed' ? `${RED}failed${R} (Result: exit-code) ${since}` : 'inactive (dead)';
  let text = `${dot} ${unit} - ${where}\n     Loaded: loaded (${line ? '/etc/fstab; generated' : `/run/systemd/units/${unit}; transient`})\n     Active: ${act}\n`
    + `      Where: ${where}\n       What: ${m?.source ?? line![0]}\n       Docs: man:fstab(5)\n             man:systemd-fstab-generator(8)\n`;
  const logs = rt.sys.journal.filter((e) => e.unit === unit).slice(-10);
  if (logs.length) text += '\n' + logs.map((e) => journalLine(rt, e)).join('\n') + '\n';
  out(ctx, text);
  return s.active === 'active' ? 0 : 3;
}

function status(rt: LinuxRuntime, ctx: Ctx, name: string): number {
  if (name.endsWith('.mount')) return mountStatus(rt, ctx, name);
  if (name.endsWith('.timer')) return timerStatus(rt, ctx, name, !!G);
  if (rt.services().get(name)?.oneshot) return oneshotStatus(rt, ctx, name, !!G);
  const def = rt.services().get(name);
  if (!def) return fail(ctx, `Unit ${/\.\w+$/.test(name) ? name : `${name}.service`} could not be found.`, 4);
  const s = rt.sys.services.get(name) ?? { active: 'inactive' as const, since: rt.sys.bootTime };
  const procs = rt.sys.procs.filter((p) => p.unit === name);
  const dot = s.active === 'active' ? `${G}●${R}` : s.active === 'failed' ? `${RED}×${R}` : '○';
  const en = masked(rt, name) ? 'masked' : isEnabled(rt, name) ? 'enabled' : 'disabled';
  const when = formatDate(s.since + rt.sys.skew, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
  const activeText = s.active === 'active' ? `${G}active (running)${R} since ${when}; ${ago(s.since)}`
    : s.active === 'failed' ? `${RED}failed${R} (Result: ${s.result ?? 'exit-code'}) since ${when}; ${ago(s.since)}`
      : `inactive (dead)`;
  let text = `${dot} ${name}.service - ${def.description}\n`
    + `     Loaded: loaded (${unitPath(rt, name)}; ${en}; preset: enabled)\n`;
  /* 読み込んだドロップイン（/etc/systemd/system/X.service.d/*.conf） */
  const drops = loadedUnit(rt, name).files.slice(1);
  if (drops.length) text += `    Drop-In: ${dropInDir(name)}\n${drops.map((f, i) => `             ${i === drops.length - 1 ? '└─' : '├─'}${f.split('/').pop()}`).join('\n')}\n`;
  text += `     Active: ${activeText}\n`;
  if (def.docs) text += `       Docs: ${def.docs}\n`;
  if (procs.length) {
    const size = (kb: number) => (kb >= 1048576 ? `${(kb / 1048576).toFixed(1)}G` : `${(kb / 1024).toFixed(1)}M`);
    const rss = procs.reduce((t, p) => t + p.rss, 0);
    text += `   Main PID: ${procs[0].pid} (${procs[0].command.split(/[\s:]/)[0].split('/').pop()})\n`
      + `      Tasks: ${procs.length} (limit: 4557)\n     Memory: ${size(rss)} (peak: ${size(rss * 1024 / 900)})\n`
      + `        CPU: 42ms\n     CGroup: /system.slice/${name}.service\n`
      + procs.map((p, i) => `             ${i === procs.length - 1 ? '└─' : '├─'}${p.pid} "${p.command}"`).join('\n') + '\n';
  }
  const logs = rt.sys.journal.filter((e) => e.unit === `${name}.service`).slice(-10);
  if (logs.length) text += '\n' + logs.map((e) => journalLine(rt, e)).join('\n') + '\n';
  out(ctx, text);
  if (stale(rt, name)) ctx.stderr.write(staleWarning(name));
  return s.active === 'active' ? 0 : 3;
}

function listUnits(rt: LinuxRuntime, ctx: Ctx, all: boolean, type: string | undefined, stateFilter: string | undefined): number {
  if (type === 'timer') return listTimerUnits(rt, ctx, all);
  if (type === 'target') {
    const targets = [['basic.target', 'Basic System'], ['graphical.target', 'Graphical Interface'], ['multi-user.target', 'Multi-User System'],
      ['network.target', 'Network'], ['sysinit.target', 'System Initialization']];
    const cur = rt.adapter.meta('/etc/systemd/system/default.target', false)?.target?.split('/').pop();
    const rows = targets.filter(([u]) => all || u !== 'graphical.target' || cur === 'graphical.target');
    out(ctx, '  UNIT              LOAD   ACTIVE SUB    DESCRIPTION\n' + rows.map(([u, d]) => `  ${u.padEnd(17)} loaded active active ${d}`).join('\n') + `\n\n${rows.length} loaded units listed.\n`);
    return 0;
  }
  const rows: string[] = [];
  for (const [name, def] of rt.services()) {
    const st = state(rt, name);
    if (!all && st === 'inactive') continue;
    if (stateFilter && !(stateFilter === 'running' ? st === 'active' : st === stateFilter)) continue;
    const sub = st === 'active' ? 'running' : st === 'failed' ? 'failed' : 'dead';
    const mark = st === 'failed' ? `${RED}●${R}` : ' ';
    rows.push(`${mark} ${(`${name}.service`).padEnd(25)} loaded ${st.padEnd(8)} ${sub.padEnd(7)} ${def.description}`);
  }
  for (const [u, st] of rt.sys.services) {
    if (!u.endsWith('.mount') || st.active !== 'failed' || (stateFilter && stateFilter !== 'failed')) continue;
    rows.push(`${RED}●${R} ${u.padEnd(25)} loaded failed   failed  ${mountTarget(u)}`);
  }
  out(ctx, `  ${'UNIT'.padEnd(25)} LOAD   ${'ACTIVE'.padEnd(8)} ${'SUB'.padEnd(7)} DESCRIPTION\n${rows.join('\n')}\n\n`
    + 'Legend: LOAD   → Reflects whether the unit definition was properly loaded.\n'
    + '        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n'
    + '        SUB    → The low-level unit activation state, values depend on unit type.\n\n'
    + `${rows.length} loaded units listed.${all ? '' : ' Pass --all to see loaded but inactive units, too.'}\n`
    + "To show all installed unit files use 'systemctl list-unit-files'.\n");
  return 0;
}

async function systemctl(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  colors(rt.isTty(ctx));
  const p = parse(ctx.args, ['type', 't', 'state', 'p', 'property']);
  let [cmd = 'list-units', ...names] = p.operands;
  /* reload-or-restart・try-restart は、ここでは restart と同じ */
  if (cmd === 'reload-or-restart' || cmd === 'try-restart') cmd = 'restart';
  const units = names.map((n) => unitName(rt, n));
  const root = rt.identity()?.uid === 0;
  const needRoot = ['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'mask', 'unmask', 'daemon-reload', 'set-default', 'isolate', 'edit', 'reset-failed'];
  if (['reboot', 'poweroff', 'halt'].includes(cmd)) {
    if (!root) return fail(ctx, `Call to ${cmd === 'reboot' ? 'Reboot' : 'PowerOff'} failed: Interactive authentication required.`);
    return out(ctx, rebootMachine(rt, cmd === 'reboot' ? 'reboot' : 'poweroff')), 0;
  }
  if (needRoot.includes(cmd) && !root) {
    return fail(ctx, cmd === 'enable' || cmd === 'disable' || cmd === 'mask' || cmd === 'unmask' || cmd === 'set-default' || cmd === 'daemon-reload' || cmd === 'edit' || cmd === 'reset-failed'
      ? `Failed to ${cmd} unit: Interactive authentication required.`
      : `Failed to ${cmd} ${units[0] ?? ''}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${units[0] ?? ''}.service' for details.`);
  }
  if (['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'status', 'is-active', 'is-enabled', 'is-failed', 'mask', 'unmask'].includes(cmd) && !units.length && cmd !== 'status') {
    return fail(ctx, `Too few arguments.`);
  }
  let code = 0;
  /* .timer（commands/timers.ts） */
  if (units.length) { const t = timerCommand(rt, ctx, cmd, units, p.flags.has('now'), !!G); if (t !== null) return t; }
  switch (cmd) {
    case 'status':
      if (!units.length) return out(ctx, `${G}●${R} ${rt.hostname}\n    State: running\n    Units: ${rt.services().size} loaded\n     Jobs: 0 queued\n   Failed: ${[...rt.sys.services.values()].filter((s) => s.active === 'failed').length} units\n`), 0;
      for (const u of units) code = Math.max(code, status(rt, ctx, u));
      return code;
    case 'start': case 'restart': case 'reload':
      for (const u of units) {
        if (u.endsWith('.mount') && cmd !== 'reload') {
          const f = fstab(rt).find((x) => x[1] === mountTarget(u));
          if (!f) { code = fail(ctx, `Failed to ${cmd} ${u}: Unit ${u} not found.`, 5); continue; }
          if (rt.sys.mounts.some((m) => m.target === f[1])) continue;
          const err = mountOne(rt, f[0], f[1], f[3] === 'defaults' ? '' : f[3] ?? '');
          if (err) {
            rt.log('mount', err, { unit: u, prio: 3 });
            rt.log('systemd', `Failed to mount ${u} - ${f[1]}.`, { unit: u, pid: 1, prio: 3 });
            rt.sys.services.set(u, { active: 'failed', since: clockNow(), result: 'exit-code' });
            code = fail(ctx, `Job for ${u} failed.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.`);
          } else rt.log('systemd', `Mounted ${u} - ${f[1]}.`, { unit: u, pid: 1 });
          continue;
        }
        if (!rt.services().has(u)) { code = fail(ctx, `Failed to ${cmd} ${u}.service: Unit ${u}.service not found.`, 5); continue; }
        if (cmd === 'reload') {
          if (state(rt, u) !== 'active') { code = fail(ctx, `Failed to reload ${u}.service: Unit ${u}.service is not active.`); continue; }
          rt.log('systemd', `Reloading ${u}.service - ${rt.services().get(u)!.description}...`, { unit: `${u}.service`, pid: 1 });
          /* sshd は reload の前に sshd -t で設定を確かめる。書き間違いがあれば、前の設定のまま動き続ける */
          const bad = u === 'ssh' || u === 'sshd' ? sshdReload(rt) : null;
          if (bad) {
            for (const line of bad.split('\n')) rt.log('sshd', line, { unit: `${u}.service`, pid: 4, prio: 3 });
            rt.log('systemd', `${u}.service: Control process exited, code=exited, status=255/EXCEPTION`, { unit: `${u}.service`, pid: 1, prio: 5 });
            rt.log('systemd', `Reload failed for ${u}.service - ${rt.services().get(u)!.description}.`, { unit: `${u}.service`, pid: 1, prio: 3 });
            code = fail(ctx, `Job for ${u}.service failed because the control process exited with error code.\nSee "systemctl status ${u}.service" and "journalctl -xeu ${u}.service" for details.`);
            continue;
          }
          rt.log('systemd', `Reloaded ${u}.service - ${rt.services().get(u)!.description}.`, { unit: `${u}.service`, pid: 1 });
          continue;
        }
        if (cmd === 'restart') stopService(rt, u);
        /* 手で起動した（自動の再起動ではない）ので、再起動の回数は数え直し */
        rt.sys.nRestarts.delete(u);
        const err = startService(rt, u);
        if (err) code = fail(ctx, err);
        if (stale(rt, u)) ctx.stderr.write(staleWarning(u));
      }
      return code;
    case 'stop':
      for (const u of units) {
        if (!rt.services().has(u)) { code = fail(ctx, `Failed to stop ${u}.service: Unit ${u}.service not loaded.`, 5); continue; }
        /* failed のサービスは動いていないので、stop を指示しても failed のまま変わらない（消すのは reset-failed） */
        if (state(rt, u) !== 'failed') stopService(rt, u);
        rt.sys.nRestarts.delete(u);
        if (stale(rt, u)) ctx.stderr.write(staleWarning(u));
      }
      return code;
    /* failed の印と、再起動の回数を消す */
    case 'reset-failed':
      for (const [u, st] of rt.sys.services) {
        if (units.length && !units.includes(u)) continue;
        rt.sys.nRestarts.delete(u);
        if (st.active === 'failed') rt.sys.services.set(u, { active: 'inactive', since: st.since });
      }
      return 0;
    /* ドロップイン（--full ならユニットファイルそのもの）を vi で開き、閉じたら daemon-reload する */
    case 'edit': {
      const u = units[0];
      if (!u) return fail(ctx, 'Too few arguments.');
      if (!rt.services().has(u)) return fail(ctx, `No files found for ${u}.service.`);
      const full = p.flags.has('full');
      const target = full ? unitPath(rt, u) : `${dropInDir(u)}/override.conf`;
      const dir = target.replace(/\/[^/]+$/, '');
      const tmp = `${dir}/.#${target.split('/').pop()}${hashId(u + clockNow()).slice(0, 16)}`;
      const MARK1 = '### Anything between here and the comment below will become the contents of the drop-in file';
      const MARK2 = '### Edits below this comment will be discarded';
      const original = rt.adapter.peek(target);
      rt.adapter.mkdirp(dir);
      rt.adapter.put(tmp, full ? original ?? '' : `### Editing ${target}\n${MARK1}\n\n${original ?? ''}\n${MARK2}\n\n${unitSources(rt, u).text.split('\n').map((l) => (l.startsWith('# /') ? `### ${l.slice(2)}` : `# ${l}`)).join('\n')}\n`);
      const sub: Ctx = Object.create(ctx);
      sub.args = [tmp];
      const rc = await fullScreen(rt, vendorCommands.vi, sub);
      const edited = rt.adapter.peek(tmp) ?? '';
      rt.adapter.privileged(() => { try { rt.adapter.removeFile(tmp); } catch { /* 無ければそのまま */ } });
      if (rc !== 0) return rc;
      const body = full ? edited : (edited.split(MARK1)[1] ?? '').split(MARK2)[0].trim();
      if (!body.trim()) return fail(ctx, `Editing "${target}" canceled: temporary file is empty.`);
      if (body.trim() === (original ?? '').trim()) return 0;
      rt.adapter.put(target, body.endsWith('\n') ? body : body + '\n');
      out(ctx, `Successfully installed edited file '${target}'.\n`);
      daemonReload(rt);
      return 0;
    }
    case 'enable': case 'disable':
      for (const u of units) {
        if (!rt.services().has(u)) { code = fail(ctx, `Failed to ${cmd} unit: Unit file ${u}.service does not exist.`); continue; }
        const link = `${WANTS}/${u}.service`;
        if (cmd === 'enable' && !isEnabled(rt, u)) {
          rt.adapter.mkdirp(WANTS);
          rt.adapter.symlink(unitPath(rt, u), link);
          out(ctx, `Created symlink ${link} → ${unitPath(rt, u)}.\n`);
        } else if (cmd === 'disable' && isEnabled(rt, u)) {
          rt.adapter.privileged(() => ctx.vfs.unlink(link));
          out(ctx, `Removed "${link}".\n`);
        }
        if (p.flags.has('now')) {
          if (cmd === 'enable') { const err = startService(rt, u); if (err) code = fail(ctx, err); } else stopService(rt, u);
        }
      }
      return code;
    case 'is-active': case 'is-failed':
      for (const u of units) out(ctx, state(rt, u) + '\n');
      return units.every((u) => state(rt, u) === (cmd === 'is-active' ? 'active' : 'failed')) ? 0 : 3;
    case 'is-enabled':
      for (const u of units) {
        if (!rt.services().has(u)) { code = fail(ctx, `Failed to get unit file state for ${u}.service: No such file or directory`); continue; }
        out(ctx, (masked(rt, u) ? 'masked' : isEnabled(rt, u) ? 'enabled' : 'disabled') + '\n');
        if (!isEnabled(rt, u)) code = 1;
      }
      return code;
    case 'mask': case 'unmask':
      for (const u of units) {
        const path = `/etc/systemd/system/${u}.service`;
        if (cmd === 'mask' && !masked(rt, u)) { rt.adapter.symlink('/dev/null', path); out(ctx, `Created symlink ${path} → /dev/null.\n`); }
        if (cmd === 'unmask' && masked(rt, u)) { rt.adapter.privileged(() => ctx.vfs.unlink(path)); out(ctx, `Removed "${path}".\n`); }
      }
      return 0;
    case 'list-units':
      return listUnits(rt, ctx, p.flags.has('all') || p.flags.has('a'), p.values.get('type') ?? p.values.get('t'), p.flags.has('failed') ? 'failed' : p.values.get('state'));
    /* ユニットファイルの中身（どこに置いてあるかも） */
    case 'cat': {
      for (const u of units) {
        const path = unitPath(rt, u);
        const text = rt.adapter.peek(path);
        if (text === null) { code = fail(ctx, `No files found for ${u}.service.`); continue; }
        out(ctx, `${B}# ${path}${R}\n${text}`);
        /* ドロップインも続けて出す */
        for (const f of unitSources(rt, u).files.slice(1)) out(ctx, `\n${B}# ${f}${R}\n${rt.adapter.peek(f)}`);
        if (stale(rt, u)) ctx.stderr.write(staleWarning(u));
      }
      return code;
    }
    /* ターゲットが何を連れてくるか（multi-user.target → wants に置いたサービス） */
    case 'list-dependencies': {
      const target = (names[0] ?? 'default.target').replace(/(\.target)?$/, '.target');
      const real = target === 'default.target' ? rt.adapter.meta('/etc/systemd/system/default.target', false)?.target?.split('/').pop() ?? 'graphical.target' : target;
      const wants = rt.adapter.entries('/etc/systemd/system/multi-user.target.wants').map((e) => e.name).sort();
      const dot = (u: string) => (state(rt, u.replace(/\.service$/, '')) === 'active' ? `${G}●${R}` : `${RED}○${R}`);
      const multi = [...wants.map((w, i) => `${dot(w)} ${i === wants.length - 1 && real === 'multi-user.target' ? '└─' : '├─'}${w}`), `${G}●${R} ${real === 'multi-user.target' ? '└─' : '├─'}basic.target`];
      const lines = real === 'graphical.target' ? [`${G}●${R} └─multi-user.target`, ...multi.map((l) => l.replace(/^(\S+) /, '$1   '))] : multi;
      return out(ctx, `${target}\n${lines.join('\n')}\n`), 0;
    }
    case 'list-unit-files': {
      const rows = [...rt.services().keys()].sort().map((u) => `${(`${u}.service`).padEnd(26)} ${(masked(rt, u) ? 'masked' : isEnabled(rt, u) ? 'enabled' : 'disabled').padEnd(9)} enabled`);
      return out(ctx, `UNIT FILE                  STATE     PRESET\n${rows.join('\n')}\n\n${rows.length} unit files listed.\n`), 0;
    }
    case 'daemon-reload':
      daemonReload(rt);
      return 0;
    /* タイマー（cron の代わりに、決まった時刻にサービスを動かすユニット） */
    case 'list-timers': {
      const now = clockNow(), fmt = (t: number) => formatDate(t, rt.sys.timezone, '%a %F %T %Z');
      const span = (ms: number) => { const m = Math.round(ms / 60e3); return m >= 1440 ? `${Math.floor(m / 1440)} day${m >= 2880 ? 's' : ''}` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m}min`; };
      const nextAt = (h: number, mi: number) => { const d = new Date(now); d.setHours(h, mi, 0, 0); if (d.getTime() <= now) d.setDate(d.getDate() + 1); return d.getTime(); };
      const rows: Array<[number, number, string, string]> = [
        [nextAt(0, 0), nextAt(0, 0) - 86400e3, 'logrotate.timer', 'logrotate.service'],
        ...(rt.sys.distro === 'rhel' ? [
          [now + 41 * 60e3, now - 19 * 60e3, 'dnf-makecache.timer', 'dnf-makecache.service'],
          [nextAt(9, 41), nextAt(9, 41) - 86400e3, 'systemd-tmpfiles-clean.timer', 'systemd-tmpfiles-clean.service'],
          [nextAt(0, 0) + 86400e3 * 4, nextAt(0, 0) - 86400e3 * 3, 'fstrim.timer', 'fstrim.service'],
        ] as Array<[number, number, string, string]> : [
          [nextAt(6, 12), nextAt(6, 12) - 86400e3, 'apt-daily-upgrade.timer', 'apt-daily-upgrade.service'],
          [nextAt(9, 41), nextAt(9, 41) - 86400e3 / 2, 'apt-daily.timer', 'apt-daily.service'],
          [nextAt(12, 0), nextAt(12, 0) - 86400e3, 'man-db.timer', 'man-db.service'],
          [nextAt(3, 10) + 86400e3 * 3, nextAt(3, 10) - 86400e3 * 4, 'e2scrub_all.timer', 'e2scrub_all.service'],
        ] as Array<[number, number, string, string]>),
        ...rt.sys.runTimers.filter((t) => t.at > now).map((t): [number, number, string, string] => [t.at, 0, `${t.unit}.timer`, `${t.unit}.service`]),
        ...timerRows(rt),
      ];
      rows.sort((a, b) => a[0] - b[0]);
      const lines = rows.map(([n, l, u, a2]) => `${fmt(n).padEnd(31)} ${span(n - now).padStart(9)} ${l ? fmt(l).padEnd(31) : '-'.padEnd(31)} ${l ? `${span(now - l)} ago`.padStart(13) : '-'.padStart(13)} ${u.padEnd(28)} ${a2}`);
      return out(ctx, `NEXT                            LEFT      LAST                            PASSED        UNIT                         ACTIVATES
${lines.join('\n')}

${rows.length} timers listed.
Pass --all to see loaded but inactive timers, too.
`), 0;
    }
    /* 今すぐ、そのターゲットに切り替える（再起動したときの行き先は set-default で変える） */
    case 'isolate': {
      const t = names[0]?.replace(/(\.target)?$/, '.target');
      if (!t || !['multi-user.target', 'graphical.target', 'rescue.target'].includes(t)) return fail(ctx, `Failed to start ${t ?? ''}: Unit ${t ?? ''} not found.`);
      rt.sys.prevTarget = rt.sys.target;
      rt.sys.target = t;
      rt.log('systemd', `Reached target ${t}.`, { pid: 1 });
      return t === 'rescue.target' ? fail(ctx, '\x1b[2m[学習環境] 本物なら、ここでほかのサービスが止まり、ネットワークからは入れなくなります（コンソールで root のパスワードを聞かれる）。この仮想Linuxでは、記録だけ切り替えました\x1b[0m', 0) : 0;
    }
    case 'get-default':
      return out(ctx, (rt.adapter.meta('/etc/systemd/system/default.target', false)?.target?.split('/').pop() ?? 'graphical.target') + '\n'), 0;
    case 'set-default': {
      const t = names[0]?.replace(/(\.target)?$/, '.target');
      if (!t || !['multi-user.target', 'graphical.target', 'rescue.target', 'emergency.target'].includes(t)) return fail(ctx, `Failed to set default target: Unit file ${t ?? ''} does not exist.`);
      const path = '/etc/systemd/system/default.target';
      rt.adapter.privileged(() => { try { ctx.vfs.unlink(path); } catch { /* 無ければそのまま */ } });
      rt.adapter.symlink(`${VENDOR}/${t}`, path);
      out(ctx, `Removed "${path}".\nCreated symlink ${path} → ${VENDOR}/${t}.\n`);
      return 0;
    }
    /* systemctl show -p MainPID --value nginx（スクリプトから状態を読む） */
    case 'show': {
      const want = (p.values.get('p') ?? p.values.get('property'))?.split(',');
      for (const u of units) {
        const def = rt.services().get(u);
        const st = rt.sys.services.get(u);
        const main = rt.sys.procs.find((x) => x.unit === u && x.ppid === 1) ?? rt.sys.procs.find((x) => x.unit === u);
        const ts = (t?: number) => (t ? formatDate(t + rt.sys.skew, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z') : '');
        const [soft, hard] = def ? unitNofile(rt, u) : [1024, 524288];
        const nofile = String(hard);
        const loaded = def ? loadedUnit(rt, u) : { files: [] };
        const props: Record<string, string> = {
          Id: `${u}.service`, Names: `${u}.service`, Description: def?.description ?? '',
          LoadState: def ? 'loaded' : 'not-found', ActiveState: st?.active ?? 'inactive', SubState: st?.active === 'active' ? 'running' : st?.active === 'failed' ? 'failed' : 'dead',
          MainPID: String(st?.active === 'active' ? main?.pid ?? 0 : 0), ExecMainStartTimestamp: ts(st?.active === 'active' ? st.since : undefined), ActiveEnterTimestamp: ts(st?.since),
          NRestarts: String(rt.sys.nRestarts.get(u) ?? 0), Restart: (def && unitProps(rt, u).Restart) || (def?.restart ?? 'on-failure'), User: def?.user ?? '', EnvironmentFiles: def?.envFile ? `${def.envFile} (ignore_errors=no)` : '',
          FragmentPath: def ? unitPath(rt, u) : '', UnitFileState: isEnabled(rt, u) ? 'enabled' : 'disabled', LimitNOFILE: nofile, LimitNOFILESoft: String(soft),
          DropInPaths: loaded.files.slice(1).join(' '), NeedDaemonReload: def && stale(rt, u) ? 'yes' : 'no',
          MemoryCurrent: st?.active === 'active' ? String(rt.sys.procs.filter((x) => x.unit === u).reduce((t, x) => t + x.rss, 0) * 1024) : '[not set]',
        };
        const keys = want ?? Object.keys(props);
        out(ctx, keys.map((k) => (p.flags.has('value') ? props[k] ?? '' : `${k}=${props[k] ?? ''}`)).join('\n') + '\n');
        if (units.length > 1 && !want) out(ctx, '\n');
      }
      return 0;
    }
    default:
      return fail(ctx, `Unknown command verb '${cmd}'.`);
  }
}

async function journalctl(rt: LinuxRuntime, ctx: Ctx): Promise<number> {
  const p = parse(ctx.args, ['u', 'unit', 'n', 'lines', 'p', 'priority', 'since', 'S', 'until', 'U', 't', 'identifier', 'o', 'output']);
  /* ジャーナルの容量。/var/log/journal に置いたファイル（実践運用コース）があれば、その大きさ */
  const jfiles = () => rt.adapter.entries('/var/log/journal').flatMap((d) => (d.meta.type === 'directory' ? rt.adapter.entries(`/var/log/journal/${d.name}`).map((f) => ({ path: `/var/log/journal/${d.name}/${f.name}`, size: f.meta.size, archived: f.name.includes('@') })) : []));
  const mb = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)}G` : `${(n / 1024 ** 2).toFixed(1)}M`);
  if (p.flags.has('disk-usage')) {
    const files = jfiles();
    return out(ctx, `Archived and active journals take up ${files.length ? mb(files.reduce((t, f) => t + f.size, 0)) : '24.0M'} in the file system.\n`), 0;
  }
  const vac = ctx.args.find((a) => a.startsWith('--vacuum-size=') || a.startsWith('--vacuum-time='));
  if (vac) {
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to open journal directory: Permission denied');
    const files = jfiles().sort((a, b) => a.path.localeCompare(b.path));
    let total = files.reduce((t, f) => t + f.size, 0), freed = 0;
    const limit = vac.startsWith('--vacuum-size=') ? (Number(/\d+/.exec(vac)?.[0] ?? 0) * ({ K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[/[KMG]/i.exec(vac)?.[0].toUpperCase() ?? 'M'] ?? 1024 ** 2)) : 0;
    for (const f of files.filter((x) => x.archived)) {
      if (vac.startsWith('--vacuum-size=') && total <= limit) break;
      rt.adapter.removeFile(f.path);
      out(ctx, `Deleted archived journal ${f.path} (${mb(f.size)}).\n`);
      total -= f.size; freed += f.size;
    }
    return out(ctx, `Vacuuming done, freed ${mb(freed)} of archived journals from /var/log/journal.\n`), 0;
  }
  /* --since / --until（today、「1 hour ago」、「2026-09-30 12:00」など） */
  const when = (k: string, k2: string, dflt: number) => {
    const v = p.values.get(k) ?? p.values.get(k2);
    return v === undefined ? dflt : parseWhen(v, rt.sys.timezone);
  };
  const since = when('since', 'S', -Infinity), until = when('until', 'U', Infinity);
  if (since === null || until === null) return fail(ctx, `Failed to parse timestamp: ${p.values.get('since') ?? p.values.get('S') ?? p.values.get('until') ?? p.values.get('U')}`);
  const ident = p.values.get('t') ?? p.values.get('identifier');
  /* 起動ごとの区切り。ジャーナルがあるのは、この仮想Linuxが最初に起動したときから */
  const boots = rt.sys.boots.filter((b) => rt.sys.journal.some((e) => e.t >= b.start && (b.end === undefined || e.t <= b.end)));
  if (p.flags.has('list-boots')) {
    const t = (ms: number) => formatDate(ms, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
    return out(ctx, 'IDX BOOT ID                          FIRST ENTRY                 LAST ENTRY\n' + boots.map((b, i) => {
      const es = rt.sys.journal.filter((e) => e.t >= b.start && (b.end === undefined || e.t <= b.end));
      return `${String(i - boots.length + 1).padStart(3)} ${b.id} ${t(es[0].t)} ${t(es.at(-1)!.t)}`;
    }).join('\n') + '\n'), 0;
  }
  /* -b は今回の起動、-b -1 は前回の起動 */
  const bi = ctx.args.indexOf('-b') >= 0 ? ctx.args.indexOf('-b') : ctx.args.indexOf('--boot');
  let bootRange: { start: number; end?: number } | undefined;
  if (bi >= 0) {
    const n = /^-?\d+$/.test(ctx.args[bi + 1] ?? '') ? Number(ctx.args[bi + 1]) : 0;
    bootRange = boots[boots.length - 1 + (n <= 0 ? n : n - boots.length)];
    if (!bootRange) return fail(ctx, `Data from the specified boot (${n}) is not available: No such boot ID in journal`);
  }
  const id = rt.identity()!;
  if (id.uid !== 0 && !id.groups.some((g) => g === 'adm' || g === 'systemd-journal')) {
    out(ctx, "Hint: You are currently not seeing messages from other users and the system.\n      Users in groups 'adm', 'systemd-journal' can see all messages.\n      Pass -q to turn off this notice.\n-- No entries --\n");
    return 1;
  }
  const unit = p.values.get('u') ?? p.values.get('unit');
  const want = !unit ? undefined : /\.(mount|target|timer|socket)$/.test(unit) ? unit : `${unitName(rt, unit)}.service`;
  const prios: Record<string, number> = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 };
  const pr = p.values.get('p') ?? p.values.get('priority');
  const maxPrio = pr === undefined ? 7 : prios[pr] ?? Number(pr);
  const pick = (e: (typeof rt.sys.journal)[number]) => (!want || e.unit === want) && e.prio <= maxPrio && (!p.flags.has('k') || e.ident === 'kernel')
    && e.t >= since && e.t <= until && (!ident || e.ident === ident)
    && (!bootRange || (e.t >= bootRange.start && (bootRange.end === undefined || e.t <= bootRange.end)));
  let rows = rt.sys.journal.filter(pick);
  const n = p.values.get('n') ?? p.values.get('lines') ?? (p.flags.has('f') ? '10' : p.flags.has('e') ? '1000' : undefined);
  if (n !== undefined) rows = rows.slice(-Number(n));
  if (p.flags.has('r')) rows = [...rows].reverse();
  /* 起動をまたぐところに「-- Boot … --」を入れる */
  const lines: string[] = [];
  let lastBoot: string | undefined;
  for (const e of rows) {
    const b = boots.find((x) => e.t >= x.start && (x.end === undefined || e.t <= x.end));
    if (b && lastBoot !== undefined && b.id !== lastBoot) lines.push(`-- Boot ${b.id} --`);
    if (b) lastBoot = b.id;
    lines.push(journalLine(rt, e));
  }
  out(ctx, rows.length ? lines.join('\n') + '\n' : '-- No entries --\n');
  if (!p.flags.has('f')) return 0;

  /* -f: Ctrl+C まで、新しく書かれた行を流し続ける */
  let seen = rt.sys.journal.length;
  while (!ctx.signal.aborted) {
    await new Promise((r) => setTimeout(r, 300));
    const fresh = rt.sys.journal.slice(seen).filter(pick);
    seen = rt.sys.journal.length;
    if (fresh.length) out(ctx, fresh.map((e) => journalLine(rt, e)).join('\n') + '\n');
  }
  return 130;
}

export function registerSystemd(rt: LinuxRuntime): void {
  rt.adapter.define('systemctl', async (ctx) => systemctl(rt, ctx));
  /* service 名前 動作: SysVinit の頃からある書き方。今は systemctl に渡すだけ。--status-all は [ + ] 動いている・[ - ] 止まっている */
  rt.adapter.define('service', async (ctx) => {
    if (ctx.args[0] === '--status-all') return out(ctx, [...rt.services().keys()].sort().map((u) => ` [ ${state(rt, u) === 'active' ? '+' : '-'} ]  ${u}`).join('\n') + '\n'), 0;
    const [name, action] = ctx.args;
    if (!name || !action) return fail(ctx, 'Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]', 1);
    return rt.invoke(ctx, ['systemctl', action, name]);
  });
  rt.adapter.define('journalctl', (ctx) => journalctl(rt, ctx));
  /* systemd-run --on-active=30 コマンド: その場でタイマーを作って、あとで1回だけ動かす（ここでは予約を記録するだけ。at と同じ） */
  rt.adapter.define('systemd-run', async (ctx) => {
    const args = [...ctx.args];
    let delay: number | undefined, calendar: string | undefined;
    while (args[0]?.startsWith('--')) {
      const a = args.shift()!;
      const [k, v] = a.split('=');
      if (k === '--on-active') { const m = /^(\d+)(s|m|min|h)?$/.exec(v ?? ''); if (!m) return fail(ctx, `Failed to parse timer value: ${v}`); delay = Number(m[1]) * ({ s: 1, m: 60, min: 60, h: 3600 } as Record<string, number>)[m[2] ?? 's'] * 1000; }
      else if (k === '--on-calendar') calendar = v;
    }
    if (!args.length) return fail(ctx, 'Command line to execute required.');
    if (rt.identity()?.uid !== 0) return fail(ctx, 'Failed to start transient timer unit: Interactive authentication required.');
    const unit = `run-u${100 + rt.sys.runTimers.length}`;
    if (delay === undefined && !calendar) return out(ctx, `Running as unit: ${unit}.service; invocation ID: ${hashId(unit)}\n`), 0;
    rt.sys.runTimers.push({ unit, at: clockNow() + (delay ?? 3600e3), command: args.join(' ') });
    return out(ctx, `Running timer as unit: ${unit}.timer\nWill run service as unit: ${unit}.service\n`), 0;
  });
  /* systemd-cat: コマンドの出力（無ければ標準入力）を、ジャーナルに書く。-t で名札、-p で重さ */
  rt.adapter.define('systemd-cat', async (ctx) => {
    const p = parse(ctx.args, ['t', 'p', 'identifier', 'priority']);
    const PR: Record<string, number> = { emerg: 0, alert: 1, crit: 2, err: 3, warning: 4, notice: 5, info: 6, debug: 7 };
    const pv = p.values.get('p') ?? p.values.get('priority') ?? 'info';
    const prio = /^\d$/.test(pv) ? Number(pv) : PR[pv];
    if (prio === undefined) return fail(ctx, `Failed to parse priority value: ${pv}`);
    let text: string;
    let code = 0;
    if (p.operands.length) {
      const chunks: string[] = [];
      const sub: Ctx = Object.create(ctx);
      sub.stdout = { write: (d: string) => { chunks.push(d); } } as Ctx['stdout'];
      code = await rt.invoke(sub, p.operands);
      text = chunks.join('');
    } else text = (await ctx.stdin?.readAll()) ?? '';
    const ident = p.values.get('t') ?? p.values.get('identifier') ?? (p.operands[0] ?? 'cat');
    for (const line of text.split('\n').filter(Boolean)) rt.log(ident, line, { prio, pid: 30000 + rt.sys.journal.length });
    return code;
  });
}
