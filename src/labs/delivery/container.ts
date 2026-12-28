import records from '../../../examples/container/records.json'
import timing from '../../../examples/container/timing.json'
import type { Beat } from '../../components/Lab'

export const containerData = records
export const containerTiming = timing

/* Dockerfileの書き方と、変更したもの。行ごとに、前の結果を使ったかを記録した */
export const files = [
  { value: 'all_first', label: '全部を先にコピー' },
  { value: 'gems_first', label: 'gemの一覧を先にコピー' },
  { value: 'two_stages', label: 'ビルド用と実行用に分ける' },
] as const
export const edits = [
  { value: 'none', label: '変更なし' },
  { value: 'view', label: '画面の文言' },
  { value: 'gem', label: 'gemを1つ追加' },
] as const
export type File = (typeof files)[number]['value']
export type Edit = (typeof edits)[number]['value']
const stages: Record<string, string> = { base: '共通', build: 'ビルド用', final: '実行用' }
export const layerRows = (file: File, edit: Edit) =>
  records.cache[`${file}.${edit}`].map(({ stage, line, cached }, i) => ({
    stage: stage ? stages[stage] : undefined,
    line: line.replace(/^(RUN apt-get update && apt-get install).*/, '$1 …'),
    cached,
    seconds: timing.builds[`${file}.${edit}`][i],
  }))
const sum = (parts: Record<string, number>) => Object.values(parts).reduce((n, v) => n + v, 0)
export const sizeOf = (file: File) => sum(file === 'two_stages' ? records.size.two : records.size.one)
export function describeBuild(file: File, edit: Edit) {
  const ran = layerRows(file, edit).filter((r) => !r.cached)
  const seconds = ran.reduce((n, r) => n + r.seconds, 0)
  if (!ran.length) return `どの行も実行せず、前の結果を使いました。イメージは${sizeOf(file)}MBです。`
  const gems = ran.some((r) => r.line.includes('bundle install'))
  return [
    `${ran.length}行を実行し、${seconds ? `${seconds}秒かかりました` : '1秒未満で終わりました'}。`,
    gems ? 'bundle installも実行しています。' : 'bundle installは実行していません。',
    edit === 'gem' ? '同じgemでも、インストールにかかる秒数は毎回変わります。' : '',
    `イメージは${sizeOf(file)}MBです。`,
  ].join('')
}

/* 処理に5秒かかるリクエストを、docker stop の1秒前と8秒後に送った */
export const starts = [
  { value: 'script', label: 'スクリプト' },
  { value: 'script_exec', label: 'スクリプト（exec）' },
  { value: 'exec_form', label: 'CMDに配列' },
  { value: 'shell_form', label: 'CMDに文字列' },
] as const
export type Start = (typeof starts)[number]['value']
export const killed = (start: Start) => records.signals[start].code === 137
export function stopBeats(start: Start): Beat[] {
  const { first, before, after, code } = records.signals[start]
  const open = 'GET /events/7/roster'
  const [done] = before.split(' ')
  const [, error] = after.split(' ')
  return killed(start)
    ? [
        { lane: 0, code: open, text: '名簿を開いた。作成に5秒かかる' },
        { lane: 1, code: 'docker stop', text: '1秒後に、PID 1へSIGTERMを送った' },
        { lane: 2, code: first, text: 'SIGTERMをPumaに伝えない', state: 'quiet' },
        { lane: 0, code: done, text: '名簿が届いた' },
        { lane: 0, code: open, text: '停止を始めた8秒後に、別の人が名簿を開いた。Pumaが受け付けた' },
        { lane: 1, code: 'SIGKILL', text: `10秒後に強制終了。終了コードは${code}`, state: 'refused' },
        { lane: 0, code: `curl: (${error})`, text: '名簿が届く前に、接続が切れた', state: 'refused' },
      ]
    : [
        { lane: 0, code: open, text: '名簿を開いた。作成に5秒かかる' },
        { lane: 1, code: 'docker stop', text: '1秒後に、PID 1へSIGTERMを送った' },
        { lane: 2, code: first, text: '新しい接続の受け付けをやめた' },
        { lane: 0, code: done, text: '処理中だった名簿が届いた' },
        { lane: 2, text: `処理中のリクエストがなくなり、終了した。終了コードは${code}` },
        { lane: 0, code: `curl: (${error})`, text: '停止を始めた8秒後に、別の人が名簿を開いた。もう接続できない', state: 'quiet' },
      ]
}
export const describeStop = (start: Start) =>
  killed(start)
    ? `停止に${timing.stops[start].toFixed(1)}秒かかり、途中で受け付けたリクエストが失敗しました。`
    : `${timing.stops[start].toFixed(1)}秒で止まり、処理中のリクエストは最後まで終わりました。`

