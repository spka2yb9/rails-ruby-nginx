import type { Beat } from '../../components/Lab'
import records from '../../../examples/club_login/records.json'

/** 予約サービスの会員。番号は第92章と同じ。 */
export const people: Record<string, string> = {
  4: '星空クラブの主催者（会員ID 4）',
  5: '写真クラブの担当者（会員ID 5）',
  8: '退会した担当者（会員ID 8）',
  9: '写真クラブの別の会員（会員ID 9）',
}

// ---- 第0節 認証を任せる流れ ----
export const flows = [
  { value: 'password', label: '予約サービスにパスワードを入力' },
  { value: 'club', label: 'ツドイの画面でログイン' },
  { value: 'sso', label: 'ツドイにログイン済み' },
  { value: 'cancel', label: '途中でキャンセル' },
] as const
export type Flow = (typeof flows)[number]['value']
interface Sent {
  server: string
  method: string
  path: string
  params: Record<string, string | undefined>
  status: number
  location: string | null
}
/** 2つのサーバーに届いたリクエスト。届いた順。 */
export const requestsOf = (flow: Flow) => records.flows.flows[flow].requests as unknown as Sent[]
/** 1つのパスに届いたリクエストを、画面に出す1行にする。names は表示するパラメータ。 */
function line(flow: Flow, path: string, names: string[] = [], reply = false) {
  const sent = requestsOf(flow).find((r) => r.path === path)!
  if (reply) return `${sent.status} ${sent.location?.replace(/^https:\/\/[^/]+/, '') ?? ''}`.trim()
  const query = names.map((name) => `${name}=${sent.params[name]}`).join('&')
  return `${sent.method} ${path}${query && (sent.method === 'GET' ? '?' : ' ') + query}`
}
const callback = '/club_login/callback'
export function flowBeats(flow: Flow): { beats: Beat[]; holders: string[] } {
  /** パスワードを受け取ったサーバー */
  const holders = [...new Set(requestsOf(flow).filter((r) => r.params.password).map((r) => r.server))]
  const token = (names: string[]) => line(flow, '/photo/token', names)
  const verify = (): Beat => ({
    lane: 1,
    code: line(flow, '/photo/jwks'),
    text: 'ツドイの公開鍵を取得してIDトークンを確認し、会員ID 5としてログインした',
  })
  if (flow === 'password')
    return {
      holders,
      beats: [
        { lane: 0, code: line(flow, '/club_password', ['password']), text: 'クラブのパスワードを、予約サービスの画面から送った' },
        { lane: 1, code: token(['grant_type', 'password']), text: '受け取ったパスワードを、ツドイへ転送した' },
        { lane: 2, code: '200 id_token', text: 'パスワードを確認し、IDトークンを返した' },
        verify(),
      ],
    }
  const begin: Beat[] = [
    { lane: 0, code: line(flow, '/club_login'), text: '「クラブのアカウントでログイン」を押した' },
    { lane: 1, code: `303 ${requestsOf(flow)[1].location!.replace(/\?.*/, '')}`, text: 'ツドイの画面へリダイレクトした' },
  ]
  if (flow === 'cancel')
    return {
      holders,
      beats: [
        ...begin,
        { lane: 0, code: line(flow, '/photo/login', ['choice']), text: 'ツドイの画面で「キャンセル」を押した' },
        { lane: 2, code: line(flow, '/photo/login', [], true), text: 'エラーの名前を付けて、予約サービスへリダイレクトした' },
        { lane: 0, code: line(flow, callback, ['error']), text: 'コールバックURLを開き、エラーの名前を予約サービスに渡した' },
        { lane: 1, code: line(flow, callback, [], true), text: 'ログインさせずに、予約サービスのログイン画面へ戻した' },
      ],
    }
  const back = 'code（認可コード）を付けて、予約サービスへリダイレクトした'
  return {
    holders,
    beats: [
      ...begin,
      ...(flow === 'club'
        ? ([
            { lane: 0, code: line(flow, '/photo/login', ['password']), text: 'クラブのパスワードを、ツドイの画面から送った' },
            { lane: 2, code: line(flow, '/photo/login', [], true), text: `パスワードを確認し、${back}` },
          ] satisfies Beat[])
        : [{ lane: 2, code: line(flow, '/photo/authorize', [], true), text: `ログイン済みなので画面を表示せず、${back}` }]),
      { lane: 0, code: line(flow, callback, ['code']), text: 'コールバックURLを開き、認可コードを予約サービスに渡した' },
      { lane: 1, code: token(['code']), text: '受け取った認可コードを、サーバーからツドイへ送った' },
      { lane: 2, code: '200 id_token', text: '認可コードと、予約サービスのシークレットを確認し、IDトークンを返した' },
      verify(),
    ],
  }
}
export function describeFlow(flow: Flow) {
  const { holders } = flowBeats(flow)
  if (holders.includes('events')) return 'クラブのパスワードが予約サービスとツドイの両方のサーバーに届きました。'
  if (flow === 'cancel') return '認可コードの代わりにエラーの名前が届き、ログインの画面に戻りました。'
  return holders.length
    ? 'クラブのパスワードはツドイだけに届きました。予約サービスが受け取ったのは、認可コードとIDトークンです。'
    : 'ツドイの画面もパスワードの入力もなく、ログインが終わりました。'
}

