import data from '../../examples/request/records.json'

export { data as requestData }
export const requests = [
  { value: 'ok', label: '担当の主催者', short: '名簿を開く' },
  { value: 'file', label: '受付の案内', short: 'ファイルを開く' },
  { value: 'host', label: '別のホスト名', short: 'other.test で開く' },
  { value: 'route', label: 'URLの間違い', short: 'events の s がない' },
  { value: 'login', label: 'ログインしていない', short: '名簿を開く' },
  { value: 'owner', label: '別のイベントの主催者', short: '名簿を開く' },
  { value: 'token', label: 'CSRFトークンがない', short: '名前を変更する' },
  { value: 'error', label: '修正前の番号検索', short: '2番を検索する' },
] as const
export type RequestName = (typeof requests)[number]['value']
type Recorded = (typeof data.cases)[number]
export interface Mark {
  at: string
  layer: string
  log: number
  status?: number
  error?: string
  handled?: boolean
}

export function pickRequest(name: RequestName): Recorded & { events: Mark[] } {
  const found = data.cases.find((c) => c.id === name)
  if (!found) throw Error('リクエストの実行記録が見つかりません。')
  return found
}

// 今回の8件で結果が変わる処理だけに説明を付ける。残りのミドルウェアは、チェックを入れると名前を表示する。
export const notes: Record<string, [string, string]> = {
  'ActionDispatch::HostAuthorization': [
    'ホスト名を確認する',
    'リクエストのホスト名が config.hosts にないときは、ここで403を返します。今回は events.test だけを許可しました。',
  ],
  'ActionDispatch::Static': [
    'publicのファイルを返す',
    'public ディレクトリに同じパスのファイルがあれば、その内容を返します。なければ内側を呼び出します。',
  ],
  'ActionDispatch::RequestId': [
    'リクエストIDを付ける',
    'リクエストに X-Request-Id ヘッダーがあればその値を使い、なければ新しいIDを作ります。レスポンスのヘッダーにも同じIDを付けます。',
  ],
  'Rails::Rack::Logger': [
    'Started の行を出力する',
    'HTTPメソッドとパスをログに出力してから、内側を呼び出します。これより外側で処理が終わったリクエストには、Started の行がありません。',
  ],
  'ActionDispatch::ShowExceptions': [
    '例外をエラーページに変える',
    '内側で例外が発生したら、ステータスコードを決めて public/404.html や public/500.html を返します。',
  ],
  'ActionDispatch::DebugExceptions': [
    '例外の内容をログに出力する',
    '例外のクラス名とバックトレースをログに出力します。一致するルートがなかったときは、ここで RoutingError を発生させます。',
  ],
  'ActionDispatch::Cookies': [
    'Cookieを使えるようにする',
    '内側の処理でCookieを読み書きできるようにし、変更があればレスポンスのヘッダーに追加します。',
  ],
  'ActionDispatch::Session::CookieStore': [
    'セッションを使えるようにする',
    '第13章でセッションに保存したログイン記録のIDを、暗号化されたCookieから読み込めるようにします。',
  ],
  router: ['一致するルートを探す', 'HTTPメソッドとパスに一致するルートを探し、コントローラーとアクションを決めます。'],
  verify_authenticity_token: [
    'CSRFトークンを検証する',
    'GETのリクエストでは検証しません。PATCHなどのリクエストでトークンが正しくなければ、例外を発生させます。親クラスの protect_from_forgery が登録しました。',
  ],
  require_account: [
    'ログインしているかを確認する',
    '第14章で書いた処理です。ログインしていなければ、401のレスポンスを設定します。',
  ],
  show: ['アクション', '担当するイベントを検索し、予約中の予約番号と名前を返します。'],
  update: ['アクション', '今回のリクエストはここまで届きませんでした。'],
  note_view: ['閲覧を記録する', '名簿を開いたユーザーのIDとイベントIDをログに出力します。'],
}
export const layerNames = (name: string) => name.replace('ActionDispatch::', '').replace('Rails::Rack::', '')

/** 選んだリクエストで実行される可能性のある処理。外側から順に並ぶ。 */
export function layersFor(name: RequestName, all: boolean) {
  const steps =
    name === 'token'
      ? ['verify_authenticity_token', 'require_account', 'update']
      : ['verify_authenticity_token', 'require_account', 'show', 'note_view']
  return [...data.called.filter((layer) => all || notes[layer]), 'router', ...steps]
}

export function marksFor(name: RequestName, all: boolean) {
  const layers = layersFor(name, all)
  return pickRequest(name).events.filter((e) => layers.includes(e.layer) || e.layer === 'rescue_with_handler')
}

export type LayerState = { state: 'waiting' | 'inside' | 'done'; status?: number; error?: string }
export function layerStates(marks: Mark[]) {
  const result: Record<string, LayerState> = {}
  for (const mark of marks) {
    if (mark.at === 'enter') result[mark.layer] = { state: 'inside' }
    if (mark.at === 'leave') result[mark.layer] = { state: 'done', status: mark.status, error: mark.error }
  }
  return result
}

