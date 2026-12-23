import data from '../../examples/commit/records.json'
import steps from '../../examples/commit/steps.json'

export { data as commitData, steps as commitSteps }

/* 節0: 処理を途中で中断したときに残る行 */
export type Together = 'loose' | 'together'
export const pickStop = (kind: Together, blank: boolean) =>
  data.stops.find((s) => s.kind === kind && (s.reason === '') === blank)!
interface Held {
  status: string
  changes: (string | number)[][]
}
/** キャンセルした予約に、理由を保存した変更履歴がない状態。 */
export const unexplained = ({ status, changes }: Held) => status === 'cancelled' && !changes.length
export function describeStop(kind: Together, blank: boolean, at: number) {
  const { steps, error } = pickStop(kind, blank)
  if (!at) return 'まだSQLを発行していません。森さんの予約は予約中です。'
  const verb = steps[at - 1].sql.split(' ')[0]
  const last = at === steps.length
  if (last && error)
    return kind === 'loose'
      ? '予約の変更をコミットした後で、理由が空の変更履歴がバリデーションエラーになりました。理由のないキャンセルが残ります。'
      : '理由が空の変更履歴がバリデーションエラーになり、予約の変更もロールバックしました。'
  if (verb === 'BEGIN') return 'トランザクションを開始しました。行はまだ変わっていません。'
  if (verb === 'UPDATE') return '予約のステータスを更新しました。コミットする前に中断すると、変更は残りません。'
  if (verb === 'INSERT')
    return kind === 'loose'
      ? '変更履歴を追加しました。ここで中断すると、コミット済みのキャンセルだけが残ります。'
      : '変更履歴を追加しました。ここで中断すると、予約と変更履歴の両方が変更前に戻ります。'
  return last
    ? '予約のキャンセルと変更履歴の両方をコミットしました。'
    : '予約のキャンセルだけをコミットしました。変更履歴はまだありません。'
}

/* 節1: SQLでコミットとロールバックを試す */
export const txPresets = [
  ['BEGIN', steps.sql.begin],
  ['ステータスを更新', steps.sql.update],
  ['理由がNULLの履歴を追加', steps.sql.blank],
  ['理由がある履歴を追加', steps.sql.insert],
  ['COMMIT', steps.sql.commit],
  ['ROLLBACK', steps.sql.rollback],
] as const
const views = [
  'SELECT id, name, status FROM reservations ORDER BY id',
  'SELECT id, reservation_id, action, reason FROM booking_changes ORDER BY id',
]
/** 今の行を読んだ後にROLLBACKを実行し、コミットしていない変更があるかも調べる。 */
export const txViews = [...views, 'ROLLBACK', ...views]

export type Way = 'outside' | 'inside' | 'quiet' | 'rollback'
export const ways: readonly { value: Way; label: string }[] = [
  { value: 'outside', label: '外側でrescueする' },
  { value: 'inside', label: '内側でrescueする' },
  { value: 'quiet', label: 'create（!なし）を使う' },
  { value: 'rollback', label: 'Rollbackを発生させる' },
]
export const pickWay = (way: Way) => data.ways.find((w) => w.way === way)!

/* 節2: トランザクションの範囲 */
export type Scope = 'each' | 'whole'
export const pickScope = (scope: Scope, blank: number) =>
  data.scopes.find((s) => s.scope === scope && (s.blank ?? 0) === blank)!
/** 発行されたSQLを、BEGINからCOMMITかROLLBACKまでのトランザクションに分ける。 */
export function groupSql(sql: string[]) {
  const groups: { end?: string; sql: string[] }[] = []
  let open = false
  for (const s of sql) {
    if (s === 'BEGIN') groups.push({ sql: [] })
    else if (s === 'COMMIT' || s === 'ROLLBACK') groups.at(-1)!.end = s
    else if (open) groups.at(-1)!.sql.push(s)
    else groups.push({ sql: [s] })
    if (s === 'BEGIN') open = true
    if (s === 'COMMIT' || s === 'ROLLBACK') open = false
  }
  return groups
}

/* 節3: 通知メールを送るタイミング */
export type Timing = 'saving' | 'committed'
export type Outcome = 'ok' | 'blank' | 'down' | 'outer'
export const outcomes: readonly { value: Outcome; label: string }[] = [
  { value: 'ok', label: '成功' },
  { value: 'blank', label: '履歴の保存に失敗' },
  { value: 'down', label: 'メールサーバーに接続できない' },
  { value: 'outer', label: '外側の処理で失敗' },
]
export const pickNotice = (timing: Timing, result: Outcome) =>
  data.notices.find((n) => n.timing === timing && n.result === result)!
export function describeNotice(timing: Timing, result: Outcome) {
  const { sent, status } = pickNotice(timing, result)
  const told = sent.length > 0
  const cancelled = status === 'cancelled'
  if (told && cancelled) return { good: true, text: '予約がキャンセルされ、通知メールも送信されました。' }
  if (told) return { good: false, text: '「キャンセルしました」と通知したのに、予約は予約中のままです。' }
  if (cancelled) return { good: false, text: '予約はキャンセルされましたが、通知メールは送信されていません。' }
  return result === 'down'
    ? { good: false, text: 'メールを送れなかっただけで、予約のキャンセルまで元に戻りました。' }
    : { good: true, text: '予約は予約中のままで、通知メールも送信されていません。' }
}
