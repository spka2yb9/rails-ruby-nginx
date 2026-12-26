import records from '../../../examples/deploy_gems/records.json'
import type { Span, SpanRow } from '../../chapters/waiting/parts'

export const gemsData = records

export const setups = [
  { value: 'restart', label: 'デフォルト' },
  { value: 'preload', label: 'deploy.rb だけ変更' },
  { value: 'phased', label: 'puma.rb も変更' },
  { value: 'wait', label: '待つタスクも追加' },
  { value: 'socket', label: 'ソケットユニット' },
] as const
export type Setup = (typeof setups)[number]['value']

export const apps = [
  { value: 'starts', label: '起動する' },
  { value: 'fails', label: '起動に失敗する' },
] as const
export type App = (typeof apps)[number]['value']

/** deploy.rb だけを変えた設定では、起動するバージョンだけを記録した。 */
export const appsOf = (setup: Setup) => (setup === 'preload' ? apps.slice(0, 1) : [...apps])

const scenes = {
  restart: { starts: 'restart', fails: 'restart_broken' },
  preload: { starts: 'phased_preload', fails: 'phased_preload' },
  phased: { starts: 'phased', fails: 'phased_broken' },
  wait: { starts: 'phased_wait', fails: 'phased_wait_broken' },
  socket: { starts: 'socket', fails: 'socket_broken' },
} as const

interface Reply {
  from: number
  status: string
  version: string
  wait: number
  /** 2秒以上待った区間で、最初のレスポンスが届いた時刻 */
  answered?: number
}
const pumaStates: Record<string, string> = { active: '動作中', reloading: '再起動の途中', activating: '起動に失敗し、やり直している' }

/** 再起動のタスクが始まった時刻を0秒として、募集ページのレスポンスとデプロイのタスクを同じ目盛りに並べる。 */
export function deployWith(setup: Setup, app: App) {
  const run = records.scenes[scenes[setup][app]]
  const fresh = run.now.current
  const end = Math.max(12, Math.ceil(run.finish))
  const version = (r: Reply) => (r.version === fresh ? '新しいバージョン' : '前のバージョン')
  const replies: Reply[] = run.requests
  const page: Span[] = []
  let at = 0
  replies.forEach((r, i) => {
    const next = replies[i + 1]?.from ?? end
    if (next <= at) return
    if (r.status !== '200')
      page.push({ name: r.wait > 2 ? `${Math.floor(r.wait)}秒待って${r.status}` : r.status, from: at, to: Math.min(next, end), tone: 4 })
    else if (r.answered) page.push({ name: '表示を待つ', from: at, to: (at = r.answered), tone: 2 })
    else page.push({ name: version(r), from: at, to: Math.min(next, end), tone: r.version === fresh ? 1 : 3 })
    at = Math.max(at, Math.min(next, end))
  })
  const tasks = run.tasks
    .filter((t) => t.at >= 0 && /^(puma|sidekiq):/.test(t.task))
    .map((t): Span => ({ name: t.task, from: t.at, to: Math.round((t.at + t.seconds) * 100) / 100, tone: t.task.startsWith('puma') ? 0 : 5 }))
  const rows: SpanRow[] = [
    { name: '募集ページ', spans: page },
    { name: 'デプロイ', spans: tasks },
  ]
  const last = replies[replies.length - 1]
  return {
    rows,
    end,
    finish: run.finish,
    /** エラーが続いた秒数と、一番長く待った秒数 */
    failed: page.filter((s) => s.tone === 4).reduce((n, s) => n + s.to - s.from, 0),
    longest: Math.max(...replies.map((r) => r.wait)),
    after: [
      run.exit ? '失敗' : '成功',
      pumaStates[run.now.puma],
      last.status === '200' ? version(last) : last.status,
    ],
  }
}
export const seconds = (n: number) => n.toFixed(1) + '秒'

export const noteOf = (setup: Setup, app: App) => {
  const got = deployWith(setup, app)
  return {
    restart: {
      starts: `募集ページは${seconds(got.failed)}の間、502を返しました。`,
      fails: '前のバージョンのPumaも停止しているので、ロールバックするまで502が続きます。',
    },
    preload: { starts: '前のバージョンを表示した後、502に変わりました。', fails: '' },
    phased: {
      starts: '502はありません。ただし、デプロイはPumaの再起動の途中で終わりました。',
      fails: '前のバージョンが表示され続けます。デプロイが失敗したのは、Sidekiqも起動できなかったからです。',
    },
    wait: {
      starts: '502はなく、再起動の完了を確認してからデプロイが終わりました。',
      fails: '前のバージョンが表示され続けます。Pumaの再起動が完了しないので、デプロイは失敗しました。',
    },
    socket: {
      starts: `502はありません。再起動の間に開いた人は、最長で${seconds(got.longest)}待ちました。`,
      fails: `募集ページを開いた人は、${Math.floor(got.longest)}秒待ってから504を受け取りました。`,
    },
  }[setup][app]
}

/** --dry-run で表示されたタスクのうち、gemが追加したものと current の切り替え。 */
const commands: Record<string, [gem: string, command: string]> = {
  'sidekiq:quiet': ['capistrano-sidekiq', 'SidekiqにTSTPを送る'],
  'bundler:install': ['capistrano-bundler', 'gemをインストールする'],
  'deploy:assets:precompile': ['capistrano-rails', 'アセットをプリコンパイルする'],
  'deploy:migrating': ['capistrano-rails', 'マイグレーションを実行する'],
  'sidekiq:stop': ['capistrano-sidekiq', 'Sidekiqを停止する'],
  'deploy:symlink:release': ['Capistrano', 'current を切り替える'],
  'puma:restart': ['capistrano3-puma', 'Pumaを停止して起動する'],
  'sidekiq:start': ['capistrano-sidekiq', 'Sidekiqを起動する'],
}
export const plannedRows = records.dry_run.filter((t) => t in commands).map((t) => [t, ...commands[t]])
/** systemctl reload が、ワーカーの入れ替えが終わるまで待った回数 */
export const waited = records.reloads.filter((r) => r.returned > 1)
