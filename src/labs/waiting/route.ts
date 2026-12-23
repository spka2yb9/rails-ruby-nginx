import records from '../../../examples/route/records.json'

export const routeData = records

/** 構成図に表示するサーバーとソフトウェア。x と y は左上の位置。 */
export const places = {
  browser: { label: 'ブラウザ', sub: 'ユーザー', x: 10, y: 118, w: 92 },
  dns: { label: 'DNS', sub: '名前解決', x: 10, y: 14, w: 122 },
  lb: { label: 'ロードバランサー', sub: 'ALB　443番', x: 158, y: 118, w: 132 },
  nginx1: { label: 'Nginx', sub: '80番', x: 344, y: 32, w: 78 },
  puma1: { label: 'Puma', sub: '9292番', x: 452, y: 32, w: 78 },
  nginx2: { label: 'Nginx', sub: '80番', x: 344, y: 204, w: 78 },
  puma2: { label: 'Puma', sub: '9292番', x: 452, y: 204, w: 78 },
  db: { label: 'db01', sub: 'MySQL　3306番', x: 594, y: 40, w: 118 },
  job: { label: 'job01', sub: 'Sidekiq', x: 594, y: 140, w: 118 },
  redis: { label: 'redis01', sub: 'Redis　6379番', x: 594, y: 250, w: 118 },
} as const
export type Place = keyof typeof places
export const HEIGHT = 46

export const visits = [
  { value: 'page', label: '募集ページを開く' },
  { value: 'asset', label: '画像やCSSを開く' },
  { value: 'book', label: '予約を申し込む' },
] as const
export type Visit = (typeof visits)[number]['value']
export const servers = [
  { value: 'ok', label: '応答する' },
  { value: 'down', label: '応答しない' },
] as const
export type ServerState = (typeof servers)[number]['value']

export interface Hop {
  from: Place
  to: Place
  text: string
  /** このステップで出力される、調査に使えるログ */
  log?: [place: string, record: string]
  failed?: boolean
}
/** 決まった順番で進む、構成例のシミュレーション。app01がヘルスチェックに失敗しているときは、app02に転送する。 */
export function hops(visit: Visit, app01: ServerState): Hop[] {
  const n = app01 === 'ok' ? '1' : '2'
  const nginx = ('nginx' + n) as Place
  const puma = ('puma' + n) as Place
  const app = 'app0' + n
  const list: Hop[] = [
    {
      from: 'browser',
      to: 'dns',
      text: 'events.example.com のIPアドレスを調べます。ロードバランサーのIPアドレスが返ります。',
    },
    {
      from: 'browser',
      to: 'lb',
      text: '443番ポートにTCPで接続し、TLSで通信を暗号化します。サーバー証明書はロードバランサーが送ります。',
      log: ['ロードバランサー', 'アクセスログ（URL、ステータスコード、転送先、所要時間）'],
    },
  ]
  if (app01 === 'down')
    list.push({
      from: 'lb',
      to: 'nginx1',
      failed: true,
      text: 'app01はヘルスチェックに続けて失敗したので、転送先から外れています。',
    })
  list.push({
    from: 'lb',
    to: nginx,
    text: `${app}のNginxの80番ポートに、HTTPで転送します。`,
    log: [`${app}　Nginx`, 'アクセスログとエラーログ'],
  })
  if (visit === 'asset') {
    list.push({
      from: nginx,
      to: 'browser',
      text: 'Nginxがサーバーに置いたファイルを読み込んで返します。Pumaには転送しません。',
    })
    return list
  }
  list.push({
    from: nginx,
    to: puma,
    text: `同じサーバーの 127.0.0.1:9292 に転送します。PumaがRailsを呼び出します。`,
    log: [`${app}　Rails`, 'production.log（アクション、ステータスコード、SQLの合計時間）'],
  })
  list.push({
    from: puma,
    to: 'db',
    text:
      visit === 'book'
        ? '空席を確認し、予約と、送信するメールの情報を保存します。'
        : 'イベントと予約の件数を取得します。',
    log: ['db01　MySQL', 'スロークエリログ（実行に時間がかかったSQL）'],
  })
  list.push({
    from: puma,
    to: 'browser',
    text:
      visit === 'book'
        ? '完了画面へのリダイレクトを返します。Nginxとロードバランサーを経由してブラウザに届きます。'
        : '募集ページのHTMLを返します。Nginxとロードバランサーを経由してブラウザに届きます。',
  })
  if (visit === 'book')
    list.push(
      {
        from: 'job',
        to: 'redis',
        text: 'レスポンスとは別に、job01のSidekiqが、1分ごとに追加されるジョブをキューから取り出します。',
        log: ['job01　Sidekiq', 'ジョブのログ（ジョブID、開始と終了、失敗した理由）'],
      },
      {
        from: 'job',
        to: 'db',
        text: 'job01のSidekiqが、未送信のメールの情報を読み込み、メールを送信します。',
      },
    )
  return list
}
/** 今のステップまでに出力されたログを順番に並べる。 */
export const logsAt = (list: Hop[], at: number) =>
  list.slice(0, at).flatMap((h) => (h.log ? [[...h.log]] : []))

