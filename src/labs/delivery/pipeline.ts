import records from '../../../examples/pipeline/records.json'
import type { BarRow, Beat } from '../../components/Lab'

export const pipelineData = records

/* 手順書の自動化。手順書と5回のデプロイの記録は、教材で用意した架空のもの */
type Owner = 'human' | 'check' | 'staging' | 'production'
export const runbook: [text: string, owner: Owner][] = [
  ['変更の一覧と、レビューの承認を確認する', 'human'],
  ['RuboCopを実行する', 'check'],
  ['Brakemanを実行する', 'check'],
  ['bundler-auditを実行する', 'check'],
  ['RSpecを実行する', 'check'],
  ['ローカルのmainを最新にする', 'staging'],
  ['ステージングにデプロイする', 'staging'],
  ['ステージングの /ready を確認する', 'staging'],
  ['ステージングで申し込み、メールを読む', 'human'],
  ['本番に反映してよい時刻かを確認する', 'human'],
  ['長いトランザクションがないことを確認する', 'production'],
  ['作業する人と戻す先を決め、開始を連絡する', 'production'],
  ['本番にデプロイする', 'production'],
  ['job01のSidekiqのバージョンを確認する', 'production'],
  ['app01を転送先から外し、再起動する', 'production'],
  ['app01の /ready を3回確認する', 'production'],
  ['app01を転送先に戻す', 'production'],
  ['app01で予約し、メールの締め切りを確認する', 'production'],
  ['エラーとレスポンスタイムを5分間確認する', 'production'],
  ['app02とapp03で、15〜17と19を繰り返す', 'production'],
  ['リトライ待ちのジョブを確認する', 'production'],
  ['日時とバージョンを記録する', 'production'],
  ['完了を連絡する', 'production'],
]
/** 直近5回のデプロイで、記録がなかった行 */
export const runs = [
  { by: 'A', missed: [4, 22] },
  { by: 'B', missed: [5, 8, 21] },
  { by: 'A', missed: [4, 11] },
  { by: 'C', missed: [2, 14, 16, 22] },
  { by: 'B', missed: [5, 9] },
]
export const ranges = [
  { value: 'none', label: 'なし' },
  { value: 'check', label: '検査' },
  { value: 'staging', label: 'ステージングまで' },
  { value: 'production', label: '本番まで' },
] as const
export type Range = (typeof ranges)[number]['value']
export function pickRange(range: Range) {
  const until = ranges.findIndex((r) => r.value === range)
  const steps = runbook.map(([text, owner], i) => {
    const auto = owner !== 'human' && ranges.findIndex((r) => r.value === owner) <= until
    return { no: i + 1, text, auto, missed: runs.flatMap((r, n) => (r.missed.includes(i + 1) ? [`${n + 1}回目 ${r.by}`] : [])) }
  })
  const byHand = steps.filter((s) => !s.auto)
  return { steps, hand: byHand.length, left: byHand.reduce((n, s) => n + s.missed.length, 0) }
}
export function describeRange(range: Range) {
  const { hand, left } = pickRange(range)
  if (range === 'none') return `${hand}行をすべて人が行います。5回のデプロイで、合わせて${left}か所が抜けました。`
  return `人が行うのは${hand}行です。記録にあった13か所の抜けのうち、${left}か所が残ります。`
}