// ---- 第1節 認可コードの交換 ----
const { parts, payload } = records.flows.token
export const exchanges = [
  { value: 'first', label: 'すぐに送る' },
  { value: 'again', label: '同じ認可コードを2回送る' },
  { value: 'late', label: '61秒後に送る' },
  { value: 'stranger', label: '違うシークレットで送る' },
] as const
export type Exchange = (typeof exchanges)[number]['value']
const statuses: Record<number, string> = { 200: 'OK', 400: 'Bad Request', 401: 'Unauthorized' }
export function exchange(id: Exchange) {
  const { method, path, params, status, error }: Omit<Sent, 'server' | 'location'> & { error?: string } = records.exchange[id]
  const body = error
    ? { error }
    : { access_token: '（ランダムな文字列）', token_type: 'Bearer', expires_in: 600, id_token: `${parts.header}….${parts.payload}….（署名）` }
  return {
    ok: !error,
    request: [
      `${method} ${path}`,
      `Authorization: Basic（events:${id === 'stranger' ? 'でたらめな文字列' : 'シークレット'}）`,
      '',
      ...Object.entries(params).map(([name, value]) => `${name}=${value}`),
    ].join('\n'),
    response: `${status} ${statuses[status]}\n\n${JSON.stringify(body, null, 2)}`,
  }
}
export const describeExchange: Record<Exchange, string> = {
  first: 'IDトークンを受け取りました。',
  again: '1回目で使った認可コードなので、IDトークンを受け取れません。',
  late: '期限の60秒を過ぎたので、IDトークンを受け取れません。',
  stranger: 'シークレットが違うので、IDトークンを受け取れません。',
}

export const idToken = {
  text: `${parts.header}….${parts.payload}….（署名。${parts.signature}文字）`,
  payload: JSON.stringify(payload, null, 2),
}

// ---- 第2・3節 確認する値 ----
export const checks = [
  { id: 'state', label: 'state' },
  { id: 'pkce', label: 'PKCE' },
  { id: 'nonce', label: 'nonce' },
  { id: 'signature', label: '署名' },
  { id: 'iss', label: '発行者（iss）' },
  { id: 'aud', label: '宛先（aud）' },
  { id: 'exp', label: '期限（exp）' },
] as const
export type CheckId = (typeof checks)[number]['id']

/** 予約サービスのログに残った理由と、止めた確認の名前。 */
export const reasons: Record<string, string> = {
  state: 'state',
  code: 'PKCE',
  nonce: 'nonce',
  VerificationError: '署名',
  InvalidIssuerError: '発行者（iss）',
  InvalidAudError: '宛先（aud）',
  ExpiredSignature: '期限（exp）',
}
export const trials = [
  { id: 'owner', name: '担当者本人のログイン', by: '認可コード' },
  { id: 'swap', name: '別の会員が作ったコールバックURLを、担当者が開く', by: '認可コード' },
  { id: 'code', name: '担当者の認可コードを、別の会員が使う', by: '認可コード' },
  { id: 'forged', name: '別の会員が自分で作ったIDトークン', by: 'IDトークン' },
  { id: 'other_service', name: '担当者が別のサービスにログインしたときのIDトークン', by: 'IDトークン' },
  { id: 'other_club', name: '別の団体で、subが同じ会員のIDトークン', by: 'IDトークン' },
  { id: 'old', name: '担当者の1週間前のIDトークン', by: 'IDトークン' },
] as const
export type TrialId = (typeof trials)[number]['id']