const plain = (error?: string) => error?.split('::').at(-1)
export function narrate(mark: Mark | undefined, name: RequestName) {
  if (!mark) return 'Pumaがリクエストを受け取り、Railsアプリの call を呼び出します。'
  const layer = layerNames(mark.layer)
  if (mark.layer === 'rescue_with_handler') {
    if (mark.at === 'enter') return 'rescue_from に、この例外に対応する処理があるかを調べます。'
    return mark.handled
      ? `rescue_from に書いた処理が ${mark.status} のレスポンスを設定しました。`
      : 'この例外に対応する処理は見つかりません。例外をそのまま呼び出し元に伝えます。'
  }
  if (mark.at === 'raise') return `${layer} で ${plain(mark.error)} が発生しました。`
  if (mark.at === 'enter')
    return mark.layer === 'router' ? 'ルーターが一致するルートを探します。' : `${layer} が呼び出されました。`
  if (mark.layer === 'router' && mark.error) return `例外 ${plain(mark.error)} がルーターから呼び出し元に伝わります。`
  if (mark.error) return `例外 ${plain(mark.error)} が ${layer} から呼び出し元に伝わります。`
  if (!mark.status) return `${layer} が終わりました。レスポンスはまだ設定されていないので、次の処理に進みます。`
  if (mark.layer === 'router')
    return name === 'route'
      ? '一致するルートがないので、ルーターが404を返しました。'
      : `ルーターが ${mark.status} を返しました。`
  if (mark.layer === 'note_view') return 'note_view が閲覧を記録しました。レスポンスは 200 のままです。'
  if (mark.layer === 'ActionDispatch::ShowExceptions' && (name === 'route' || name === 'error'))
    return `${layer} が例外を受け取り、${mark.status} のエラーページを返しました。`
  return `${layer} が ${mark.status} を返しました。`
}

// リクエストごとの、最も内側で実行された処理と、ブラウザに返るレスポンスを作った処理。
export const findings: Record<RequestName, { last: string; made: string; text: string }> = {
  ok: {
    last: 'note_view',
    made: 'show',
    text: 'show が名簿を返し、note_view が閲覧を記録しました。レスポンスは呼び出しと逆の順番でミドルウェアを通って返ります。',
  },
  file: {
    last: 'ActionDispatch::Static',
    made: 'ActionDispatch::Static',
    text: '200が返っていますが、ルーターやアクションは呼び出されていません。Loggerより外側でレスポンスを返したので、Railsのログにも残りません。',
  },
  host: {
    last: 'ActionDispatch::HostAuthorization',
    made: 'ActionDispatch::HostAuthorization',
    text: '最も外側のミドルウェアで処理が終わりました。ログにはホスト名を拒否した行だけがあり、Started の行もリクエストIDもありません。',
  },
  route: {
    last: 'router',
    made: 'ActionDispatch::ShowExceptions',
    text: 'コントローラーは呼び出されていません。DebugExceptions が RoutingError を発生させ、ShowExceptions が404のエラーページを返しました。',
  },
  login: {
    last: 'require_account',
    made: 'require_account',
    text: 'コントローラーには届きましたが、show は呼び出されていません。after_action の note_view も実行されません。',
  },
  owner: {
    last: 'show',
    made: 'rescue_with_handler',
    text: 'show でイベントを検索したところで例外が発生し、rescue_from の処理が404を返しました。after_action は実行されません。',
  },
  token: {
    last: 'verify_authenticity_token',
    made: 'rescue_with_handler',
    text: 'ログインしているかを確認する前に、CSRFトークンの検証で処理が止まりました。予約の名前は変わっていません。',
  },
  error: {
    last: 'show',
    made: 'ActionDispatch::ShowExceptions',
    text: 'KeyError に対応する rescue_from はありません。例外は ShowExceptions まで伝わり、500のエラーページが返りました。',
  },
}

export const orders = [
  { value: 'show_first', label: ':id を先に書く' },
  { value: 'past_first', label: 'past を先に書く' },
  { value: 'number', label: ':id を数字に限る' },
] as const
export type Order = (typeof orders)[number]['value']
export type RouteView = { order: Order; target: number }
export function routeResult({ order, target }: RouteView) {
  const found = data.routes.find((r) => r.order === order)
  if (!found) throw Error('ルートの実行記録が見つかりません。')
  const result = found.results[target]
  const verdicts = result.checks.map((check, i) => {
    if (result.line === i) return '一致'
    if (!check.path) return 'パスが違う'
    return check.verb ? '上の行が優先される' : 'HTTPメソッドが違う'
  })
  return { ...result, lines: found.lines, verdicts }
}
export const routeTargets = data.routes[0].results.map(({ verb, path }) => verb + ' ' + path)
export function routeMeaning({ params, path, verb }: ReturnType<typeof routeResult>) {
  if (!params)
    return verb === 'POST'
      ? 'パスが一致しても、POSTのルートがありません。Railsの標準の動作では404になります。'
      : 'どちらの行にも一致しません。events の s があるかどうかを比べましょう。'
  if (params.action === 'past') return '過去のイベントの一覧を返すアクションが呼び出されます。'
  return path === '/events/past'
    ? 'show が呼び出され、IDが "past" のイベントを検索します。一覧のアクションは呼び出されません。'
    : 'show に文字列の "7" が渡ります。第27章で調べた予約番号も同じように文字列で渡されていました。'
}