/* CIのジョブ。所要時間は教材で決めた仮定、検査の出力は実行した記録 */
export const seconds = { mysql: 20, setup: 150, cached: 30, rubocop: 20, brakeman: 30, audit: 10, rspec: 300 }
export const layouts = [
  { value: 'one', label: '1つのジョブ' },
  { value: 'three', label: '3つのジョブ' },
  { value: 'four', label: 'テストを2つに分割' },
] as const
export const changes = [
  { value: 'good', label: '問題なし' },
  { value: 'style', label: '引用符の書き方' },
  { value: 'security', label: '検索のSQL' },
  { value: 'deadline', label: '第72章のv8' },
] as const
export type Layout = (typeof layouts)[number]['value']
export type Change = (typeof changes)[number]['value']
type Tool = 'rubocop' | 'brakeman' | 'audit' | 'rspec'
const tools: Record<Tool, string> = { rubocop: 'RuboCop', brakeman: 'Brakeman', audit: 'bundler-audit', rspec: 'RSpec' }
const jobsOf: Record<Layout, [name: string, tools: Tool[], share?: number][]> = {
  one: [['ci', ['rubocop', 'brakeman', 'audit', 'rspec']]],
  three: [
    ['lint', ['rubocop']],
    ['scan', ['brakeman', 'audit']],
    ['test', ['rspec']],
  ],
  four: [
    ['lint', ['rubocop']],
    ['scan', ['brakeman', 'audit']],
    ['test（前半）', ['rspec'], 0.5],
    ['test（後半）', ['rspec'], 0.5],
  ],
}
const statusOf = (change: Change, tool: Tool) => records[`${change}_${tool}`].status
export const clock = (s: number) => `${Math.floor(s / 60)}分${s % 60 ? `${s % 60}秒` : ''}`
export function simulateCi(layout: Layout, cached: boolean, change: Change) {
  const jobs = jobsOf[layout].map(([name, list, share = 1], i) => {
    const failedAt = list.findIndex((t) => statusOf(change, t) !== 0)
    /** 2つに分けたテストのうち、失敗するテストは前半に入っている */
    const failed = failedAt >= 0 && !(layout === 'four' && i === 3) ? list[failedAt] : undefined
    const done = failed ? list.slice(0, failedAt + 1) : list
    const setup = (list.includes('rspec') ? seconds.mysql : 0) + (cached ? seconds.cached : seconds.setup)
    const check = done.reduce((n, t) => n + seconds[t] * share, 0)
    return { name, setup, check, failed, skipped: failed ? list.slice(failedAt + 1) : [] }
  })
  const lengths = jobs.map((j) => j.setup + j.check)
  return {
    jobs,
    elapsed: Math.max(...lengths),
    billed: lengths.reduce((n, s) => n + Math.ceil(s / 60), 0),
    failed: jobs.find((j) => j.failed)?.failed,
    unknown: jobs.flatMap((j) => j.skipped),
  }
}
export function ciRows(layout: Layout, cached: boolean, change: Change): BarRow[] {
  return simulateCi(layout, cached, change).jobs.map(({ name, setup, check, failed, skipped }) => ({
    label: name,
    parts: [
      { name: '準備', value: setup, tone: 2 },
      { name: '検査', value: check, tone: 0 },
    ],
    note: failed && `${tools[failed]}で失敗${skipped.length ? `。${skipped.map((t) => tools[t]).join('、')}は実行しない` : ''}`,
  }))
}
export function describeCi(layout: Layout, cached: boolean, change: Change) {
  const { elapsed, billed, failed, unknown } = simulateCi(layout, cached, change)
  const time = `終わるまで${clock(elapsed)}、課金される時間は${billed}分です。`
  if (!failed) return `${time}4つの検査が成功したので、ステージングへのデプロイに進みます。`
  const rest = unknown.length ? `${unknown.map((t) => tools[t]).join('、')}の結果は分かりません。` : 'ほかの検査の結果も分かります。'
  return `${time}${tools[failed]}が失敗し、デプロイには進みません。${rest}`
}
/** 画面に出す検査の出力。失敗があればその部分、なければ4つの結果の行 */
export function outputOf(change: Change): string {
  if (change === 'style') return cut(records.style_rubocop.output, 'app/models', '\n\n')
  if (change === 'security') return cut(records.security_brakeman.output, 'Confidence', '\n\n')
  if (change === 'deadline') return cut(records.deadline_rspec.output, 'Failure/Error', '\n\n       (').replace(/^ {5}/gm, '')
  return [
    records.good_rubocop.output.match(/^\d+ files inspected.*$/m)![0],
    records.good_brakeman.output.match(/^No warnings found$/m)![0],
    records.good_audit.output.trim(),
    records.good_rspec.output.match(/^\d+ examples.*$/m)![0],
  ].join('\n')
}
const cut = (text: string, from: string, to: string) => {
  const start = text.indexOf(from)
  const end = text.indexOf(to, start)
  return text.slice(start, end < 0 ? undefined : end).trimEnd()
}

