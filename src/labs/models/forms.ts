import records from '../../../examples/event_forms/records.json'
import type { Example } from '../windows/trial'
import type { Columns, SqlStep, Tables } from './rows'

type Said = [string, 'good' | 'bad']
type Sent = Record<string, string>
const data = records as unknown as {
  fields: { type: string; name: string; value: string }[]
  saves: { sent: Record<Input, Sent[]>; runs: Record<Saving, Record<Input, SaveRun>> }
  permits: { tables: Columns; sent: Record<Edit, Sent[]>; lists: Record<Permit, string>; runs: Record<Permit, Record<Edit, PermitRun>> }
  checks: { runs: Record<Check, Record<Change, CheckRun>> }
  signups: { tables: Columns; runs: Record<Way, Record<Situation, Stage[]>> }
  specs: Record<Place, Example[]>
}
interface Run {
  before: Tables
  after: Tables
}

/** イベントID 7の行だけを、event_id を省いて返す。 */
const own = (t: Tables): Tables => ({
  schedule_items: t.schedule_items.filter((r) => r[1] === '7').map(([id, , ...rest]) => [id, ...rest]),
})
export const ownColumns: Columns = { schedule_items: ['id', 'starts_at', 'title'] }
const same = (run: Run) => JSON.stringify(run.before) === JSON.stringify(run.after)

/* 1行ずつ保存する場合と、まとめて保存する場合 */
export const savings = [
  { value: 'rows', label: '1行ずつ保存' },
  { value: 'top', label: 'まとめて保存' },
  { value: 'each', label: 'まとめて保存し、行ごとに表示' },
] as const
export const inputs = [
  { value: 'blank', label: '2行目の内容が空' },
  { value: 'good', label: '3行とも正しい' },
] as const
export type Saving = (typeof savings)[number]['value']
export type Input = (typeof inputs)[number]['value']
interface SaveRun extends Run {
  status: number
  steps: SqlStep[]
  screen?: { errors: string[]; rows: { starts_at: string; title: string; errors: string[] }[] }
}

/** BEGIN から COMMIT か ROLLBACK までを、1つのトランザクションとしてまとめる。 */
export function transactions(steps: SqlStep[]) {
  const found: { sql: string[]; end: string }[] = []
  for (const { sql } of steps) {
    if (sql === 'BEGIN') found.push({ sql: [], end: '' })
    else if (/^(COMMIT|ROLLBACK)$/.test(sql)) found.at(-1)!.end = sql
    else if (/^(INSERT|UPDATE|DELETE)/.test(sql)) found.at(-1)!.sql.push(sql)
  }
  return found
}
export function pickSave(saving: Saving, input: Input) {
  const run = data.saves.runs[saving][input]
  return { ...run, before: own(run.before), after: own(run.after), transactions: transactions(run.steps) }
}
export function describeSave(saving: Saving, input: Input): Said {
  const run = pickSave(saving, input)
  if (run.status === 303) return [`3行とも保存しました。トランザクションは${run.transactions.length}つです。`, 'good']
  if (!same(run)) return ['入力画面に戻りましたが、2つの行が変わっています。入力した内容も残っていません。', 'bad']
  return saving === 'top'
    ? ['1行も変わらず、入力した内容が残りました。ただし、どの行を直せばよいかが分かりません。', 'bad']
    : ['1行も変わらず、入力した内容が残りました。直す行も分かります。', 'good']
}
/** 1行目の入力欄。fields_for が作った名前と値 */
export const firstRow = data.fields.filter((f) => f.name.includes('[0]'))

/* 許可する項目 */
export const permits = [
  { value: 'no_id', label: 'id がない' },
  { value: 'screen', label: '画面の項目だけ' },
  { value: 'event_id', label: 'event_id も許可' },
  { value: 'single', label: '内側の [ ] がない' },
] as const
export const edits = [
  { value: 'edit', label: '2行目の時刻を変える' },
  { value: 'remove', label: '3行目を削除する' },
  { value: 'photo', label: '写真教室の行のIDを送る' },
  { value: 'move', label: 'event_id も送る' },
] as const
export type Permit = (typeof permits)[number]['value']
export type Edit = (typeof edits)[number]['value']
interface PermitRun extends Run {
  status: number
  permitted: string[][]
  writes: string[]
}
export function pickPermit(permit: Permit, edit: Edit) {
  const run = data.permits.runs[permit][edit]
  const sent = data.permits.sent[edit]
  const columns = ['id', 'starts_at', 'title', ...['_destroy', 'event_id'].filter((c) => sent.some((row) => c in row))]
  const kept = new Set(run.permitted.flat())
  return {
    ...run,
    list: `schedule_items_attributes: ${data.permits.lists[permit]}`,
    columns: data.permits.tables,
    sent: { columns: columns.map((name) => ({ name, kept: kept.has(name) })), rows: sent.map((row) => columns.map((c) => row[c] ?? '')) },
  }
}
export function describePermit(permit: Permit, edit: Edit): Said {
  const run = data.permits.runs[permit][edit]
  if (run.status === 404) return ['404になりました。写真教室の行も、天体観測会の行も変わっていません。', 'good']
  if (permit === 'single') return ['更新に成功したときと同じ303ですが、行は1つも変わっていません。', 'bad']
  if (permit === 'no_id') return [`行を更新せず、${run.writes.length}行を追加しました。`, 'bad']
  if (permit === 'event_id' && edit === 'move')
    return ['「星座の話」が、別の主催者が担当する写真教室の進行表へ移りました。', 'bad']
  if (edit === 'move') return ['event_id は取り除かれ、行は変わっていません。', 'good']
  return [edit === 'edit' ? '2行目だけを更新しました。' : '3行目だけを削除しました。', 'good']
}