export const appRules = [
  { value: 'any', label: 'どこからでも' },
  { value: 'lb', label: 'ロードバランサー' },
] as const
export const dbRules = [
  { value: 'any', label: 'どこからでも' },
  { value: 'app', label: 'アプリのサーバー' },
  { value: 'both', label: 'アプリとジョブのサーバー' },
] as const
export const subnets = [
  { value: 'public', label: 'パブリックサブネット' },
  { value: 'private', label: 'プライベートサブネット' },
] as const
export interface Gate {
  app: (typeof appRules)[number]['value']
  db: (typeof dbRules)[number]['value']
  net: (typeof subnets)[number]['value']
}
const user = 'ユーザーのパソコン'
export const attempts = [
  { from: user, to: 'ロードバランサー', port: 443, need: true },
  { from: 'ロードバランサー', to: 'app01', port: 80, need: true },
  { from: 'app01', to: 'db01', port: 3306, need: true },
  { from: 'job01', to: 'db01', port: 3306, need: true },
  { from: user, to: 'app01', port: 80, need: false },
  { from: user, to: 'db01', port: 3306, need: false },
  { from: 'job01', to: 'app01', port: 80, need: false },
  { from: 'ロードバランサー', to: 'db01', port: 3306, need: false },
] as const
/** セキュリティグループのルールで許可され、サブネットに経路があるときだけ接続できる。 */
export function reach(gate: Gate) {
  return attempts.map((a) => {
    const outside = a.from === user && a.to !== 'ロードバランサー'
    const allowed =
      a.to === 'ロードバランサー' ||
      (a.to === 'app01'
        ? gate.app === 'any' || a.from === 'ロードバランサー'
        : gate.db === 'any' || a.from === 'app01' || (gate.db === 'both' && a.from === 'job01'))
    const routed = !outside || gate.net === 'public'
    return {
      ...a,
      ok: allowed && routed,
      why: !routed
        ? 'インターネットからの経路がない'
        : allowed
          ? '許可するルールがある'
          : '許可するルールがない',
    }
  })
}

export interface Statement {
  Effect: 'Allow' | 'Deny'
  Action: string | string[]
  Resource: string
}
const bucket = 'arn:aws:s3:::events-rosters/*'
export const grants = [
  { value: 'all', label: 'すべての操作' },
  { value: 'roster', label: '名簿の読み書き' },
  { value: 'read', label: '名簿の読み取り' },
] as const
export type Grant = (typeof grants)[number]['value']
export const statements = (grant: Grant, deny: boolean): Statement[] => [
  grant === 'all'
    ? { Effect: 'Allow', Action: '*', Resource: '*' }
    : {
        Effect: 'Allow',
        Action: grant === 'roster' ? ['s3:GetObject', 's3:PutObject'] : ['s3:GetObject'],
        Resource: bucket,
      },
  ...(deny
    ? [{ Effect: 'Deny' as const, Action: ['s3:DeleteObject', 'rds:DeleteDBInstance'], Resource: '*' }]
    : []),
]
export const operations = [
  {
    name: '名簿のCSVを保存する',
    action: 's3:PutObject',
    resource: 'arn:aws:s3:::events-rosters/12.csv',
    need: true,
  },
  {
    name: '名簿のCSVを読み取る',
    action: 's3:GetObject',
    resource: 'arn:aws:s3:::events-rosters/12.csv',
    need: true,
  },
  {
    name: '名簿のCSVを削除する',
    action: 's3:DeleteObject',
    resource: 'arn:aws:s3:::events-rosters/12.csv',
    need: false,
  },
  {
    name: 'DBのバックアップを読み取る',
    action: 's3:GetObject',
    resource: 'arn:aws:s3:::events-backups/db.sql',
    need: false,
  },
  {
    name: '本番環境のDBを削除する',
    action: 'rds:DeleteDBInstance',
    resource: 'arn:aws:rds:ap-northeast-1:000000000000:db:events',
    need: false,
  },
] as const
const fits = (pattern: string, value: string) =>
  new RegExp(
    '^' +
      pattern
        .split('*')
        .map((s) => s.replace(/[.\\^$+?()[\]{}|]/g, '\\$&'))
        .join('.*') +
      '$',
  ).test(value)