/* ステージングと本番 */
export const topics = [
  { value: 'version', label: '反映するバージョン' },
  { value: 'overlap', label: '2つのデプロイの重なり' },
] as const
export type Topic = (typeof topics)[number]['value']
export const versions = [
  { value: 'main', label: 'main' },
  { value: 'commit', label: '確認したコミット' },
] as const
export type Version = (typeof versions)[number]['value']
export const orders = [
  { value: 'none', label: '指定なし' },
  { value: 'wait', label: '前のデプロイを待つ' },
  { value: 'cancel', label: '前のデプロイを中止' },
] as const
export type Order = (typeof orders)[number]['value']
const [OLD, NEW] = [0, 1]
type Fleet = [string, string, string]
interface Moment extends Beat {
  /** このステップの後に、app01〜app03で動いているバージョン。空文字は転送先から外れている */
  fleet: Fleet
}
const all = (v: string): Fleet => [v, v, v]
const { deploys } = records
export function versionBeats(version: Version): Moment[] {
  const result = version === 'main' ? deploys.by_main : deploys.by_commit
  const wrong = result !== deploys.checked
  return [
    { lane: OLD, text: 'mainにマージした。CIが成功し、ステージングに反映した。', fleet: all('#213') },
    { lane: OLD, text: '担当者がステージングで申し込み、届いたメールを読む。', state: 'waiting', fleet: all('#213') },
    { lane: NEW, text: 'mainにマージした。CIを始めた。', fleet: all('#213') },
    {
      lane: OLD,
      code: `BRANCH=${version === 'main' ? 'main' : '（#214のSHA）'} bundle exec cap production deploy`,
      text: '担当者が承認し、本番へのデプロイを始めた。',
      fleet: all('#213'),
    },
    {
      lane: OLD,
      text: wrong ? `mainの先頭にある${result}が、本番に反映された。` : `ステージングで確認した${result}が、本番に反映された。`,
      state: wrong ? 'refused' : 'done',
      fleet: all(result),
    },
    { lane: NEW, text: 'CIでRSpecが失敗した。ステージングには進まない。', state: 'refused', fleet: all(result) },
  ]
}
export function orderBeats(order: Order): Moment[] {
  const start: Moment[] = [
    { lane: OLD, text: '担当者が承認し、本番へのデプロイを始めた。', fleet: all('#213') },
  ]
  if (order === 'cancel')
    return [
      ...start,
      { lane: OLD, text: 'app01を再起動し、次のapp02を転送先から外した。', fleet: ['#214', '', '#213'] },
      { lane: NEW, text: '担当者が承認した。#214のデプロイを中止する。', state: 'waiting', fleet: ['#214', '', '#213'] },
      { lane: OLD, text: '中止した。app02は転送先から外れたまま。', state: 'refused', fleet: ['#214', '', '#213'] },
      { lane: NEW, text: 'デプロイを始め、app01を転送先から外した。', state: 'refused', fleet: ['', '', '#213'] },
      { lane: NEW, text: '3台の再起動が終わり、転送先に戻した。', fleet: all('#215') },
    ]
  const slow: Moment[] = [
    ...start,
    { lane: OLD, text: '追加したgemのインストールに時間がかかっている。', state: 'waiting', fleet: all('#213') },
  ]
  if (order === 'wait')
    return [
      ...slow,
      { lane: NEW, text: '担当者が承認した。#214のデプロイが終わるまで待つ。', state: 'waiting', fleet: all('#213') },
      { lane: OLD, text: 'currentを切り替え、再起動した。デプロイは成功。', fleet: all('#214') },
      { lane: NEW, text: 'デプロイを始め、currentを切り替えて再起動した。', fleet: all('#215') },
    ]
  return [
    ...slow,
    { lane: NEW, text: '担当者が承認し、本番へのデプロイを始めた。', fleet: all('#213') },
    { lane: NEW, text: 'currentを切り替え、再起動した。デプロイは成功。', fleet: all(deploys.overlap.fast) },
    { lane: OLD, text: 'インストールが終わった。currentを切り替え、再起動した。', state: 'refused', fleet: all(deploys.overlap.slow) },
  ]
}
export const describeVersion = (version: Version) =>
  version === 'main'
    ? '本番で動いているのはステージングで確認していない#215です。しかも#215のCIは失敗しました。'
    : '本番で動いているのはステージングで確認した#214です。'
