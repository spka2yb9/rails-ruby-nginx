import records from '../../../examples/club_site/records.json'

export const clubData = records

/** 漏えいしたパスワードへの対策 */
export type Guard = 'now' | 'lock' | 'length' | 'leaked' | 'login'
export const guards: { value: Guard; label: string }[] = [
  { value: 'now', label: '今の設定' },
  { value: 'lock', label: '5回でロック' },
  { value: 'length', label: '15文字以上' },
  { value: 'leaked', label: '登録のときに照合' },
  { value: 'login', label: 'ログインのときに照合' },
]
export type Outcome = 'in' | 'refused' | 'locked' | 'mailed'
interface Attack {
  tried: number
  result: string
}
interface Victim {
  refused: boolean
  guess: Attack
  owner: string
  list?: Attack
}
/** 会員サイトに登録しようとするパスワードと、カメラの通販サイトのパスワードとの関係 */
const passwords: Record<string, { text: string; shop: string }> = {
  青木: { text: 'ilovephotography', shop: '通販サイトと同じ' },
  伊藤: { text: 'photo2019', shop: '通販サイトと同じ' },
  小林: { text: 'asagiri-kogen-0815', shop: '通販サイトと同じ' },
  佐藤: { text: 'camera123', shop: '通販サイトの会員ではない' },
  田中: { text: 'sorairo-tegami-to-kasa', shop: '通販サイトとは別' },
}
export const victims = (guard: Guard) =>
  Object.entries(records.attacks[guard].rows as Record<string, Victim>).map(([name, row]) => ({ name, ...passwords[name], ...row }))

const outcomes: Record<Outcome, string> = {
  in: 'ログインされた',
  refused: 'ログインされない',
  locked: 'ロックされた',
  mailed: '再設定のメールを送った',
}
/** 20個のパスワードを順番に試した結果。途中で終わったときは、何個目かを付ける。 */
export const guessText = ({ tried, result }: Attack) => (tried < 20 ? `${tried}個目で` : '') + outcomes[result as Outcome]
export const listText = (list?: Attack) => (list ? outcomes[list.result as Outcome] : '漏れていない')
export const opened = (attack?: Attack) => attack?.result === 'in'

export const guardResults: Record<Guard, string> = {
  now: '漏れた組では3人が1回でログインされました。順番に試す攻撃では、短いパスワードを使う2人がログインされました。',
  lock: '順番に試す攻撃は止まりましたが、5人とも本人までログインできなくなりました。漏れた組では、今の設定と同じ3人がログインされました。',
  length: '伊藤さんと佐藤さんは、登録のときにエラーになりました。漏れた組では、15文字以上のパスワードを使う2人がログインされました。',
  leaked: '3人が登録のときにエラーになり、別のパスワードを選びました。パスワードがまだ一覧にない小林さんだけは、漏れた組でログインされました。',
  login: '登録済みのパスワードが一覧にある3人は、ログインを止めて再設定のメールを送りました。パスワードが一覧にない小林さんは、漏れた組でログインされました。',
}

/** Pwned Passwordsに送ったリクエストと、返ってきた行の一部 */
const { digest, host, path, lines, count, near } = records.attacks.leaked.lookups.ilovephotography
export const lookup = { lines, count }
export const exchange = `計算したSHA-1の値
${digest.slice(0, 5)} ${digest.slice(5)}

送ったリクエスト
GET https://${host}${path}

返ってきた${lines.toLocaleString('ja-JP')}行のうちの3行
${near.join('\n')}`
export const silent = records.attacks.leaked.silent

/** 担当者からの依頼 */
export type Request = 'timeout' | 'landing' | 'name'
export const requests: { value: Request; label: string }[] = [
  { value: 'timeout', label: '操作がないときの期限' },
  { value: 'landing', label: 'ログインした後の画面' },
  { value: 'name', label: '名前の保存' },
]
const { now, timeout, landing, landing_only, name } = records.requests
const pages: Record<string, string> = { '/reservations': '予約の一覧', '/users/sign_in': 'ログイン画面' }
const page = (path: string) => pages[path] ?? path
const moved = ({ location }: { location: string }) => location
/** 依頼ごとに、同じ操作をした結果を並べる。 */
export const requestTables: Record<Request, { columns: string[]; rows: string[][]; result: string }> = {
  timeout: {
    columns: ['操作', '今の設定', '30分の期限を付ける'],
    rows: [
      ['ログインしてから29分後に開く', page(now.timeout.plain[0]), page(timeout.timeout.plain[0])],
      ['さらに31分後に開く', page(now.timeout.plain[1]), page(timeout.timeout.plain[1])],
      ['「ログインしたままにする」を選び、同じように31分空けて開く', page(now.timeout.remember[1]), page(timeout.timeout.remember[1])],
    ],
    result: '31分空けると、ログイン画面に移りました。「ログインしたままにする」を選んだ人には、期限が適用されていません。',
  },
  landing: {
    columns: ['操作', '今の設定', '一覧のURLだけを返す', '保存したURLを先に使う'],
    rows: [
      ['ログイン画面を開いてログインする', ...[now, landing_only, landing].map((r) => moved(r.landing.direct))],
      ['/reservations/1 を開こうとして、ログインする', ...[now, landing_only, landing].map((r) => moved(r.landing.asked))],
    ],
    result: '一覧のURLだけを返すと、予約の詳細を開こうとした人まで一覧に移ります。',
  },
  name: {
    columns: ['確認したもの', '今の設定', ':name を許可する'],
    rows: [
      ['保存された名前', now.name.saved ?? 'NULL', name.name.saved ?? 'NULL'],
      ['開発環境のログ', now.name.log ?? '警告なし', name.name.log ?? '警告なし'],
    ],
    result: '許可していない項目は保存されません。登録は成功するので、画面を見ただけでは気づけません。',
  },
}