/* 設定、ログ、ファイル */
export const checks = [
  { value: 'photo', label: 'アップロードした写真' },
  { value: 'logs', label: 'ログ' },
  { value: 'token', label: 'ビルドで使うトークン' },
  { value: 'user', label: 'ユーザーとアドレス' },
] as const
export const states = [
  { value: 'before', label: '直す前' },
  { value: 'after', label: '直した後' },
] as const
export type CheckItem = (typeof checks)[number]['value']
export type State = (typeof states)[number]['value']

export function stateRows(item: CheckItem, state: State): string[][] {
  const { photo, logs, user, bind } = records.web
  const before = state === 'before'
  if (item === 'photo') {
    const [created, shown, replaced, other] = before ? photo.upload : photo.volume
    return [
      ['写真をアップロードする', created],
      ['募集ページの写真を開く', shown],
      ['同じサーバーで新しいコンテナに入れ替え、写真を開く', replaced],
      ...(other ? [['別のサーバーで起動したコンテナの写真を開く', other]] : []),
    ]
  }
  if (item === 'logs')
    return before
      ? [
          ['募集ページを開いた後、docker logsで探す', `${logs.file.docker_logs.length}行`],
          ['コンテナの中のlog/production.logで探す', `${logs.file.in_file.length}行`],
          ['新しいコンテナに入れ替え、log/production.logで探す', `${logs.file.after_replace.length}行`],
        ]
      : logs.stdout.docker_logs.map((line, i) => [i ? '' : '募集ページを開いた後、docker logsで探す', line])
  if (item === 'token')
    return before
      ? [['docker historyでbundle installの行を調べる', records.secrets.arg.replace(/ # buildkit$/, '')]]
      : [['docker historyでbundle installの行を調べる', records.secrets.secret.replace(/ # buildkit$/, '')]]
  const who = before ? user.root : user.rails
  const wrote = (v: string) => (v === 'written' ? '書き込めた' : '拒否された')
  return [
    ['コンテナの中のユーザー', who.user],
    ['アプリのファイルを追加する', wrote(who.app)],
    ['/usr/local/bin に実行ファイルを追加する', wrote(who.system)],
    ['待ち受けるアドレス', before ? '127.0.0.1:9292' : '0.0.0.0:9292'],
    ['サーバーから /up を開く', (before ? bind.local : bind.all) === '200' ? '200' : '接続できない'],
  ]
}

const summaries: Record<CheckItem, Record<State, string>> = {
  photo: {
    before: 'コンテナを入れ替えると、写真が404になりました。',
    after: '同じサーバーなら、入れ替えた後も写真が残ります。別のサーバーでは404です。',
  },
  logs: {
    before: 'docker logsには1行も出力されず、入れ替えるとファイルのログも消えました。',
    after: 'docker logsでリクエストのログを読めます。',
  },
  token: {
    before: 'ビルドで渡したトークンがイメージの履歴に残りました。',
    after: 'イメージの履歴に残るのはファイルの場所だけです。',
  },
  user: {
    before: 'rootで動くので、どこにでも書き込めます。サーバーからは接続できません。',
    after: '/usr/local/bin への書き込みは拒否され、サーバーから接続できます。',
  },
}
export const describeState = (item: CheckItem, state: State) => summaries[item][state]

/* 3つのコンテナを同時に起動した */
export const places = [
  { value: 'each', label: 'コンテナを起動するたび' },
  { value: 'once', label: '入れ替える前に1回' },
] as const
export type Place = (typeof places)[number]['value']
const migrated = (place: Place) => (place === 'each' ? records.migrate_each : records.migrate_once)
export const readyCount = (place: Place) => migrated(place).filter((c) => c.ready === '200').length
export const describeMigrate = (place: Place) =>
  readyCount(place) === 3
    ? '3つのコンテナがすべて、リクエストを処理できます。'
    : `リクエストを処理できるコンテナは${readyCount(place)}つだけです。残りは起動に失敗しました。`
export function migrateBeats(place: Place): Beat[] {
  const command = 'bin/rails db:migrate'
  const started: Beat = { lane: 0, code: 'docker run', text: '3つを同時に起動した' }
  if (place === 'once')
    return [
      { lane: 0, code: command, text: '新しいイメージで1回だけ実行した。カラムの追加が終わった' },
      started,
      ...migrated(place).map(({ ready }, i) => ({ lane: i + 1, code: `GET /ready → ${ready}`, text: 'Pumaが起動した' })),
    ]
  const [first, ...rest] = migrated(place)
  return [
    started,
    { lane: 1, code: command, text: 'ロックを取得し、カラムを追加し始めた' },
    ...rest.map(({ code }, i) => ({
      lane: i + 2,
      code: command,
      text: `ロックを取得できず、終了コード${code}で止まった`,
      state: 'refused' as const,
    })),
    { lane: 1, code: `GET /ready → ${first.ready}`, text: 'カラムの追加が終わり、Pumaが起動した' },
  ]
}

/* 移行で変わる作業。教材で用意した架空の事例 */
export const troubles = [
  { value: 'server', label: 'サーバーの追加' },
  { value: 'os', label: 'OSとRubyの更新' },
  { value: 'peak', label: 'アクセスの急増' },
  { value: 'deploy', label: 'デプロイの失敗' },
] as const
export const ways = [
  { value: 'kamal', label: 'Kamal＋EC2' },
  { value: 'ecs', label: 'ECS＋Fargate' },
] as const
export type Trouble = (typeof troubles)[number]['value']
export type Way = (typeof ways)[number]['value']
type Change = '減る' | '残る' | '増える'
type Work = { name: string; now: string; kamal: [Change, string]; ecs: [Change, string] }
const both = (change: Change, text: string) => ({ kamal: [change, text], ecs: [change, text] }) satisfies Pick<Work, Way>
const works: Record<Trouble, Work[]> = {
  server: [
    { name: 'Rubyとライブラリの準備', now: '1台ごとに手順書を見て行う。半日かかる', ...both('減る', 'イメージに入っている') },
    {
      name: 'サーバーの作成',
      now: 'EC2を作り、ユーザーとSSHを設定する',
      kamal: ['残る', '同じ。DockerはKamalが入れる'],
      ecs: ['減る', '動かすコンテナの数を増やす'],
    },
    {
      name: 'ロードバランサーへの登録',
      now: '担当者が登録し、/readyを確認する',
      kamal: ['残る', '同じ'],
      ecs: ['減る', '自動で登録と解除が行われる'],
    },
    { name: 'イメージの作成と保存', now: 'なし', ...both('増える', 'CIで作り、レジストリに送る') },
  ],
  os: [
    {
      name: 'サーバーのOSの更新',
      now: '1台ずつ転送先から外し、更新して再起動する',
      kamal: ['残る', '同じ'],
      ecs: ['減る', 'AWSが行う'],
    },
    { name: 'Rubyの更新', now: '全部のサーバーに新しいRubyを入れる', ...both('減る', 'DockerfileのFROMを変え、CIでテストする') },
    {
      name: 'イメージの中のライブラリの更新',
      now: 'なし。OSの更新に含まれる',
      ...both('増える', '定期的にイメージを作り直し、デプロイする'),
    },
  ],
  peak: [
    {
      name: '台数を増やす',
      now: '前日までにサーバーを追加する',
      kamal: ['残る', '同じ'],
      ecs: ['減る', 'CPUの使用率などの条件で、自動で増やせる'],
    },
    {
      name: '受付開始の時刻に合わせた準備',
      now: '前日までに追加しておく',
      kamal: ['残る', '同じ'],
      ecs: ['残る', '増えるまでに数分かかるので、前もって増やす'],
    },
    { name: 'DBに集中する処理の対策', now: 'SQLとインデックスを直す', ...both('残る', '同じ') },
  ],
  deploy: [
    { name: 'gemのインストールの失敗', now: '本番のサーバーで失敗する', ...both('減る', 'CIでイメージを作るときに分かる') },
    {
      name: '途中で止まったときの復旧',
      now: 'サーバーごとのバージョンを調べて、そろえる',
      kamal: ['残る', '同じ。戻すときは前のイメージを起動する'],
      ecs: ['減る', '起動の失敗を検知し、前のバージョンに戻せる'],
    },
    { name: '新旧のバージョンが同じDBを使う間の対応', now: 'マイグレーションを分ける', ...both('残る', '同じ') },
    { name: '誤った内容のメールへの対応', now: '対象を調べて、訂正を送る', ...both('残る', '同じ') },
  ],
}
export const workRows = (trouble: Trouble, way: Way) =>
  works[trouble].map(({ name, now, ...after }) => ({ name, now, change: after[way][0], after: after[way][1] }))
export function describeWork(trouble: Trouble, way: Way) {
  const count = (change: Change) => workRows(trouble, way).filter((r) => r.change === change).length
  const all = ['減る', '残る', '増える'] as const
  const none = all.filter((change) => !count(change))
  return (
    all.flatMap((change) => (count(change) ? [`${change}作業は${count(change)}つ`] : [])).join('、') +
    'です。' +
    (none.length ? `${none.map((change) => change + '作業').join('と')}はありません。` : '')
  )
}