export const describeOrder = (order: Order) =>
  ({
    none: 'どちらのデプロイも成功しましたが、本番に残ったのは古い#214です。',
    wait: '承認した順にデプロイが終わり、本番では新しい#215が動いています。',
    cancel: '最後は3台とも#215になりましたが、途中でapp03の1台だけになりました。',
  })[order]

/* 権限と秘密情報 */
export const events = [
  { value: 'branch', label: '同じリポジトリのPR' },
  { value: 'fork', label: 'フォークからのPR' },
  { value: 'target', label: 'pull_request_target' },
] as const
export type Event = (typeof events)[number]['value']
export const keys = [
  { value: 'repo', label: 'リポジトリのシークレット' },
  { value: 'env', label: '環境のシークレット' },
  { value: 'oidc', label: 'OIDC' },
] as const
export type Key = (typeof keys)[number]['value']
const [AUTHOR, JOB, AWS] = [0, 1, 2]
const nothing: Beat = { lane: AWS, text: '何も届かない。', state: 'quiet' }
const stolen: Beat = { lane: AWS, text: '渡ったアクセスキーで、AWSを操作できる。無効にするまで使える。', state: 'refused' }
export function keyBeats(event: Event, key: Key): Beat[] {
  if (event === 'branch') {
    const wrote = {
      repo: 'ワークフローに、シークレットを外部へ送る行を追加した。',
      env: 'ワークフローに environment: production と、シークレットを外部へ送る行を追加した。',
      oidc: 'ワークフローに id-token: write と、AWSのロールを使う行を追加した。',
    }[key]
    const edit: Beat = { lane: AUTHOR, text: wrote, code: '.github/workflows/ci.yml' }
    if (key === 'repo') return [edit, { lane: JOB, text: 'PRのワークフローのとおりに実行し、アクセスキーを外部へ送った。', state: 'refused' }, stolen]
    if (key === 'env') return [edit, { lane: JOB, text: 'productionを使えるのはmainだけなので、ジョブを開始しない。', state: 'done' }, nothing]
    return [
      edit,
      { lane: JOB, text: 'GitHubが発行したトークンを、AWSに渡した。', code: 'sub: repo:…:pull_request', state: 'waiting' },
      { lane: AWS, text: 'ロールの条件と合わないので拒否した。', code: 'environment:production だけを許可', state: 'done' },
    ]
  }
  const edit: Beat = { lane: AUTHOR, text: 'RuboCopの設定から、自分のRubyファイルを読み込ませた。', code: '.rubocop.yml' }
  if (event === 'fork')
    return [
      edit,
      {
        lane: JOB,
        text: key === 'oidc' ? 'ファイルを実行した。フォークのPRではOIDCのトークンを受け取れない。' : 'ファイルを実行した。フォークのPRにはシークレットの値が渡らない。',
        code: 'bin/rubocop',
        state: 'done',
      },
      nothing,
    ]
  return [
    edit,
    { lane: JOB, text: 'デフォルトブランチのワークフローで、PRのコードを取得した。', state: 'waiting' },
    ...(key === 'repo'
      ? [{ lane: JOB, text: 'ファイルを実行し、アクセスキーを外部へ送った。', code: 'bin/rubocop', state: 'refused' } satisfies Beat, stolen]
      : [
          { lane: JOB, text: 'ファイルを実行した。このジョブにAWSの認証情報はない。', code: 'bin/rubocop', state: 'done' } satisfies Beat,
          { lane: JOB, text: 'GITHUB_TOKENに書き込みの権限があれば、リポジトリの変更もできる。', state: 'refused' } satisfies Beat,
        ]),
  ]
}
/** AWSの認証情報が、PRを送った人に渡るか */
export const leaks = (event: Event, key: Key) => key === 'repo' && event !== 'fork'
export function describeKey(event: Event, key: Key) {
  if (leaks(event, key)) return 'PRのコードに、AWSのアクセスキーを読み取られました。気づいて無効にするまで使われます。'
  if (event === 'target') return 'AWSの認証情報は読み取られませんが、GITHUB_TOKENの権限を悪用されるおそれがあります。'
  return 'PRのコードはAWSの認証情報を読み取れませんでした。'
}

