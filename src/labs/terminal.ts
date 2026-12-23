import { LinuxRuntime } from '../linux/runtime'
import type { CommandContext } from '../linux/lifoAdapter'
import {
  initial,
  switchLink,
  restart,
  live,
  listener,
  response,
  advanceTime,
  dir,
  check,
  type Job,
  type Scenario,
  type DeployState,
  type Host,
} from './deploy'

export interface Snapshot {
  state: DeployState
  prompts: Record<Host, string>
  entry?: { line: string; output: string; failed: boolean }
}

type Handler = (args: string[], ctx: CommandContext) => string

export function terminalText(s: string) {
  return (
    s
      // oxlint-disable-next-line no-control-regex -- 色とカーソル位置を指定する制御文字は表示しない
      .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
      .replaceAll('\r', '')
      .trimEnd()
      .slice(-12000)
  )
}

export function bind(machine: LinuxRuntime, name: string, run: Handler) {
  const path = '/usr/bin/' + name
  machine.adapter.define(name, async (ctx) => {
    try {
      const message = run(ctx.args, ctx)
      if (message) ctx.stdout.write(message + '\n')
      return 0
    } catch (error) {
      ctx.stderr.write((error as Error).message + '\n')
      return 1
    }
  })
  if (!machine.adapter.meta(path)) {
    machine.adapter.put(path, '\x7fELF\nCOMMAND ' + name + '\n')
    machine.adapter.setMeta(path, { mode: 0o755 })
  }
}