const table = Object.fromEntries(
  Object.entries(records.checks.trials).map(([id, row]) => [id, row.split(' ')]),
) as Record<TrialId, string[]>
/** 確認の組み合わせを、記録の番号に変える。 */
const bits = (on: readonly CheckId[]) => records.checks.names.reduce((n, name, i) => n + (on.includes(name as CheckId) ? 2 ** i : 0), 0)

/** codeOnly を付けると、認可コードを送るログインだけにする。 */
export function tryChecks(on: readonly CheckId[], codeOnly = false) {
  return trials.filter((t) => !codeOnly || t.by === '認可コード').map(({ id, name, by }) => {
    const value = table[id][bits(on)]
    const account = people[value]
    return { id, name, by, account, reason: account ? undefined : reasons[value] }
  })
}
export const passed = (on: readonly CheckId[], codeOnly = false) =>
  tryChecks(on, codeOnly).filter((r) => r.id !== 'owner' && r.account).length
export function describeChecks(on: readonly CheckId[], codeOnly = false) {
  const kinds = tryChecks(on, codeOnly).length - 1
  const count = passed(on, codeOnly)
  if (!on.length) return `何も確認しないと、${count}種類の不正なログインがすべて通ります。`
  if (count) return `不正なログインが、あと${count}種類通ります。`
  return on.length === (codeOnly ? 2 : checks.length)
    ? `${kinds}種類の不正なログインをすべて止めました。担当者本人のログインは通ります。`
    : `この組み合わせでも、${kinds}種類の不正なログインはすべて止まります。外した確認と同じ不正なログインを、別の確認が止めているためです。`
}

/** 確認する値、比べる相手、止まるログイン */
export const checkRows = [
  ['state', 'セッションに保存した値', '別の人が始めたログインの続き'],
  ['PKCE', 'ログインを始めたときに届いたハッシュ値（ツドイが比べる）', '別のログインで発行された認可コード'],
  ['nonce', 'セッションに保存した値', '別のログインで発行されたIDトークン'],
  ['署名', 'ツドイの公開鍵', 'ツドイ以外が作ったIDトークン'],
  ['iss', '写真クラブのツドイのURL', '別の団体の会員のIDトークン'],
  ['aud', '予約サービスのclient_id', '別のサービスに発行されたIDトークン'],
  ['exp', '今の時刻', '期限を過ぎたIDトークン'],
]
/** 本人のログインが止まった条件。理由は、予約サービスのログに残ったもの。 */
export const stopReasons = [
  [records.mistakes.tabs[0].reason, '2つのタブでログインを始め、先のタブから戻った', 'ログイン画面から、もう一度始めてもらう'],
  [records.flows.flows.strict.reason, 'セッションのCookieを SameSite=Strict にした', 'Railsのデフォルトの Lax に戻す'],
  [records.mistakes.clock['600'], 'サーバーの時計を、ツドイより10分進めた', '時刻の同期を直す'],
]

// ---- 第4節 会員の探し方 ----
export const ways = [
  { value: 'email', label: 'メールアドレス' },
  { value: 'verified', label: '確認済みのメールアドレス' },
  { value: 'pair', label: '発行者とsub' },
] as const
export type Way = (typeof ways)[number]['value']
type Scene = keyof typeof records.links.ways.email