const applies = (s: Statement, action: string, resource: string) =>
  [s.Action].flat().some((a) => fits(a, action)) && fits(s.Resource, resource)
/** 当てはまるDenyが1つでもあれば拒否し、なければAllowがあるときだけ許可する。どちらもなければ拒否する。 */
export function judge(list: Statement[]) {
  return operations.map((o) => {
    const hit = list.filter((s) => applies(s, o.action, o.resource))
    const denied = hit.some((s) => s.Effect === 'Deny')
    const ok = !denied && hit.length > 0
    return {
      ...o,
      ok,
      why: denied
        ? 'Denyのステートメントがある'
        : ok
          ? 'Allowのステートメントがある'
          : 'Allowのステートメントがない',
    }
  })
}

export const asks = [
  { value: 'show', label: '募集ページ' },
  { value: 'create', label: '予約の申し込み' },
  { value: 'missing', label: '存在しないイベント' },
  { value: 'asset', label: '静的ファイル' },
] as const
export type Ask = (typeof asks)[number]['value']
export const passing = [
  { value: 'pass', label: 'Railsに渡す' },
  { value: 'none', label: 'Railsに渡さない' },
] as const
export type Passing = (typeof passing)[number]['value']
const nginxIds: Record<Ask, string> = {
  show: '5f3a91c2',
  create: '1d64ef03',
  missing: 'c27790ae',
  asset: '8be04d17',
}
const paths: Record<Ask, string> = {
  show: 'GET /events/12',
  create: 'POST /events/12/reservations',
  missing: 'GET /events/99',
  asset: 'GET /assets/guide.txt',
}
const traceIds: Record<Ask, string> = {
  show: '1-6c0caaa5-3b1e6f9a2c4d5e6f70819203',
  create: '1-6c0caaa5-9d27c0b46e1f3a5b7c8d9e01',
  missing: '1-6c0caaa5-51c8d2e7f3a4b5c6d7e8f902',
  asset: '1-6c0caaa5-c4b7a1908d6e5f4a3b2c1d03',
}
/** ALBのアクセスログのサンプル。種類、ステータスコード、URL、トレースIDの項目だけを抜き出した形。 */
const albLine = (line: string) => {
  const [id, method, path, status] = line.split(' ')
  const ask = asks.find((a) => nginxIds[a.value] === id)!.value
  return {
    ask,
    text: `https ${status} ${status} "${method} https://events.example.com:443${path} HTTP/1.1" "Root=${traceIds[ask]}"`,
  }
}
/** 選んだリクエストのIDで、それぞれのログを検索した結果。 */
export function tracePick(ask: Ask, mode: Passing) {
  const m = records.modes.find((x) => x.mode === mode)!
  const id = nginxIds[ask]
  const railsId = m.heads[ask]
  return {
    id,
    railsId,
    path: paths[ask],
    logs: [
      {
        name: 'ロードバランサーのアクセスログ（サンプル）',
        lines: m.nginx.map(albLine).map((l) => ({ text: l.text, on: l.ask === ask })),
      },
      { name: 'Nginxのアクセスログ', lines: m.nginx.map((text) => ({ text, on: text.includes(id) })) },
      { name: 'Railsのログ', lines: m.rails.map((text) => ({ text, on: text.includes(id) })) },
      {
        name: 'MySQLのスロークエリログ（SQLの部分）',
        lines: m.mysql.map((text) => ({ text, on: text.includes(id) })),
      },
    ],
  }
}

export const measures = [
  { value: 'far', label: '募集ページ' },
  { value: 'again', label: '同じ接続で2回目' },
  { value: 'slow', label: '集計が遅い名簿' },
  { value: 'large', label: 'サイズの大きい名簿' },
  { value: 'puma', label: 'Pumaに直接送る' },
] as const
export type Measure = (typeof measures)[number]['value']
export const pickTime = (name: Measure | 'nginx') => records.times.find((t) => t.name === name)!
const round = (n: number) => Math.round(n)
/** curlの値は開始からの累計なので、1つ前の値との差を区間の時間にする。 */
export function segments(name: Measure | 'nginx') {
  const t = pickTime(name)
  const ready = Math.max(t.connect, t.tls)
  return [
    { name: 'TCPの接続', value: round(t.connect), tone: 3 as const },
    { name: 'TLSハンドシェイク', value: round(ready - t.connect), tone: 2 as const },
    { name: '最初の1バイトまで', value: round(t.first - ready), tone: 0 as const },
    { name: '残りの受信', value: round(t.total - t.first), tone: 1 as const },
  ]
}
