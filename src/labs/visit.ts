import { LinuxRuntime } from '../linux/runtime'
import { bind, terminalText } from './terminal'
import { dir } from './deploy'
import type { PumaStatus } from './pumaGuide'
import type { ServiceState, ServiceAction, ServicePoint } from './serviceGuide'
import records from '../../examples/member_records.json'

// ステータスコードは第13章の実行記録から取る。時刻、リクエストID、行の順番は教材用の例。
function rosterStatus(role: string) {
  return records.access.find((row) => row.role === role)!.status[1]
}

export const stagingLog =
  [
    '17:57:03 [r67] Started GET /events/7/roster',
    '17:57:03 [r67] Completed ' + rosterStatus('host') + ' OK',
    '17:57:21 [r68] Started GET /events/7/roster',
    '17:57:21 [r68] Completed ' + rosterStatus('guest') + ' Unauthorized',
    '17:58:06 [r69] Started GET /reservations/1',
    '17:58:06 [r69] Completed 200 OK',
    '17:58:12 [r70] Started GET /reservations/2',
    '17:58:12 [r70] Completed 200 OK',
    '17:59:01 [r71] Started GET /reservations/1',
    '17:59:01 [r72] Started GET /events/7/roster',
    '17:59:01 [r71] Completed 200 OK',
    '17:59:01 [r72] Completed ' + rosterStatus('other') + ' Not Found',
    '17:59:02 [r73] Started GET /events/7/roster',
    '17:59:02 [r73] Completed ' + rosterStatus('host') + ' OK',
  ].join('\n') + '\n'

export type TerminalMode = 'visit' | 'puma' | 'service'
export type VisitJob =
  | { visit: 'start'; mode: TerminalMode; checkpoint?: ServicePoint }
  | { visit: 'change'; action: ServiceAction }
  | { visit: 'launch' }
  | { visit: 'run'; command: string }
  | { visit: 'key'; key: string }
interface Pipe {
  from: string
  to: string
  output: string
}
export type VisitEntry = {
  prompt: string
  command: string
  stdout: string
  stderr: string
  code: number
  viewed: boolean
  pipe?: Pipe
}
export type VisitState = {
  service?: ServiceState
  puma?: PumaStatus
  remote: boolean
  user: string
  hostname: string
  cwd: string
  prompt: string
  entry?: VisitEntry
}
export type VisitMessage = VisitState | { page: string } | { error: string }

export async function createVisit(onPage: (page: string) => void) {
  const local = new LinuxRuntime()
  const remote = new LinuxRuntime()
  await local.reset({
    user: 'dev',
    hostname: 'laptop',
    cwd: '/home/dev/events',
    files: {
      '/home/dev/events/Gemfile': 'source "https://rubygems.org"\ngem "rails"\n',
      '/home/dev/events/log/development.log': '[local] GET /events/7\n[local] Completed 200 OK\n',
    },
  })
  await remote.reset({
    user: 'deploy',
    hostname: 'web01',
    files: {
      [dir + '/Gemfile']: 'source "https://rubygems.org"\ngem "rails"\ngem "puma"\n',
      [dir + '/config/routes.rb']: 'get "/events/:event_id/roster", to: "reservations#roster"\n',
      [dir + '/log/staging.log']: stagingLog,
      [dir + '/log/maintenance.log']: 'Maintenance window closed.\n',
    },
    dirs: [dir + '/app/controllers'],
  })
  for (const path of [
    '',
    '/log',
    '/app',
    '/app/controllers',
    '/config',
    '/Gemfile',
    '/log/staging.log',
    '/config/routes.rb',
  ]) {
    const mode = remote.adapter.meta(dir + path)?.type === 'directory' ? 0o750 : 0o640
    remote.adapter.setMeta(dir + path, { owner: 'deploy', group: 'deploy', mode })
  }
  remote.adapter.setMeta(dir + '/log/maintenance.log', { owner: 'root', group: 'root', mode: 0o600 })
  let machine = local
  // コマンドを再実行せず、2つのコマンドの間に流れた標準出力だけをコピーする。
  let pipe: Pipe | undefined
  for (const name of ['tail', 'grep']) {
    const original = await remote.adapter.resolve(name)
    if (!original) throw Error(name + ' コマンドがありません。')
    remote.adapter.define(name, async (ctx) => {
      const capture = pipe
      if (!capture?.from.startsWith(name + ' ')) return original(ctx)
      const copy = Object.create(ctx) as typeof ctx
      copy.stdout = {
        write(chunk) {
          capture.output = (capture.output + chunk).slice(-12000)
          ctx.stdout.write(chunk)
        },
      }
      return original(copy)
    })
  }
  for (const rt of [local, remote]) rt.setViewport(80, 7)
  // SSHの認証は済んでいる前提。ファイルもシェルの状態も、2台のマシンで共有しない。
  bind(local, 'ssh', (args) => {
    if (args.length !== 1 || args[0] !== 'deploy@web01')
      throw Error('この教材で接続できるのは deploy@web01 だけです。')
    machine = remote
    return 'Connected to web01.'
  })
  bind(remote, 'ssh', () => {
    throw Error('すでに web01 に接続しています。ローカルに戻るには exit を実行してください。')
  })
  remote.onLogout = () => {
    machine = local
    remote.relogin()
    return { stdout: 'logout\nConnection to web01 closed.\n', stderr: '', exitCode: 0 }
  }
  const snapshot = (entry?: VisitEntry): VisitState => ({
    remote: machine === remote,
    user: machine.user,
    hostname: machine.hostname,
    cwd: machine.adapter.cwd,
    prompt: machine.promptText(),
    entry,
  })
  async function run(command: string) {
    const prompt = machine.promptText()
    const match =
      /^(tail -n \d+ log\/staging\.log|grep -F '\[r\d+\]' log\/staging\.log)\s*\|\s*(grep -F '\[r\d+\]'|tail -n \d+)$/.exec(
        command.trim(),
      )
    pipe =
      machine === remote && match && match[1].split(' ')[0] !== match[2].split(' ')[0]
        ? { from: match[1], to: match[2], output: '' }
        : undefined
    let viewed = false
    // less の表示とキー操作は LinuxRuntime の execute が処理する。ほかのコマンドは、キー入力を待たない run で実行する。
    const result = /^less\s+[\w./~-]+$/.test(command.trim())
      ? await machine.execute(command, {
          onStdout: (chunk) => {
            if (chunk.startsWith('\x1b[H')) {
              viewed = true
              onPage(terminalText(chunk))
            }
          },
        })
      : await machine.run(command)
    const observed = pipe ? { ...pipe, output: terminalText(pipe.output) } : undefined
    pipe = undefined
    return snapshot({
      prompt,
      command,
      stdout: viewed ? '' : terminalText(result.stdout),
      stderr: terminalText(result.stderr),
      code: result.exitCode,
      viewed,
      pipe: observed,
    })
  }
  function key(input: string) {
    if (machine.acceptsInput()) machine.pushInput(input)
  }
  return { snapshot, run, key }
}
