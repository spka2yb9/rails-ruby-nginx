import { extractRegion } from '../../components/code'
import records from '../../../examples/existing_auth/records.json'

export type Step = 'guest' | 'wrong' | 'login' | 'open' | 'reset' | 'after_reset' | 'logout'
export type Maker = 'own' | 'generated' | 'devise'
interface Entry {
  request?: string
  status?: number
  location?: string
  session?: Record<string, unknown>
  kept?: string[]
  sql: string[]
  calls: string[][]
}
export const authData = records
const apps = records.apps as unknown as Record<Maker, Record<Step, Entry>>
export const pickAuth = (maker: Maker, step: Step) => apps[maker][step]

export const authSteps: { value: Step; label: string }[] = [
  { value: 'guest', label: '未ログイン' },
  { value: 'wrong', label: '違うパスワード' },
  { value: 'login', label: 'ログイン' },
  { value: 'open', label: 'ログイン後' },
  { value: 'reset', label: '別の端末で再設定' },
  { value: 'after_reset', label: '再設定後' },
  { value: 'logout', label: 'ログアウト' },
]
export const makers: { id: Maker; name: string }[] = [
  { id: 'own', name: 'この章で書いたコード' },
  { id: 'generated', name: '認証ジェネレーター' },
  { id: 'devise', name: 'Devise' },
]
export const summaries: Record<Step, string> = {
  guest: 'この章のコードは401だけを返します。ほかの2つは、開こうとしたURLを保存してログイン画面へ移ります。',
  wrong: 'どの実装でも、会員を検索した後にパスワードが一致しなかったので、ログイン状態を保存していません。',
  login: 'Deviseだけは行を追加せず、会員IDとダイジェストの一部をセッションに保存します。',
  open: '左の2つはログイン記録の行から会員を取得します。Deviseはセッションの会員IDで検索します。',
  reset: '左の2つは会員のログイン記録をすべて削除します。Deviseが更新するのはusersテーブルだけです。',
  after_reset: 'どの実装でもログインし直しになります。Deviseでは、保存した値が新しいダイジェストと一致しません。',
  logout: '左の2つはこの端末のログイン記録を削除します。Deviseはセッションの値を削除するだけです。',
}

export const requestOf = ({ request }: Entry) => request ?? 'Account#replace_password!'
export function answerOf({ status, location }: Entry) {
  if (!status) return 'モデルのメソッドを直接実行'
  return status + (location ? '　' + location + ' へ移動' : status === 422 ? '　ログイン画面を再表示' : '')
}

