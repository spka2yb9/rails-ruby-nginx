import record from '../../../examples/leak_check/records.json'
import { clock } from './timeline'

export { record }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))
/** 「12 22:41:20」を「7月12日22時41分20秒」に直す。 */
export function when(text: string) {
  const [day, time] = text.split(' ')
  const second = Number(time.slice(6))
  return `7月${Number(day)}日${clock(time.slice(0, 5))}${second ? `${second}秒` : ''}`
}
/** 見られた可能性を調べる、誰のものか分からないIPアドレス */
export const stranger = '198.51.100.23'

/* 停止と証拠保全 */
export type Order = 'late' | 'stop' | 'save'
export const orders = pick<Order>([
  ['late', '調べ終えてから止める'],
  ['stop', 'すぐに止める'],
  ['save', '記録を保存してから止める'],
])
type Step = { at: string; key: string; status?: number; rows?: number }
const refused = (status?: number) => status === 401
const events: Record<string, (s: Step, logins: number) => string[]> = {
  save: (_, logins) => ['調査担当', 'ログイン記録とトークンのハッシュ値を保存する', logins ? `ログイン記録は${logins}件` : 'どちらも残っていない'],
  token: () => ['調査担当', '漏れたトークンを使えなくする', '完了'],
  account: () => ['調査担当', '主催者のパスワードを変え、ログイン記録を削除する', '完了'],
  apply: ({ status }) => [
    stranger,
    'トークンを使って申し込みを送る',
    refused(status) ? `${status}で拒否` : `${status}（メールアドレスの持ち主が会員だと伝わった）`,
  ],
  roster: ({ status, rows }) => [
    stranger,
    '主催者としてログインしたまま、天体観測会の名簿を開く',
    refused(status) ? `${status}で拒否` : `${status}（${rows}人の名簿を返した）`,
  ],
}
export const orderOf = (way: Order) => record.orders.find((o) => o.way === way)!
export function orderResult(way: Order) {
  const { steps, logins, digest } = orderOf(way)
  const leaked = steps.filter((s) => 'status' in s && !refused(s.status)).length
  const kept = logins > 0 && digest
  return {
    ok: !leaked && kept,
    rows: steps.map((s) => [clock(s.at), ...events[s.key](s, logins)]),
    text:
      (leaked ? `止めるまでに届いた${leaked}件のリクエストに、会員や参加者の情報を返しました。` : '2件のリクエストを拒否しました。') +
      (kept ? `ログイン記録${logins}件とハッシュ値${leaked ? 'は' : 'も'}残っています。` : 'ログイン記録もハッシュ値も残っていません。'),
  }
}

/* ローテーションと失効 */
export type Change = 'none' | 'token' | 'password' | 'logins' | 'secret'
export const changes = pick<Change>([
  ['none', '何も変えない'],
  ['token', 'トークンを再発行'],
  ['password', 'パスワードも変更'],
  ['logins', 'ログイン記録も削除'],
  ['secret', 'secret_key_baseも変更'],
])
const uses = [
  ['token', '漏れたトークンで申し込みを送る'],
  ['password', '漏れたパスワードでログインする'],
  ['cookie', 'ログイン済みのCookieで名簿を開く'],
  ['fresh', '案内サイトが、新しいトークンで申し込みを送る'],
  ['member', '森さんが、ログイン済みのCookieで自分の予約を開く'],
] as const
const changeTexts: Record<Change, string> = {
  none: '漏れたトークン、パスワードと、ログイン済みのCookieのどれも使えます。',
  token: '漏れたトークンは使えなくなりました。主催者のアカウントはまだ使えます。',
  password: '漏れたパスワードは使えなくなりました。ログイン済みのCookieではまだ名簿を開けます。',
  logins: 'トークン、パスワード、Cookieのどれも使えなくなりました。森さんはログインしたままです。',
  secret: '森さんもログアウトしました。ほかの参加者も全員ログインし直すことになります。',
}
export function changeResult(change: Change) {
  const found = record.rotation.find((r) => r.step === change)!
  return {
    ok: change === 'logins',
    rows: uses.map(([key, label]) => {
      const status = found[key]
      return [label, status ? (refused(status) ? '使えない' : '使える') : '発行していない', status ? String(status) : '']
    }),
    text: changeTexts[change],
  }
}

