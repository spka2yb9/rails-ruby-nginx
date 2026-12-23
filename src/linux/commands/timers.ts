/* systemd の Type=oneshot と .timer（実践運用コースで使う）
   ------------------------------------------------------------------
   oneshot: 動いて終わるサービス。成功すれば inactive (dead)（RemainAfterExit=yes なら active (exited)）、失敗すれば failed。
   timer: <名前>.timer が <名前>.service を決まった時刻に動かす。有効かどうかは timers.target.wants のリンク。
   動いているか・前回と次回の時刻は sys.services の '<名前>.timer' に持つ（無ければ、有効なら起動のときから動いている）。
   時刻が来たら動かすのは、時計を進める側（実践運用コースの World.tick → fireTimers）。 */
import { now as clockNow } from '../clock';
import type { ServiceDef } from '../catalog';
import type { LinuxRuntime } from '../runtime';
import { formatDate, logTime, type ServiceState } from '../sys';
import { fail, out, type Ctx } from './util';

const TWANTS = '/etc/systemd/system/timers.target.wants';
const VENDOR = '/usr/lib/systemd/system';

const timerDefs = (rt: LinuxRuntime) => [...rt.services()].filter(([, d]) => d.timer) as Array<[string, ServiceDef & { timer: NonNullable<ServiceDef['timer']> }]>;
const base = (u: string) => u.replace(/\.timer$/, '');
export const timerEnabled = (rt: LinuxRuntime, name: string) => rt.adapter.meta(`${TWANTS}/${name}.timer`, false)?.type === 'symlink';
const timerPath = (rt: LinuxRuntime, name: string) => (rt.adapter.meta(`/etc/systemd/system/${name}.timer`) ? '/etc/systemd/system' : VENDOR) + `/${name}.timer`;

/* タイマーの状態。記録が無ければ、有効なものは起動したときから待っている */
export function timerState(rt: LinuxRuntime, name: string): ServiceState | undefined {
  const def = rt.services().get(name);
  if (!def?.timer) return undefined;
  const key = `${name}.timer`;
  let st = rt.sys.services.get(key);
  if (!st && timerEnabled(rt, name)) {
    const since = rt.sys.bootTime + 4000;
    st = { active: 'active', since, next: def.timer.next(Math.max(since, clockNow() - 1)) };
    rt.sys.services.set(key, st);
  }
  return st;
}

/* タイマーを動かし始める（起動・systemctl start） */
export function startTimer(rt: LinuxRuntime, name: string, since = clockNow()): void {
  const def = rt.services().get(name);
  if (!def?.timer) return;
  const st = rt.sys.services.get(`${name}.timer`);
  if (st?.active === 'active') return;
  rt.log('systemd', `Started ${name}.timer - ${def.timer.description}.`, { unit: `${name}.timer`, pid: 1 });
  rt.sys.services.set(`${name}.timer`, { active: 'active', since, last: st?.last, next: def.timer.next(since) });
}

/* Type=oneshot を1回動かす。失敗したら systemctl が出すエラー文を返す */
export function runOneshot(rt: LinuxRuntime, name: string, def: ServiceDef): string | null {
  const unit = `${name}.service`;
  const sys = rt.sys;
  rt.log('systemd', `Starting ${unit} - ${def.description}...`, { unit, pid: 1 });
  const pid = Math.max(sys.lastServicePid, ...sys.procs.map((p) => p.pid), 600) + 1;
  sys.lastServicePid = pid;
  const code = def.oneshot?.run?.(rt, pid) ?? 0;
  const prev = sys.services.get(name);
  if (code) {
    rt.log('systemd', `${unit}: Main process exited, code=exited, status=${code}/FAILURE`, { unit, pid: 1, prio: 5 });
    rt.log('systemd', `${unit}: Failed with result 'exit-code'.`, { unit, pid: 1, prio: 4 });
    rt.log('systemd', `Failed to start ${unit} - ${def.description}.`, { unit, pid: 1, prio: 3 });
    sys.services.set(name, { ...prev, active: 'failed', since: clockNow(), result: 'exit-code', exit: code, pid });
    return `Job for ${unit} failed because the control process exited with error code.\nSee "systemctl status ${unit}" and "journalctl -xeu ${unit}" for details.`;
  }
  if (!def.oneshot?.remain) rt.log('systemd', `${unit}: Deactivated successfully.`, { unit, pid: 1 });
  rt.log('systemd', `Finished ${unit} - ${def.description}.`, { unit, pid: 1 });
  sys.services.set(name, { active: def.oneshot?.remain ? 'active' : 'inactive', since: clockNow(), exit: 0, pid });
  return null;
}