/* 効果の測定。記録は架空の図書館のもの、指標は deploy_metrics.rb で計算した結果 */
export const ways = [
  { value: 'plain', label: 'そのまま' },
  { value: 'padded', label: '変更のないデプロイを足す' },
  { value: 'hidden', label: '30分以内に直した失敗を除く' },
] as const
export type Way = (typeof ways)[number]['value']
export const periods = [
  { key: 'before', name: '自動化の前' },
  { key: 'after', name: '自動化の後' },
] as const
export type Period = (typeof periods)[number]['key']
export const stageNames = ['実装', 'レビュー待ち', 'マージ待ち', '反映待ち']
const minutes = (n: number | null) => (n === null ? '（失敗なし）' : n >= 60 ? `${n / 60}時間` : `${n}分`)
const hours = (n: number) => (n < 24 ? `${n}時間` : `${n}時間（約${Math.round(n / 24)}日）`)
export function metricRows(way: Way): string[][] {
  const both = <V>(show: (m: (typeof records.metrics)[Period]) => V) => periods.map(({ key }) => show(records.metrics[key]))
  return [
    ['デプロイの頻度', ...both((m) => `週${m.ways[way].frequency}回`)],
    ['変更のリードタイム', ...both((m) => hours(m.ways[way].lead_hours))],
    ['変更の失敗率', ...both((m) => `${Math.round(m.ways[way].failure_rate * 100)}%`)],
    ['復旧までの時間', ...both((m) => minutes(m.ways[way].recovery_minutes))],
  ]
}
/** 記録の付け方を変えても変わらない、実際に起きたこと */
export const factRows = [
  ['失敗したデプロイ', ...periods.map(({ key }) => `${records.metrics[key].ways.plain.failed}回`)],
  ['予約できなかった時間の合計', ...periods.map(({ key }) => minutes(records.metrics[key].outage_minutes))],
]
/** 4週間の日ごとの記録。変更のないデプロイは、変更の数が0の回として加える */
export function calendar(period: Period, way: Way) {
  const real: { day: number; changes: number; failed: boolean }[] = records.metrics[period].calendar
  return Array.from({ length: 28 }, (_, day) => ({
    day,
    real: real.find((d) => d.day === day),
    empty: way === 'padded' && day % 7 < 4,
  }))
}
/** 変更1件あたりの平均時間 */
export const stageRows = stageNames.map((stage, i) => [stage, ...periods.map(({ key }) => `${records.metrics[key].stages[i]}時間`)])
export const describeWay = (way: Way) =>
  ({
    plain: '自動化の後は4つの指標がすべてよくなっています。失敗したデプロイは前も後も2回です。',
    padded: '頻度、リードタイム、失敗率がさらによくなりましたが、実際に起きた失敗は変わりません。',
    hidden: '自動化の後の失敗率は0%になりましたが、実際に起きた失敗は変わりません。',
  })[way]
