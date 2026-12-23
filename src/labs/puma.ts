import { LinuxRuntime } from '../linux/runtime'
import type { VisitEntry, VisitState } from './visit'
import { dir } from './deploy'
import { bind, terminalText } from './terminal'
import { config, launch, type Connection } from './pumaGuide'
import sample from '../../examples/server_records.json'
import controller from '../../examples/server_controller.rb?raw'

// ターミナルAはPumaの起動にだけ使う。ターミナルBからは、同じ仮想Linuxのプロセスを調べる。
export async function createPuma() {
  const machine = new LinuxRuntime()
  const file = dir + '/config/puma.rb'
  await machine.reset({
    hostname: 'web01',
    user: 'deploy',
    cwd: dir,
    env: { RAILS_ENV: 'staging', DB_NAME: 'events_staging' },
    files: {
      [file]: config,
      [dir + '/app/controllers/events_controller.rb']: controller,
      [dir + '/Gemfile']:
        'source "https://rubygems.org"\nruby "3.4.8"\ngem "rails", "8.1.2"\ngem "puma", "7.2.0"\n',
      [dir + '/config/routes.rb']: 'get "/events/:id", to: "events#show"\n',
    },
  })
  const disk = machine.adapter
  machine.setViewport(128, 15)
  let lastPid: number | undefined
  let log = ''
  let sent: Connection | undefined
  const history: Connection[] = []
  const current = () => machine.sys.procs.find((p) => p.pid === lastPid)
  const snapshot = (entry?: VisitEntry): VisitState => ({
    remote: true,
    user: machine.user,
    hostname: machine.hostname,
    cwd: disk.cwd,
    prompt: machine.promptText(),
    entry,
    puma: { pid: current()?.pid, lastPid, log, request: sent, history: [...history] },
  })
  function start() {
    if (!current()) {
      sent = undefined
      // PIDは教材用。仮想Linuxのプロセス一覧に登録し、ps と kill からも見えるようにする。
      let pid = lastPid ? lastPid + 37 : 4312
      while (machine.sys.procs.some((p) => p.pid === pid)) pid++
      machine.sys.spawn({ pid, command: sample.process, user: 'deploy', cwd: dir, tty: 'pts/1', stat: 'Sl+' })
      lastPid = pid
      log = 'Puma starting in single mode...\n* PID: ' + pid + '\n* ' + sample.listen
    }
    return snapshot()
  }
  bind(machine, 'bundle', () => {
    throw Error('PumaはターミナルAで起動してください。起動コマンドは ' + launch + ' です。')
  })
  // 元の ss の出力に、この章で起動したPumaの行を追加する。
  await disk.wrap('ss', async (ctx, original) => {
    const code = await original(ctx)
    const flags = ctx.args.filter((a) => a.startsWith('-')).join('')
    const proc = current()
    if (!proc || !/[la]/.test(flags) || (flags.includes('u') && !flags.includes('t'))) return code
    const who = flags.includes('p') ? ' users:(("' + sample.socket + '",pid=' + proc.pid + ',fd=6))' : ''
    const proto = flags.includes('t') && !flags.includes('u') ? '' : 'tcp '
    ctx.stdout.write(proto + 'LISTEN 0 1024 127.0.0.1:9292 0.0.0.0:*' + who + '\n')
    return code
  })
  await disk.wrap('kill', async (ctx, original) => {
    const proc = current()
    if (proc && ctx.args.includes(String(proc.pid)) && !/^(?:(?:-TERM|-15) )?\d+$/.test(ctx.args.join(' '))) {
      ctx.stderr.write('この章でPumaに送れるシグナルは TERM だけです。\n')
      return 1
    }
    const code = await original(ctx)
    if (proc && !current()) log += '\n- ' + sample.stop
    return code
  })
  // 指定できるURLは教材で使う2つのポートに限り、外部とは通信しない。
  disk.define('curl', async (ctx) => {
    const match = /^(?:http:\/\/)?127\.0\.0\.1:(929[23])\/events\/(7|8)$/.exec(ctx.args.at(-1) ?? '')
    const flags = ctx.args.slice(0, -1)
    if (!match || flags.some((x) => x !== '-i' && x !== '-s')) {
      ctx.stderr.write('この章で指定できるのは、127.0.0.1 の9292番と9293番のポート、イベント7と8だけです。\n')
      return 2
    }
    const port = Number(match[1])
    const event = match[2]
    sent = { port, event, pid: current()?.pid }
    history.push(sent)
    if (history.length > 5) history.shift()
    if (port !== 9292 || !current()) {
      if (!flags.includes('-s'))
        ctx.stderr.write('curl: (7) Failed to connect to 127.0.0.1 port ' + port + ': Connection refused\n')
      return 7
    }
    const [head, body] = event === '7' ? sample.ok : sample.notFound
    sent.status = event === '7' ? 200 : 404
    ctx.stdout.write(
      (flags.includes('-i') ? head + '\nContent-Type: text/plain; charset=utf-8\n\n' : '') + body + '\n',
    )
    return 0
  })
  async function run(command: string) {
    const prompt = machine.promptText()
    sent = undefined
    const { stdout, stderr, exitCode } = await machine.run(command)
    return snapshot({
      prompt,
      command,
      stdout: terminalText(stdout),
      stderr: terminalText(stderr),
      code: exitCode,
      viewed: false,
    })
  }
  return { snapshot, start, run }
}