/* 時刻が来たタイマーのサービスを動かす（時計を進める側が1分ごとに呼ぶ） */
export function fireTimers(rt: LinuxRuntime, run: (name: string) => void): void {
  const now = clockNow();
  for (const [name, def] of timerDefs(rt)) {
    const st = timerState(rt, name);
    if (st?.active !== 'active' || st.next === undefined || st.next > now) continue;
    st.last = now;
    st.next = def.timer.next(now);
    run(name);
  }
}

/* ---- 表示 ---- */
function ago(ms: number): string {
  const s = Math.max(1, Math.floor((clockNow() - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min ago`;
  const d = Math.floor(s / 86400);
  return d >= 7 ? `${Math.floor(d / 7)} week${d >= 14 ? 's' : ''} ${d % 7} day${d % 7 === 1 ? '' : 's'} ago` : `${d} day${d === 1 ? '' : 's'} ago`;
}
function left(ms: number): string {
  const m = Math.max(0, Math.round((ms - clockNow()) / 60e3));
  return m >= 1440 ? `${Math.floor(m / 1440)} day${m >= 2880 ? 's' : ''}` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m}min`;
}
const when = (rt: LinuxRuntime, t: number) => formatDate(t, rt.sys.timezone, '%a %Y-%m-%d %H:%M:%S %Z');
const logs = (rt: LinuxRuntime, unit: string) => rt.sys.journal.filter((e) => e.unit === unit).slice(-10)
  .map((e) => `${logTime(e.t, rt.sys.timezone)} ${rt.hostname} ${e.ident}${e.pid ? `[${e.pid}]` : ''}: ${e.msg}`);
const paint = (color: boolean) => (code: string, s: string) => (color ? `\x1b[0;1;${code}m${s}\x1b[0m` : s);

/* systemctl status 名前.service（Type=oneshot） */
export function oneshotStatus(rt: LinuxRuntime, ctx: Ctx, name: string, color: boolean): number {
  const def = rt.services().get(name)!;
  const c = paint(color);
  const s = rt.sys.services.get(name);
  const path = rt.adapter.meta(`/etc/systemd/system/${name}.service`) ? `/etc/systemd/system/${name}.service` : `${VENDOR}/${name}.service`;
  const text = rt.adapter.peek(path) ?? '';
  const en = !/^\[Install\]/m.test(text) ? 'static' : rt.adapter.meta(`/etc/systemd/system/multi-user.target.wants/${name}.service`, false) ? 'enabled; preset: enabled' : 'disabled; preset: enabled';
  const st = s?.active ?? 'inactive';
  const dot = st === 'active' ? c('32', '●') : st === 'failed' ? c('31', '×') : '○';
  const act = st === 'active' ? `${c('32', 'active (exited)')} since ${when(rt, s!.since)}; ${ago(s!.since)}`
    : st === 'failed' ? `${c('31', 'failed')} (Result: ${s!.result ?? 'exit-code'}) since ${when(rt, s!.since)}; ${ago(s!.since)}`
      : s ? `inactive (dead) since ${when(rt, s.since)}; ${ago(s.since)}` : 'inactive (dead)';
  const docs = (def.docs ?? '').split(/\s+/).filter(Boolean);
  const exit = s?.exit === undefined ? '' : s.exit ? `${s.exit}/FAILURE` : '0/SUCCESS';
  let t = `${dot} ${name}.service - ${def.description}\n     Loaded: loaded (${path}; ${en})\n     Active: ${act}\n`;
  if (def.timer) t += `TriggeredBy: ${timerState(rt, name)?.active === 'active' ? c('32', '●') : '○'} ${name}.timer\n`;
  if (docs.length) t += `       Docs: ${docs.join('\n             ')}\n`;
  if (s?.pid && exit) t += `    Process: ${s.pid} ExecStart=${def.exec} (code=exited, status=${exit})\n   Main PID: ${s.pid} (code=exited, status=${exit})\n        CPU: ${(0.9 + (s.pid % 7) / 10).toFixed(3)}s\n`;
  const l = logs(rt, `${name}.service`);
  if (l.length) t += '\n' + l.join('\n') + '\n';
  out(ctx, t);
  return st === 'active' ? 0 : 3;
}

/* systemctl status 名前.timer */
export function timerStatus(rt: LinuxRuntime, ctx: Ctx, unit: string, color: boolean): number {
  const name = base(unit);
  const def = rt.services().get(name);
  if (!def?.timer) return fail(ctx, `Unit ${unit} could not be found.`, 4);
  const c = paint(color);
  const st = timerState(rt, name);
  const on = st?.active === 'active';
  let t = `${on ? c('32', '●') : '○'} ${unit} - ${def.timer.description}\n     Loaded: loaded (${timerPath(rt, name)}; ${timerEnabled(rt, name) ? 'enabled' : 'disabled'}; preset: enabled)\n`
    + `     Active: ${on ? `${c('32', 'active (waiting)')} since ${when(rt, st!.since)}; ${ago(st!.since)}` : st ? `inactive (dead) since ${when(rt, st.since)}; ${ago(st.since)}` : 'inactive (dead)'}\n`;
  if (on && st!.next) t += `    Trigger: ${when(rt, st!.next)}; ${left(st!.next)} left\n`;
  else t += '    Trigger: n/a\n';
  const svc = rt.sys.services.get(name)?.active;
  t += `   Triggers: ${svc === 'failed' ? c('31', '×') : svc === 'active' ? c('32', '●') : '○'} ${name}.service\n`;
  const l = logs(rt, unit);
  if (l.length) t += '\n' + l.join('\n') + '\n';
  out(ctx, t);
  return on ? 0 : 3;
}

/* systemctl list-timers に足す行（次・前・ユニット・動かすもの） */
export function timerRows(rt: LinuxRuntime, all = false): Array<[number, number, string, string]> {
  return timerDefs(rt).flatMap(([name]) => {
    const st = timerState(rt, name);
    if (st?.active !== 'active' && !all) return [];
    return [[st?.active === 'active' ? st.next ?? 0 : 0, st?.last ?? 0, `${name}.timer`, `${name}.service`] as [number, number, string, string]];
  });
}

/* systemctl list-units --type=timer */
export function listTimerUnits(rt: LinuxRuntime, ctx: Ctx, all: boolean): number {
  const rows = timerDefs(rt).flatMap(([name, def]) => {
    const on = timerState(rt, name)?.active === 'active';
    return on || all ? [`  ${`${name}.timer`.padEnd(28)} loaded ${(on ? 'active' : 'inactive').padEnd(8)} ${(on ? 'waiting' : 'dead').padEnd(7)} ${def.timer.description}`] : [];
  });
  out(ctx, `  ${'UNIT'.padEnd(28)} LOAD   ACTIVE   SUB     DESCRIPTION\n${rows.join('\n')}\n\n${rows.length} loaded units listed.\n`);
  return 0;
}

/* .timer を相手にした systemctl（start・stop・enable・disable・is-active・is-enabled・status・cat）。扱わなければ null */
export function timerCommand(rt: LinuxRuntime, ctx: Ctx, cmd: string, units: string[], now: boolean, color: boolean): number | null {
  if (!units.every((u) => u.endsWith('.timer'))) return null;
  let code = 0;
  for (const unit of units) {
    const name = base(unit);
    const def = rt.services().get(name);
    if (!def?.timer) {
      code = cmd === 'status' ? fail(ctx, `Unit ${unit} could not be found.`, 4) : fail(ctx, `Failed to ${cmd} ${unit}: Unit ${unit} not found.`, 5);
      continue;
    }
    const link = `${TWANTS}/${unit}`;
    const st = timerState(rt, name);
    switch (cmd) {
      case 'status': code = Math.max(code, timerStatus(rt, ctx, unit, color)); break;
      case 'start': case 'restart': startTimer(rt, name); break;
      case 'stop':
        if (st?.active === 'active') {
          rt.log('systemd', `${unit}: Deactivated successfully.`, { unit, pid: 1 });
          rt.log('systemd', `Stopped ${unit} - ${def.timer.description}.`, { unit, pid: 1 });
          rt.sys.services.set(unit, { ...st, active: 'inactive', since: clockNow() });
        }
        break;
      case 'enable': case 'disable':
        if (cmd === 'enable' && !timerEnabled(rt, name)) {
          rt.adapter.mkdirp(TWANTS);
          rt.adapter.symlink(timerPath(rt, name), link);
          out(ctx, `Created symlink ${link} → ${timerPath(rt, name)}.\n`);
        } else if (cmd === 'disable' && timerEnabled(rt, name)) {
          rt.adapter.removeFile(link);
          out(ctx, `Removed "${link}".\n`);
        }
        if (now && cmd === 'enable') startTimer(rt, name);
        if (now && cmd === 'disable') return timerCommand(rt, ctx, 'stop', [unit], false, color);
        break;
      case 'is-active': out(ctx, (st?.active ?? 'inactive') + '\n'); if (st?.active !== 'active') code = 3; break;
      case 'is-enabled': out(ctx, (timerEnabled(rt, name) ? 'enabled' : 'disabled') + '\n'); if (!timerEnabled(rt, name)) code = 1; break;
      case 'cat': out(ctx, `# ${timerPath(rt, name)}\n${rt.adapter.peek(timerPath(rt, name)) ?? ''}`); break;
      default: return null;
    }
  }
  return code;
}