/* 行どうしの比較 */
export const checks = [
  { value: 'none', label: '確認しない' },
  { value: 'uniqueness', label: '行の uniqueness' },
  { value: 'event', label: 'イベントの validate' },
] as const
export const changes = [
  { value: 'same', label: '2行とも20:00にする' },
  { value: 'swap', label: '2行の時刻を入れ替える' },
  { value: 'replace', label: '1行を削除し、同じ時刻の行を追加する' },
] as const
export type Check = (typeof checks)[number]['value']
export type Change = (typeof changes)[number]['value']
interface CheckRun extends Run {
  value: boolean
  steps: SqlStep[]
  rows: { title: string; errors: string[] }[]
}
export function pickCheck(check: Check, change: Change) {
  const run = data.checks.runs[check][change]
  return {
    ...run,
    start: own(run.before),
    after: own(run.after),
    // 行を読み込むSELECT文は、確認にも保存にも関係しないので省く。
    steps: run.steps.filter((s) => !/^SELECT (?!1)/.test(s.sql)).map((s) => (s.rows ? { ...s, rows: own(s.rows) } : s)),
    errors: run.rows.filter((r) => r.errors.length),
  }
}
export function describeCheck(check: Check, change: Change): Said {
  const { value, errors } = pickCheck(check, change)
  if (change === 'same')
    return value
      ? ['20:00の行が2つ保存されました。', 'bad']
      : [`保存しませんでした。${errors.length}つの行にエラーが付きました。`, 'good']
  return value
    ? ['保存しました。同じ時刻の行はありません。', 'good']
    : [`保存した後の時刻は重ならないのに、${errors.length}つの行がエラーになりました。`, 'bad']
}

/* 会員登録と申し込み */
export const ways = [
  { value: 'steps', label: '順番に保存' },
  { value: 'transaction', label: 'トランザクションにまとめる' },
  { value: 'form', label: 'フォームオブジェクト' },
] as const
export const situations = [
  { value: 'open', label: '空席がある' },
  { value: 'full', label: '満席の後、空席が出て再送信' },
  { value: 'blank', label: 'メールアドレスと予約名が空' },
  { value: 'twice', label: '同じ内容が同時に2回届く' },
] as const
export type Way = (typeof ways)[number]['value']
export type Situation = (typeof situations)[number]['value']
interface Stage extends Run {
  label: string
  screens: { status: number; errors: string[] }[]
}
export const signupColumns = data.signups.tables
export const pickSignup = (way: Way, situation: Situation) => data.signups.runs[way][situation]
/** 送信した人に表示された内容 */
export const shown = ({ status, errors }: Stage['screens'][number]) =>
  status === 303 ? '募集ページへ移動' : status === 500 ? 'エラーページ（' + errors[0].split('::')[1] + '）' : errors.join('、')
export function describeSignup(way: Way, situation: Situation): Said {
  if (situation === 'open') return ['会員と予約を1つずつ保存しました。', 'good']
  if (situation === 'full')
    return way === 'steps'
      ? ['1回目の送信で会員だけが残り、空席が出ても申し込めません。', 'bad']
      : ['1回目の送信では何も残らず、2回目で会員と予約を保存しました。', 'good']
  if (situation === 'blank')
    return way === 'form'
      ? ['2つのエラーをまとめて表示しました。', 'good']
      : ['先に見つかったメールアドレスのエラーしか表示されません。', 'bad']
  return way === 'form'
    ? ['保存した会員と予約は1つずつで、後のリクエストにはエラーの理由を表示しました。', 'good']
    : ['保存した会員と予約は1つずつですが、後のリクエストは500になりました。', 'bad']
}

/* 保存処理を書く場所 */
export const places = [
  { value: 'nested', label: '会員のネストした属性' },
  { value: 'steps', label: '順番に保存' },
  { value: 'form', label: 'フォームオブジェクト' },
] as const
export type Place = (typeof places)[number]['value']
/** 失敗したテストで、期待した結果の代わりに起きたこと */
function happened({ passed, message }: Example) {
  if (passed) return '期待どおり'
  if (/got: nil/.test(message!)) return '履歴がない'
  return /got: \{account: true, reservation: true\}/.test(message!) ? '会員と予約が残った' : '会員だけが残った'
}
export const pickSpecs = (place: Place) => data.specs[place].map((e) => ({ name: e.name, passed: e.passed, result: happened(e) }))
export function describePlace(place: Place): Said {
  const failed = data.specs[place].filter((e) => !e.passed).length
  return failed ? [`5件のテストのうち${failed}件が失敗しました。`, 'bad'] : ['5件のテストがすべて成功しました。', 'good']
}