/* 権限とアクセスログ */
/** ロードバランサーのログを、送信元、ステータスコード、URLごとに数えた結果 */
export const requests = record.requests.split('\n').map((line) => {
  const [count, from, status, method, path] = line.trim().split(' ')
  return { count: Number(count), from, status: Number(status), request: `${method} ${path}` }
})
const from = (address: string, request: string) => requests.filter((r) => r.from === address && r.request === request)
export type Credential = 'token' | 'host'
export const credentials = pick<Credential>([
  ['token', 'APIトークン'],
  ['host', '主催者のアカウント'],
])
export type Look = 'scope' | 'both'
export const looks = pick<Look>([
  ['scope', '権限の範囲だけ'],
  ['both', 'アクセスログと照合する'],
])
const operations: Record<Credential, readonly (readonly [key: string, label: string, request: string, read: string])[]> = {
  token: [
    ['meteor', '流星群の観測会に申し込む', 'POST /api/v1/events/12/reservations', '1人が会員だと伝わった。予約は登録していない'],
    ['night', '天体観測会に申し込む', 'POST /api/v1/events/7/reservations', '使われた記録はない'],
    ['photo', '写真教室に申し込む', 'POST /api/v1/events/8/reservations', '許可していない'],
  ],
  host: [
    ['meteor', '流星群の観測会の名簿を開く', 'GET /events/12/roster', `${record.people.views}人の予約番号と名前を返した`],
    ['night', '天体観測会の名簿を開く', 'GET /events/7/roster', '止めた後のリクエストで、名簿は返していない'],
    ['photo', '写真教室の名簿を開く', 'GET /events/8/roster', '拒否したので、名簿は返していない'],
    ['ticket', '参加者の予約を開く', 'GET /reservations/5002', '許可していない'],
    ['proxy', '参加者の代わりに申し込む', 'POST /host/events/7/reservations', '使われた記録はない'],
  ],
}
const denied = (status: number) => status === 401 || status === 404
export function scopeResult(credential: Credential, look: Look) {
  const allowed: Record<string, number> = record.scope[credential]
  const found = operations[credential].map(([key, label, request, read]) => {
    const log = from(stranger, request)
    const seen = log.length ? log.map((r) => `${r.status}が${r.count}件`).join('、') : '0件'
    const status = allowed[key]
    return look === 'scope'
      ? [label, `${denied(status) ? 'なし' : 'あり'}（${status}）`, 'まだ調べていない', denied(status) ? '許可していない' : '使われたおそれがある']
      : [label, `${denied(status) ? 'なし' : 'あり'}（${status}）`, seen, read]
  })
  const texts: Record<Credential, Record<Look, string>> = {
    token: {
      scope: '2つのイベントに申し込めます。実際に使われたかはまだ分かりません。',
      both: '予約は1件も登録していません。409を返した1人については会員だと伝わりました。',
    },
    host: {
      scope: `2つの名簿を開けます。7月12日の夜の時点で、合わせて${record.people.scope}人の予約番号と名前が載っていました。`,
      both: `流星群の観測会の名簿を、${record.views.length}回返していました。天体観測会の名簿を返した記録はありません。`,
    },
  }
  return { rows: found, text: texts[credential][look] }
}
const senders: Record<string, string> = {
  '203.0.113.10': '案内サイトのサーバー',
  '192.0.2.15': '主催者の事務所',
  [stranger]: '分からない',
}
/** 7月12日からのログイン記録と、同じ時刻にログインした送信元 */
export const loginRows = () => record.logins.filter((l) => l.time >= '12').map((l) => [when(l.time), l.address, senders[l.address]])

/* 確認した影響と疑い */
export type Count = keyof typeof record.people
export const counts = pick<Count>([
  ['now', '今の名簿'],
  ['last', '最後に開かれた時刻の名簿'],
  ['views', '3回を合わせた名簿'],
  ['scope', '読めた可能性がある全員'],
])
/** 選び方によって、連絡する相手に入るかどうかが変わる人だけを並べる。 */
export function countResult(count: Count) {
  const { people, gone, night, views } = record
  const missing = Math.max(people.views - people[count], 0)
  const extra = Math.max(people[count] - people.views, 0)
  const included = (yes: boolean) => (yes ? '入る' : '入らない')
  return {
    ok: count === 'views',
    people: people[count],
    rows: [
      ...gone.map(({ id, at }) => [String(id), '流星群の観測会', when(at), 'ある', included(!missing || (count === 'last' && at > views.at(-1)!.time))]),
      ...night.map((id) => [String(id), '天体観測会', 'キャンセルしていない', 'ない', included(extra > 0)]),
    ],
    text: missing
      ? `名簿を見られた${missing}人に、連絡が届きません。`
      : extra
        ? `名簿を開かれた記録がない、天体観測会の${extra}人も入ります。`
        : '3回のどれかで名簿に載っていた全員が入り、記録がない人は入りません。',
  }
}

/* 再開の条件 */
export type Restart = 'token' | 'address'
export const restarts = pick<Restart>([
  ['token', '新しいトークンだけ'],
  ['address', '送信元のIPアドレスも確認する'],
])
const calls = [
  ['guide', '案内サイトのサーバー', '203.0.113.10', '新しいトークン'],
  ['old', '知らない送信元', stranger, '漏れたトークン'],
  ['cookie', '知らない送信元', stranger, '前にログインしたCookie'],
  ['again', '知らない送信元', stranger, '新しいトークン（もう一度漏れた場合）'],
  ['added', '案内サイトが追加したサーバー', '203.0.113.12', '新しいトークン'],
] as const
export const restartOf = (way: Restart) => record.restart.find((r) => r.way === way)!
export function restartResult(way: Restart) {
  const found = restartOf(way)
  return {
    ok: found.again === 403,
    rows: calls.map(([key, who, address, what]) => [who, address, what, found[key] === 201 ? '201（予約を登録した）' : `${found[key]}で拒否`]),
    text:
      found.again === 403
        ? 'トークンがもう一度漏れても、知らない送信元からは使えません。案内サイトがサーバーを追加するときは、先に登録が必要です。'
        : 'トークンがもう一度漏れると、知らない送信元からも予約を登録できます。',
  }
}
export const auditRows = () => record.audit.map((a) => [when(a.time), String(a.account), a.address, String(a.event), `${a.people}人`])