export async function createLab(scenario: Scenario) {
  const state = initial(scenario)
  const local = new LinuxRuntime()
  const server = new LinuxRuntime()
  const config =
    'workers 2\ndirectory "/srv/events/current"\nbind "tcp://127.0.0.1:9292"\n' +
    'state_path "/srv/events/shared/puma.state"\nactivate_control_app "unix:///srv/events/shared/control.sock"\n' +
    (scenario === 'preload' ? 'preload_app!\n' : 'preload_app! false\nprune_bundler\n')
  const nginx = 'server {\n  listen 80;\n  location / { proxy_pass http://127.0.0.1:9292; }\n}\n'
  const app = dir + '/current'
  const target = () => dir + '/releases/' + state.current
  await local.reset({
    user: 'dev',
    hostname: 'laptop',
    cwd: '/home/dev/events',
    files: {
      '/home/dev/events/Capfile': 'require "capistrano/setup"\nrequire "capistrano/deploy"\n',
      '/home/dev/events/config/deploy.rb': 'set :deploy_to, "/srv/events"\n',
    },
  })
  const gemfile = 'source "https://rubygems.org"\ngem "rails"\ngem "puma"\n'
  await server.reset({
    user: 'deploy',
    hostname: 'web01',
    cwd: dir,
    env: { BUNDLE_GEMFILE: app + '/Gemfile' },
    packages: ['nginx'],
    files: {
      [dir + '/releases/v1/Gemfile']: gemfile,
      [dir + '/releases/v1/REVISION']: 'v1\n',
      [dir + '/releases/v1/config/puma.rb']: config,
      [dir + '/shared/puma.state']: '---\npid: 4100\ncontrol_url: unix:///srv/events/shared/control.sock\n',
      '/etc/nginx/conf.d/events.conf': nginx,
      '/etc/systemd/system/puma.service':
        '[Service]\nUser=deploy\nWorkingDirectory=/srv/events/current\nExecStart=/usr/bin/env bundle exec puma -C config/puma.rb\n',
    },
  })
  const disk = server.adapter
  disk.symlink(target(), app)
  const cap: Handler = (args, ctx) => {
    if (ctx.cwd !== '/home/dev/events') throw Error('Capfile がある ~/events で実行してください。')
    if (args[0] !== 'staging' || args.length !== 2 || !['deploy', 'deploy:rollback'].includes(args[1])) {
      throw Error('この演習のデプロイ先は staging だけです。deploy か deploy:rollback を指定してください。')
    }
    switchLink(state, args[1] === 'deploy' ? 'v2' : 'v1')
    if (state.current === 'v2') {
      disk.put(target() + '/REVISION', 'v2\n')
      disk.put(target() + '/Gemfile', gemfile)
      disk.put(target() + '/config/puma.rb', config)
    }
    disk.removeFile(app)
    disk.symlink(target(), app)
    return (
      'deploy@web01  ' +
      args[1] +
      '\ncurrent -> ' +
      target() +
      '\nPumaは再起動していません。別のコマンドで再起動してください。'
    )
  }
  const puma: Handler = (args) => {
    const verb = args.at(-1)
    if (
      args.length !== 1 &&
      !(
        args.length === 3 &&
        args[0] === '-S' &&
        [dir + '/shared/puma.state', 'shared/puma.state'].includes(args[1])
      )
    )
      throw Error('stateファイルを -S /srv/events/shared/puma.state で指定してください。')
    if (!state.master) throw Error('Pumaに接続できません。systemctl status puma.service で確認してください。')
    if (verb === 'stats') {
      const active = live(state)
      return JSON.stringify(
        {
          workers: 2,
          phase: state.phase,
          booted_workers: active.length,
          old_workers: active.filter((w) => w.phase !== state.phase).length,
          worker_status: active.map(({ pid, phase }) => ({ pid, phase, booted: true })),
        },
        null,
        2,
      )
    }
    if (verb !== 'restart' && verb !== 'phased-restart')
      throw Error('pumactl には stats、restart、phased-restart のいずれかを指定してください。')
    restart(state, verb === 'restart' ? 'hot' : 'phased')
    return 'Command ' + verb + ' sent success'
  }
  function bundle(host: Host): Handler {
    return ([action, tool, ...args], ctx) => {
      if (action !== 'exec') throw Error('bundle exec の後にコマンドを指定してください。')
      if (host === 'local' && tool === 'cap') return cap(args, ctx)
      if (host === 'staging' && tool === 'pumactl') return puma(args, ctx)
      throw Error('cap はローカルで、pumactl はデプロイ先で実行してください。')
    }
  }
  bind(local, 'bundle', bundle('local'))
  bind(local, 'cap', cap)
  bind(server, 'bundle', bundle('staging'))
  bind(server, 'pumactl', puma)
  bind(server, 'systemctl', ([verb, service]) => {
    if (!['puma', 'puma.service'].includes(service)) throw Error('ここでは puma.service を指定してください。')
    if (verb === 'restart') {
      if (server.effectiveUser !== 'root') throw Error('管理者権限が必要です。sudo を付けてください。')
      restart(state, 'systemd')
      return ''
    }
    if (verb !== 'status') throw Error('status または restart を指定してください。')
    const status = state.master ? 'active (running)' : state.failed ? 'failed' : 'activating'
    return 'puma.service - Events Puma\nActive: ' + status + '\nMain PID: ' + (state.master ?? '-')
  })
  bind(server, 'journalctl', (args) => {
    if (!args.some((a) => a === 'puma' || a === 'puma.service'))
      throw Error('この演習では journalctl -u puma.service を使ってください。')
    return state.journal.join('\n')
  })
  bind(server, 'nginx', (args) => {
    if (server.effectiveUser !== 'root') throw Error('sudo を付けて実行してください。')
    if (disk.peek('/etc/nginx/conf.d/events.conf') !== nginx)
      throw Error(
        'この演習では、変更したNginxの設定は検査できません。「最初に戻す」を押すと、元の設定で試せます。',
      )
    if (args.join(' ') === '-s reload') return 'nginx: signal process started'
    if (!['-t', '-T'].includes(args[0]))
      throw Error('この演習で使える nginx のオプションは -t、-T、-s reload だけです。')
    return (
      (args[0] === '-T' ? nginx : '') + 'nginx: configuration file /etc/nginx/nginx.conf test is successful'
    )
  })
  bind(server, 'curl', (args) => {
    if (!args.some((x) => /^(?:http:\/\/)?(?:localhost|127\.0\.0\.1)\/events\/7$/.test(x)))
      throw Error('この演習で開けるURLは http://localhost/events/7 だけです。')
    if (
      args.some((arg) => arg.startsWith('-') && !['-i', '-s', '--max-time'].includes(arg)) ||
      (args.includes('--max-time') && args[args.indexOf('--max-time') + 1] !== '1')
    )
      throw Error('この演習では curl -i --max-time 1 http://localhost/events/7 を使ってください。')
    const r = response(state)
    if (!r.status) throw Error('curl: (28) Operation timed out after 1000 milliseconds')
    if (r.status === 502) return 'HTTP/1.1 502 Bad Gateway\nServer: nginx'
    if (
      !state.active &&
      !state.failed &&
      !state.needsRestart &&
      live(state).every((w) => w.version === state.current)
    )
      state.verified = true
    return 'HTTP/1.1 200 OK\nX-Events-Release: ' + r.version + '\n\n夜の天体観測会'
  })
  const ps = await disk.resolve('ps')
  disk.define('ps', async (ctx) => {
    if (ps) await ps(ctx)
    if (state.master)
      ctx.stdout.write(
        'deploy ' +
          state.master +
          ' puma master\n' +
          live(state)
            .map((w) => 'deploy ' + w.pid + ' puma worker ' + w.version + '\n')
            .join(''),
      )
    return 0
  })
  const ss = await disk.resolve('ss')
  disk.define('ss', async (ctx) => {
    if (ss) await ss(ctx)
    if (listener(state)) ctx.stdout.write('LISTEN 0 1024 127.0.0.1:9292 0.0.0.0:*\n')
    return 0
  })

  function snapshot(entry?: Snapshot['entry']): Snapshot {
    return {
      state: structuredClone(state),
      prompts: { local: local.promptText(), staging: server.promptText() },
      entry,
    }
  }
  async function run(job: Job) {
    if ('tick' in job) {
      advanceTime(state)
      disk.put(
        dir + '/shared/puma.state',
        '---\npid: ' + (state.master ?? 'null') + '\ncontrol_url: unix:///srv/events/shared/control.sock\n',
      )
      return snapshot({ line: '時間を進める', output: state.journal.at(-1)!, failed: state.failed })
    }
    const machine = job.host === 'local' ? local : server
    const line = machine.promptText() + job.command
    const { stdout, stderr, exitCode } = await machine.execute(job.command)
    if (!exitCode && job.host === 'staging' && job.command === check) state.inspected = true
    const output = terminalText(stdout + stderr)
    return snapshot({ line, output, failed: exitCode !== 0 })
  }
  return { snapshot, run }
}