/** 比べるときに要らない部分（BEGINとCOMMIT、テーブル名の繰り返し、作成日時と更新日時、INSERTの値、LIMIT 1）を省く。 */
export const sqlOf = ({ sql }: Entry) =>
  sql
    .filter((s) => !/^(BEGIN|COMMIT)$/.test(s))
    .map((s) =>
      s
        .replaceAll('`', '')
        .replace(/\b(logins|accounts|sessions|users|reservations)\./g, '')
        .replace(/( ORDER BY id ASC)? LIMIT 1$/, '')
        .replace(/, created_at, updated_at|, updated_at = '（日時）'| VALUES \(.*/g, ''),
    )

/** この操作の後に、ブラウザに残っているログインの情報。 */
export function keptOf({ session = {}, kept = [] }: Entry) {
  const inSession = Object.entries(session).map(([key, value]) => {
    const shown = typeof value === 'string' ? value.replace(/^https:\/\/localhost/, '…') : JSON.stringify(value)
    return { place: 'セッション', text: `${key} = ${shown}` }
  })
  const inCookie = kept.filter((name) => /^(session_id|remember_user_token)$/.test(name)).map((name) => ({ place: 'Cookie', text: name }))
  return [...inSession, ...inCookie]
}

/** 再設定用のリンクを、条件を変えて使った記録。 */
export type LinkState = 'fresh' | 'expired' | 'used' | 'rewritten'
interface LinkAnswer {
  status: number
  location?: string
}
interface LinkUse {
  opened: LinkAnswer
  sent: LinkAnswer
  message: string
  changed: boolean
}
export const linkStates: { value: LinkState; label: string }[] = [
  { value: 'fresh', label: '作った直後' },
  { value: 'expired', label: '期限を過ぎた後' },
  { value: 'used', label: '一度使った後' },
  { value: 'rewritten', label: '書き換えた後' },
]
/** 条件ごとに、認証ジェネレーターとDeviseのアプリで変えたことと、記録から分かること。 */
const linkCases: Record<LinkState, { when: [string, string]; result: string }> = {
  fresh: { when: ['作った直後', '作った直後'], result: 'どちらのアプリでも、新しいパスワードに変わりました。' },
  expired: {
    when: ['作ってから15分後', '作ってから6時間と1秒後'],
    result: 'どちらもパスワードは変わりません。ただし、Deviseは入力画面を表示し、送信された後でエラーにします。',
  },
  used: {
    when: ['パスワードを変えた後', 'パスワードを変えた後'],
    result: 'どちらもパスワードは変わりません。認証ジェネレーターではソルトが変わり、Deviseでは保存したハッシュ値が削除されています。',
  },
  rewritten: {
    when: ['会員IDを別の会員のIDに変更', '1文字を別の文字に変更'],
    result: 'どちらもパスワードは変わりません。認証ジェネレーターでは署名が、Deviseではハッシュ値が一致しません。',
  },
}
export const pickLink = (maker: 'generated' | 'devise', state: LinkState): LinkUse => records.apps[maker].links[state]
const linkAnswer = ({ status, location }: LinkAnswer) =>
  status + '　' + (location ? location + ' へ移動' : status === 422 ? '入力画面を再表示' : '入力画面を表示')
export function linkResult(state: LinkState) {
  const uses = [pickLink('generated', state), pickLink('devise', state)]
  return {
    result: linkCases[state].result,
    rows: [
      ['リンクの条件', ...linkCases[state].when],
      ['リンクを開く', ...uses.map(({ opened }) => linkAnswer(opened))],
      ['新しいパスワードを送信する', ...uses.map(({ sent }) => linkAnswer(sent))],
      ['画面のメッセージ', ...uses.map(({ message }) => message)],
      ['パスワード', ...uses.map(({ changed }) => (changed ? '変わった' : '変わらない'))],
    ],
  }
}

const ownFiles: Record<string, string> = {
  MemberController: 'member_controller.rb',
  LoginsController: 'logins_controller.rb',
}
const methods: { name: string; step: Step; at: Record<Maker, string> }[] = [
  { name: '会員の照合', step: 'login', at: { own: 'create', generated: 'create', devise: 'valid_password?' } },
  { name: 'ログイン状態の保存', step: 'login', at: { own: 'create', generated: 'start_new_session_for', devise: 'serialize_into_session' } },
  { name: 'リクエストごとの確認', step: 'open', at: { own: 'require_account', generated: 'require_authentication', devise: 'authenticate_user!' } },
  { name: '未ログインのとき', step: 'guest', at: { own: 'require_account', generated: 'request_authentication', devise: 'respond' } },
  { name: 'ログアウト', step: 'logout', at: { own: 'destroy', generated: 'destroy', devise: 'destroy' } },
]
/** 5つの処理が書いてあるファイルとメソッド。ファイルは、操作したときの記録から探す。 */
export const processes = methods.map(({ name, step, at }) => [
  name,
  ...makers.map(({ id }) => {
    const [method, path] = pickAuth(id, step).calls.find(([call]) => call.endsWith('#' + at[id]))!
    return `${ownFiles[method.split('#')[0]] ?? path.split('/').pop()} の ${at[id]}`
  }),
])

/** 生成されたコードから、指定したメソッドだけを取り出し、左の空白を詰める。 */
export const methodsOf = (code: string, names: string[]) =>
  extractRegion(names.map((name) => code.match(new RegExp(`^( *)def ${name}\\b[\\s\\S]*?^\\1end$`, 'm'))![0]).join('\n\n'))

const { authentication } = records.files
export const checkCode = methodsOf(authentication, ['require_authentication', 'resume_session', 'find_session_by_cookie', 'request_authentication'])
/** 幅に収まるように、長い2行だけを途中で改行する。 */
export const loginCode = methodsOf(authentication, ['start_new_session_for', 'terminate_session'])
  .replace(/create!\((.*?)\)\.tap/, 'create!(\n    $1\n  ).tap')
  .replace(/= \{ (.*) \}/, '= {\n      $1\n    }')
/** 新しいパスワードを保存するメソッド。 */
export const updateCode = methodsOf(records.files.passwords, ['update']).replace(', alert:', ',\n      alert:')
/** 再設定用のリンクを確認するメソッド。 */
export const linkCode = methodsOf(records.files.passwords, ['set_user_by_token']).replace(', alert:', ',\n    alert:')

/** 認証ジェネレーターの出力のうち、本文で読むファイルの行。 */
export const generatedFiles = records.generator
  .filter((line) => /^ +(create|insert|route) /.test(line) && !/test\/|mailer|channels\//.test(line))
  .map((line) => line.replace(/^ +/, '').replace(/^(\w+) +/, (_, verb: string) => verb.padEnd(8)))
  .join('\n')