/** want は、ログインさせてよい会員。空なら、誰としてもログインさせてはいけない。 */
export const scenes: { id: Scene; name: string; want?: number }[] = [
  { id: 'first', name: '担当者が連携する前に、初めてログインする', want: 5 },
  { id: 'changed', name: '担当者がツドイのメールアドレスを変えた後に、ログインする', want: 5 },
  { id: 'claimed', name: '別の会員が、ツドイのメールアドレスを星空クラブの主催者のものに変えた', want: 9 },
  { id: 'reused', name: '退会した担当者のメールアドレスを、次の担当者が引き継いだ' },
  { id: 'registered', name: '管理者が、星空クラブの主催者のメールアドレスを会員のものとして登録した' },
]
export function match(way: Way) {
  return scenes.map(({ id, name, want }) => {
    const { account, organizations = [] }: { account?: number; organizations?: string[] } = records.links.ways[way][id]
    return {
      id,
      name,
      person: account ? people[account] : undefined,
      rosters: organizations.join('、'),
      /** taken は、別の人の画面を開けた場合。stopped は、担当者が本人なのにログインできない場合。 */
      state: account === want ? 'fine' : account ? 'taken' : want === 5 ? 'stopped' : 'fine',
    } as const
  })
}
export function describeWay(way: Way) {
  const rows = match(way)
  const taken = rows.filter((r) => r.state === 'taken').length
  if (taken) return `${taken}つの場面で、別の人のアカウントにログインできました。`
  return '別の人のアカウントにはログインできません。担当者は最初に1回だけ連携の操作が必要です。'
}

// ---- 第5節 退会した人の停止 ----
export const stops = [
  { id: 'required', label: 'クラブのページはツドイでのログインを必須にする' },
  { id: 'short', label: 'ログインの期限を15分にする' },
  { id: 'removed', label: '10:05に担当者が所属を外す' },
  { id: 'notified', label: 'ツドイから停止の通知を受け取る' },
] as const
export type StopId = (typeof stops)[number]['id']
const times: Record<string, string> = { next: '翌日 9:00' }
const outcomes: Record<string, string> = {
  opened: 'ログインしたままの画面で開けた',
  password: '以前のパスワードでログインし直して開けた',
  not_found: '404。写真クラブの担当者ではなくなっている',
  refused: 'ログインし直しても開けない',
}
export function timeline(on: readonly StopId[]) {
  const index = records.stops.names.reduce((n, name, i) => n + (on.includes(name as StopId) ? 2 ** i : 0), 0)
  return records.stops.results[index].split(' ').map((state, i) => ({
    time: times[records.stops.times[i]] ?? records.stops.times[i],
    open: state === 'opened' || state === 'password',
    text: outcomes[state],
  }))
}
export function describeStops(on: readonly StopId[]) {
  const last = timeline(on).findLast((r) => r.open)
  if (!last) return '退会した後は1回も名簿を開けませんでした。'
  if (last.time === times.next) return '退会した翌日も名簿を開けました。'
  return `最後に名簿を開けたのは、退会した後の${last.time}です。その後は開けません。`
}

// ---- 第6節 2段階認証 ----
/** RFC 6238の例のうち3つ */
export const codeRows = records.codes.rfc
  .slice(0, 3)
  .map(({ seconds, step, code }) => [seconds.toLocaleString('ja-JP'), step.toLocaleString('ja-JP'), code])
const { type, challenge, origin } = records.flows.passkey.client
export const signedData = JSON.stringify({ type, challenge, origin }, null, 2)
export const windows = [
  { value: '0', label: 'ずれを許さない' },
  { value: '1', label: '前後1つ（30秒）' },
  { value: '2', label: '前後2つ（60秒）' },
] as const
export type Window = (typeof windows)[number]['value']
type Shown = { code: string; accepted: boolean }
const clocks = records.codes.windows as unknown as Record<Window, Record<string, Shown>>
/** スマートフォンの時計が offset 秒ずれているときの、表示されるコードと受け付けた結果 */
export const shownCode = (window: Window, offset: number) => clocks[window][offset]
/** サーバーが受け付けるコード。10時0分15秒を含む30秒間を中央に、前後を並べる。 */
export const validCodes = (window: Window) =>
  Array.from({ length: 2 * Number(window) + 1 }, (_, i) => (i - Number(window)) * 30).map((offset) => ({
    offset,
    code: clocks[window][offset].code,
  }))
export function describeCode(window: Window, offset: number) {
  const { accepted } = shownCode(window, offset)
  const count = validCodes(window).length
  return accepted
    ? `受け付けます。同じ時刻に使えるコードは${count}個です。`
    : `受け付けません。サーバーが受け付ける${count}個のコードに含まれていません。`
}

