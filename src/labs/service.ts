import { LinuxRuntime } from '../linux/runtime'
import { daemonReload, startService, stopService, unitProps } from '../linux/commands/systemd'
import { now } from '../linux/clock'
import { terminalText } from './terminal'
import { dir } from './deploy'
import { config } from './pumaGuide'
import {
  unit,
  unitFile,
  checkpoints,
  serviceSteps,
  type ServicePoint,
  type ServiceAction,
  type ServiceState,
} from './serviceGuide'
import type { VisitEntry, VisitState } from './visit'
import recipe from '../../examples/puma.service?raw'
import records from '../../examples/server_records.json'

const name = 'puma'
const typo = '/srv/event'
const env = '/etc/events/staging.env'
const working = (text: string) => ({
  cwd: /^WorkingDirectory=(.*)$/m.exec(text)?.[1] ?? '',
  retry: /^Restart=(.*)$/m.exec(text)?.[1] ?? 'no',
})

// ユニットファイルの読み込み、サービスの起動と停止、プロセスの一覧、ジャーナルは仮想Linuxの機能を使う。
export async function createService(checkpoint?: ServicePoint) {
  const host = new LinuxRuntime()
  const disk = host.adapter
  await host.reset({
    user: 'deploy',
    hostname: 'web01',
    cwd: dir,
    files: {
      [unitFile]: recipe.replace('WorkingDirectory=' + dir, 'WorkingDirectory=' + typo),
      [env]: 'RAILS_ENV=staging\nDB_NAME=events_staging\n# 認証情報は教材に含めていません。\n',
      [dir + '/config/puma.rb']: config,
      [dir + '/Gemfile']: 'source "https://rubygems.org"\ngem "rails"\ngem "puma"\n',
    },
    meta: {
      [dir]: { owner: 'deploy', group: 'deploy', mode: 0o750 },
      [unitFile]: { owner: 'root', group: 'root', mode: 0o644 },
      [env]: { owner: 'root', group: 'root', mode: 0o600 },
    },
  })
  host.setViewport(120, 24)
  const sys = host.sys
  const loaded = () => unitProps(host, name)
  const process = () => sys.procs.find((p) => p.unit === name)
  const file = () => disk.peek(unitFile) ?? ''
  let previous: number | undefined
  sys.localUnits.set(name, {
    unit: name,
    description: 'Events Puma',
    exec: '/usr/bin/env bundle exec puma -C config/puma.rb',
    envFile: env,
    user: 'deploy',
    restart: 'no',
    procs: [{ user: 'deploy', command: records.process }],
    ports: [{ proto: 'tcp', addr: '127.0.0.1', port: 9292 }],
    stopped: [records.stop],
    onStart(rt, pid) {
      const proc = process()!
      proc.cwd = loaded().WorkingDirectory
      // 実際のジャーナルと同じく、ExecStart の先頭のコマンド名を付ける。
      rt.log('env', records.listen, { unit, pid })
    },
  })
  daemonReload(host, name)
  const log = (msg: string, prio = 6) => host.log('systemd', msg, { unit, pid: 1, prio })
  // 作業ディレクトリに移動できず、Pumaを実行する前に失敗したときのログと状態は、仮想Linuxにないのでここで作る。
  function chdirFailed() {
    const cwd = loaded().WorkingDirectory
    if (disk.meta(cwd)?.type === 'directory') return false
    log('Starting puma.service - Events Puma...')
    log('puma.service: Changing to the requested working directory failed: No such file or directory', 3)
    log('puma.service: Failed at step CHDIR spawning /usr/bin/env: No such file or directory', 3)
    log('puma.service: Main process exited, code=exited, status=200/CHDIR', 3)
    log("puma.service: Failed with result 'exit-code'.", 4)
    log('Failed to start puma.service - Events Puma.', 3)
    sys.services.set(name, { active: 'failed', since: now(), result: 'exit-code' })
    return true
  }
  chdirFailed()
  await disk.wrap('systemctl', async (ctx, original) => {
    const [cmd, target] = ctx.args.filter((s) => !s.startsWith('-'))
    if (target !== name && target !== unit) return original(ctx)
    // 仮想Linuxの systemctl show にない項目なので、ファイルの値ではなく、systemdが読み込んだ値をここで返す。
    if (cmd === 'show' && ctx.args.includes('WorkingDirectory') && ctx.args.includes('-p')) {
      const prefix = ctx.args.includes('--value') ? '' : 'WorkingDirectory='
      ctx.stdout.write(prefix + loaded().WorkingDirectory + '\n')
      return 0
    }
    if (host.effectiveUser === 'root') {
      if (cmd === 'reload') {
        ctx.stderr.write(
          'Failed to reload puma.service: Job type reload is not applicable for unit puma.service.\n',
        )
        return 1
      }
      if ((cmd === 'start' && !process()) || cmd === 'restart') {
        if (cmd === 'restart' && process() && disk.meta(loaded().WorkingDirectory)?.type !== 'directory')
          stopService(host, name)
        if (chdirFailed()) {
          ctx.stderr.write('Job for puma.service failed. See "systemctl status puma.service" for details.\n')
          return 1
        }
      }
    }
    return original(ctx)
  })
  disk.define('curl', async (ctx) => {
    const match = /^(?:-i )?http:\/\/127\.0\.0\.1:9292\/events\/(7|8)$/.exec(ctx.args.join(' '))
    if (!match) {
      ctx.stderr.write(
        'この章で指定できるURLは、http://127.0.0.1:9292/events/7 と http://127.0.0.1:9292/events/8 だけです。\n',
      )
      return 2
    }
    if (!process()) {
      ctx.stderr.write('curl: (7) Failed to connect to 127.0.0.1 port 9292: Connection refused\n')
      return 7
    }
    const [head, body] = match[1] === '7' ? records.ok : records.notFound
    ctx.stdout.write(
      (ctx.args.includes('-i') ? head + '\nContent-Type: text/plain; charset=utf-8\n\n' : '') + body + '\n',
    )
    return 0
  })
  const snapshot = (entry?: VisitEntry, action?: ServiceAction): VisitState => {
    const props = loaded()
    const service: ServiceState = {
      file: working(file()),
      loaded: { cwd: props.WorkingDirectory, retry: props.Restart },
      status: sys.services.get(name)?.active ?? 'inactive',
      pid: process()?.pid,
      previous,
      restarts: sys.nRestarts.get(name) ?? 0,
      action,
    }
    return {
      remote: true,
      cwd: disk.cwd,
      prompt: host.promptText(),
      hostname: host.hostname,
      user: host.user,
      service,
      entry,
    }
  }
  async function run(command: string) {
    const prompt = host.promptText()
    const { stdout, stderr, exitCode } = await host.run(command)
    return snapshot({
      prompt,
      command,
      stdout: terminalText(stdout),
      stderr: terminalText(stderr),
      code: exitCode,
      viewed: false,
    })
  }
  function change(action: ServiceAction) {
    if (action === 'fix' || action === 'retry') {
      const next =
        action === 'fix'
          ? file().replace(/^WorkingDirectory=.*$/m, 'WorkingDirectory=' + dir)
          : file().replace(/^Restart=.*$/m, 'Restart=on-failure')
      host.asRoot(() => disk.put(unitFile, next))
    } else if (process()) {
      previous = process()!.pid
      sys.remove(previous)
      log('puma.service: Main process exited, code=exited, status=1/FAILURE', 3)
      log("puma.service: Failed with result 'exit-code'.", 4)
      sys.services.set(name, { active: 'failed', since: now(), result: 'exit-code' })
      if (loaded().Restart === 'on-failure') {
        sys.skew += 3000
        const n = (sys.nRestarts.get(name) ?? 0) + 1
        sys.nRestarts.set(name, n)
        log('puma.service: Scheduled restart job, restart counter is at ' + n + '.')
        if (!chdirFailed()) startService(host, name)
      }
    }
    return snapshot(undefined, action)
  }
  // 途中の節から始めるときも同じ手順を実行し、ログと設定を同じ状態にする。
  if (checkpoint) {
    for (const step of serviceSteps.slice(0, checkpoints[checkpoint].step)) {
      if ('cmd' in step) await run(step.cmd)
      else change(step.action)
    }
  }
  return { snapshot, run, change }
}