export function reuse(recorded: boolean) {
  return records.codes.reuse[`${recorded}`].map(({ roster }, i) => ({
    who: i ? '別のブラウザから、同じコードを送った人' : '主催者（会員ID 4）',
    ok: roster === 200,
    text: roster === 200 ? 'ログインし、名簿を開けた' : 'ログインできず、名簿を開けなかった',
  }))
}
export const describeReuse = (recorded: boolean) =>
  recorded
    ? '1回使ったコードは30秒以内でも受け付けません。'
    : '主催者が使ったコードで、別の人もログインできました。'

export const methods = [
  { value: 'password', label: 'パスワードだけ' },
  { value: 'totp', label: 'パスワードと確認コード' },
  { value: 'passkey', label: 'パスキー' },
] as const
export type Method = (typeof methods)[number]['value']
/** 偽の画面に渡った値と、それを本物の予約サービスへ送った結果 */
export function phish(method: Method) {
  if (method === 'passkey') {
    const { name } = records.flows.passkey.fake
    return { given: [], sent: `送る値がない。偽の画面でパスキーを使おうとすると、ブラウザが ${name} を返した`, ok: false }
  }
  const given = ['メールアドレス', 'パスワード', ...(method === 'totp' ? ['スマートフォンに表示された6桁のコード'] : [])]
  const ok = records.codes.relayed[method] === 200
  return { given, sent: ok ? '主催者としてログインし、名簿を開けた' : 'ログインできなかった', ok }
}
export function describePhish(method: Method) {
  if (!phish(method).ok) return 'パスキーは登録したサイトでだけ使えるので、偽の画面には何も渡りません。'
  return method === 'totp'
    ? '入力された確認コードをすぐに送れば、偽の画面を作った人もログインできます。'
    : '入力されたパスワードで、偽の画面を作った人もログインできます。'
}

// ---- 第7節 実装の選び方 ----
const own = '自分で書く'
const set = 'サービスの設定'
export const approaches = ['この章のコード', 'gemを加える', '認証サービス'] as const
interface Job {
  value: string
  label: string
  /** 必要なことと、approaches の順に並べた担当 */
  tasks: [string, string, string, string][]
  choice: string
}
const linked: Job['tasks'] = [
  ['会員との連携', own, own, own],
  ['名簿を開く権限', own, own, own],
  ['退会した人の停止', own, own, own],
]
export const jobs = [
  {
    value: 'code',
    label: '管理者に確認コードを求める',
    tasks: [
      ['6桁のコードの計算', own, 'rotp', set],
      ['使ったコードの記録と、回数の上限', own, own, set],
      ['リカバリーコード', own, own, set],
      ['スマートフォンをなくした人の本人確認', '手順を決める', '手順を決める', '手順を決める'],
    ],
    choice: 'ふだんは認証ジェネレーターで作ったログインにrotpを加えます。',
  },
  {
    value: 'club',
    label: '写真クラブだけが使う',
    tasks: [['ツドイへのリダイレクトと、IDトークンの確認', own, 'OmniAuthの設定', set], ...linked],
    choice: 'ふだんはOmniAuthを加えます。連携、権限、停止はどの方法でも自分で書きます。',
  },
  {
    value: 'clubs',
    label: '30の団体が別々に使う',
    tasks: [
      ['団体ごとのログイン先と鍵の管理', own, own, set],
      ['OpenID Connectを使う団体のログイン', own, 'OmniAuthの設定', set],
      ['SAMLを使う団体のログイン', own, 'omniauth-samlの設定', set],
      ['会員の追加と停止を受け取るAPI（SCIM）', own, 'scimitarの設定', set],
      ...linked,
    ],
    choice: '自分で書いて保守する部分が増えます。認証サービスの料金と比べて決めます。',
  },
] as const satisfies readonly Job[]
export type JobId = (typeof jobs)[number]['value']
export const jobOf = (id: JobId): Job => jobs.find((job) => job.value === id)!
/** 自分で書くことの数を、方法ごとに数える。 */
export const countOwn = (id: JobId) => approaches.map((_, i) => jobOf(id).tasks.filter((task) => task[i + 1] === own).length)
