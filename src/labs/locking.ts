import data from '../../examples/locking/records.json'
import { tidy, timeline, type Moment } from './timeline'

export { data as lockingData }

/* 節0: 同じ予約を2人がキャンセルする */
export type CancelWay = 'read' | 'condition' | 'lock'
export const cancelWays: readonly { value: CancelWay; label: string }[] = [
  { value: 'read', label: '先に読み込んだステータスで判断' },
  { value: 'condition', label: '条件付きのUPDATE' },
  { value: 'lock', label: 'ロックしてから読み直す' },
]
export const pickCancel = (way: CancelWay) => data.cancels.find((c) => c.way === way)!
const names: Record<string, string> = { A: '青木さん', B: '主催者' }
const verbOf = (sql: string) => sql.split(' ')[0]
export function describeCancel({ who, sql, state }: Moment, way: CancelWay) {
  const verb = verbOf(sql)
  const locked = sql.endsWith('FOR UPDATE')
  if (state === 'waiting') return '青木さんの処理が行をロックしているので、コミットかロールバックで終わるまで待ちます。'
  if (verb === 'BEGIN') return 'トランザクションを開始します。'
  if (locked) return who === 'A' ? '行をロックし、予約中であることを確認しました。' : '読み直すと、キャンセル済みでした。'
  if (verb === 'SELECT') return 'ステータスは予約中でした。'
  if (verb === 'UPDATE') {
    if (who === 'B' && way === 'condition') return '予約中という条件に合わないので、更新した行は0件です。'
    if (who === 'B') return 'キャンセル済みの行を、もう一度 cancelled に更新しました。'
    return '予約をキャンセルしました。行はロックしたままです。'
  }
  if (verb === 'INSERT') return `${names[who]}がキャンセルした履歴を追加しました。`
  if (verb === 'ROLLBACK') return 'キャンセル済みなので、何も変更せずに終了します。'
  return who === 'A' ? 'コミットし、行のロックを解放しました。' : 'コミットしました。'
}
const tidied = (moments: Moment[]) => moments.map((m) => ({ ...m, sql: tidy(m.sql) }))
export const cancelMoments = (way: CancelWay) => tidied(timeline(pickCancel(way).log))

/* 節1: 2つの画面で編集する */
export type Screen = 'phone' | 'pc'
export type Field = 'meeting_place' | 'belongings'
export interface Guide {
  meeting_place: string
  belongings: string
  lock_version: number
}
export interface Editing {
  row: Guide
  forms: Record<Screen, Guide>
  log: { screen: Screen; status: number; sql: string }[]
}
export const startEditing = (): Editing => {
  const row = data.edits[0].opened
  return { row, forms: { phone: row, pc: row }, log: [] }
}
export const typeGuide = (state: Editing, screen: Screen, field: Field, value: string): Editing => ({
  ...state,
  forms: { ...state.forms, [screen]: { ...state.forms[screen], [field]: value } },
})
export const reopen = (state: Editing, screen: Screen): Editing => ({
  ...state,
  forms: { ...state.forms, [screen]: state.row },
})
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`
/** 保存する直前に現在の行を読み取り、値が違うカラムだけを更新する。lock_version を送信すると、画面を開いたときの値と比べる。 */
export function saveGuide(state: Editing, screen: Screen, sendsVersion: boolean): Editing {
  const { row, forms } = state
  const form = forms[screen]
  const changed = (['meeting_place', 'belongings'] as const).filter((f) => form[f] !== row[f])
  const version = sendsVersion ? form.lock_version : row.lock_version
  const conflict = version !== row.lock_version
  if (!changed.length && !conflict)
    return { ...state, log: [...state.log, { screen, status: 303, sql: '変更した項目がないので、UPDATEは発行しません。' }] }
  const sets = [...changed.map((f) => `${f} = ${quote(form[f])}`), `lock_version = ${version + 1}`]
  const sql = `UPDATE events SET ${sets.join(', ')} WHERE id = 7 AND lock_version = ${version}`
  const log = [...state.log, { screen, status: conflict ? 409 : 303, sql }]
  if (conflict) return { ...state, log }
  const saved = { ...row, ...Object.fromEntries(changed.map((f) => [f, form[f]])), lock_version: version + 1 }
  // 保存した画面には、保存後の行を表示する。
  return { row: saved, forms: { ...forms, [screen]: saved }, log }
}
/** 実行記録と同じ順番で、スマートフォンから持ち物を、パソコンから集合場所を変更して保存する。 */
export function playEdits(sendsVersion: boolean) {
  const noon = typeGuide(startEditing(), 'phone', 'belongings', '懐中電灯と上着')
  const evening = typeGuide(saveGuide(noon, 'phone', sendsVersion), 'pc', 'meeting_place', '東門')
  return saveGuide(evening, 'pc', sendsVersion)
}

/* 節2: 分離レベルと、読み取るタイミング */
export const levels = [
  { value: 'REPEATABLE READ', label: 'REPEATABLE READ' },
  { value: 'READ COMMITTED', label: 'READ COMMITTED' },
  { value: 'READ UNCOMMITTED', label: 'READ UNCOMMITTED' },
] as const
export type Level = (typeof levels)[number]['value']
export const pickRead = (level: Level, early: boolean) =>
  data.reads.find((r) => r.level === level && r.early === early)!
export function describeRead(level: Level, early: boolean, at: number) {
  const { steps } = pickRead(level, early)
  const { who, sql, value } = steps[at]
  const before = steps.slice(0, at)
  const added = before.some((s) => s.sql.startsWith('INSERT'))
  const confirmed = before.some((s) => s.who === 'B' && s.sql === 'COMMIT')
  if (sql === 'BEGIN') return 'トランザクションを開始します。'
  if (sql === 'COMMIT') return who === 'A' ? 'トランザクションを終了します。' : '森さんの予約をコミットしました。'
  if (verbOf(sql) === 'INSERT') return '森さんの予約を追加しました。まだコミットしていません。'
  if (sql.endsWith('FOR UPDATE')) return `${value}件。コミット済みの最新の行を読み取りました。`
  if (before.some((s) => s.who === 'A' && s.sql === 'COMMIT')) return `${value}件。トランザクションが終わった後なので、最新の件数です。`
  if (added && !confirmed && value === 3) return `${value}件。Bがコミットしていない予約まで読み取りました。`
  if (confirmed && value === 2) return `${value}件。最初のSELECTの時点の件数のままです。`
  return `予約は${value}件です。`
}
/** イベントの行をロックする前に、会員の行を読み取るかどうか。 */
export type Order = 'early' | 'first'
export const pickOrder = (order: Order) => data.orders.find((o) => o.order === order)!
export const orderMoments = (order: Order) => tidied(timeline(pickOrder(order).log))
export function describeOrder({ who, sql, state }: Moment, order: Order) {
  if (state === 'waiting') return 'Aが行をロックしているので、コミットかロールバックで終わるまで待ちます。'
  if (sql === 'BEGIN') return 'トランザクションを開始します。'
  if (sql.includes('FROM accounts'))
    return order === 'early'
      ? '会員を読み取りました。ここで作られたスナップショットが、後の通常のSELECTでも使われます。'
      : '会員を読み取りました。'
  if (sql.endsWith('FOR UPDATE')) return 'イベントの行をロックしました。'
  if (sql.startsWith('SELECT COUNT')) {
    if (who === 'A') return '予約は2件で、定員は3人です。申し込みを受け付けます。'
    return order === 'early'
      ? '2件。会員を読み取った時点の件数なので、Aの予約が含まれていません。'
      : '3件。Aの予約も含まれているので、満席と判定できました。'
  }
  if (sql.startsWith('INSERT')) return '予約を追加しました。'
  return sql === 'COMMIT' ? 'コミットし、行のロックを解放しました。' : '予約を追加せずに終了します。'
}

/* 節3: 更新前の行を読み取る */
export const versions = [
  { name: '青木 葵', status: 'cancelled', by: 'キャンセル' },
  { name: '青木 葵', status: 'confirmed', by: '名前の修正' },
  { name: '青木', status: 'confirmed', by: '申し込み' },
] as const
export const openings = [
  { value: '0', label: '名前の修正前' },
  { value: '1', label: 'キャンセル前' },
  { value: '2', label: 'キャンセル後' },
] as const
export interface VersionView {
  at: '0' | '1' | '2'
  lock: boolean
  committed: boolean
}
export function readVersion({ at, lock, committed }: VersionView) {
  if (lock) return { index: 0, waited: !committed }
  // 新しい行から順に、最初のSELECTの時点でコミットされていた行までさかのぼる。
  return { index: Math.max(2 - Number(at), committed ? 0 : 1), waited: false }
}

/* 節4: 場面ごとに方法を選ぶ */
export const scenes = [
  { value: 'cancel', label: '同じ予約を2人がキャンセルする' },
  { value: 'guide', label: '案内を2つの画面で編集する' },
  { value: 'seat', label: '最後の1席に2人が申し込む' },
] as const
export const methods = [
  { value: 'condition', label: '条件付きのUPDATE' },
  { value: 'lock', label: '行ロック' },
  { value: 'version', label: '楽観的ロック' },
] as const
export type Scene = (typeof scenes)[number]['value']
export type Method = (typeof methods)[number]['value']
export const choices: Record<Scene, Record<Method, { fit: string; again: string; wait: string; note: string }>> = {
  cancel: {
    condition: {
      fit: '向いている',
      again: 'UPDATEが行を読み取るとき',
      wait: '後から更新する処理が、先の処理のコミットを待つ',
      note: '予約中かどうかは1行だけで判定できるので、短いコードで書けます。更新した行が0件なら、キャンセル済みであることを表示します。',
    },
    lock: {
      fit: '向いている',
      again: '行をロックした直後',
      wait: '後からロックする処理が、先の処理のコミットを待つ',
      note: '締め切りなど、ほかの条件も確認してから更新する場合に向いています。第15章で使った with_lock がこの方法です。',
    },
    version: {
      fit: '使える',
      again: 'UPDATEが行を読み取るとき',
      wait: '更新が重なったときだけ、先の処理のコミットを待つ',
      note: 'reservations テーブルに lock_version カラムが必要です。ほかの人が同時に名前を修正しただけでもエラーになるので、操作をやり直してもらうメッセージを用意します。',
    },
  },
  guide: {
    condition: {
      fit: '工夫が必要',
      again: 'UPDATEが行を読み取るとき',
      wait: '更新が重なったときだけ、先の処理のコミットを待つ',
      note: '画面を開いたときの内容をすべて条件に入れれば、ほかの更新を検出できます。項目が多いので、lock_version だけで比べるほうが簡単です。',
    },
    lock: {
      fit: '向いていない',
      again: '行をロックした直後',
      wait: '編集中もトランザクションを続けると、ほかの人は保存を待ち続ける',
      note: '編集画面を開くリクエストと、保存するリクエストは別です。行ロックはトランザクションが終わると解放されるので、入力している間の更新は防げません。',
    },
    version: {
      fit: '向いている',
      again: '保存するとき',
      wait: '更新が重なったときだけ、先の処理のコミットを待つ',
      note: '画面を開いたときの lock_version と比べます。違っていれば保存せずにエラーを返し、最新の内容と入力した内容を見比べてもらいます。',
    },
  },
  seat: {
    condition: {
      fit: '使える',
      again: 'UPDATEが行を読み取るとき',
      wait: '後から更新する処理が、先の処理のコミットを待つ',
      note: '予約の件数を events テーブルの booked_count カラムに保存していれば、booked_count < capacity を条件に1を足せます。キャンセルでも必ず1を引き、実際の件数とずれたときに修正する手順を用意します。',
    },
    lock: {
      fit: '向いている',
      again: 'イベントの行をロックした直後',
      wait: '同じイベントへの申し込みが、先の処理のコミットを待つ',
      note: '予約の行を数えて判定するので、数える前にイベントの行をロックします。第34章で使った方法です。',
    },
    version: {
      fit: '工夫が必要',
      again: 'UPDATEがイベントの行を読み取るとき',
      wait: '更新が重なったときだけ、先の処理のコミットを待つ',
      note: '予約を追加しただけでは、イベントの lock_version は変わりません。申し込みのたびにイベントの行も更新する必要があり、空席が残っていても、処理が重なった人はエラーになります。',
    },
  },
}
/** 実際にMySQLで試した組み合わせだけ、実行結果を返す。 */
export function tried(scene: Scene, method: Method) {
  if (scene === 'cancel' && method !== 'version')
    return `実際に試すと、キャンセルの履歴は${pickCancel(method).changes.length}件でした。`
  if (scene === 'guide' && method === 'version')
    return `実際に試すと、後から保存した画面には${data.edits.find((e) => e.sends_version)!.steps[1].status}を返しました。`
  if (scene === 'seat') {
    const { booked } = method === 'lock' ? data.orders.find((o) => o.order === 'first')! : data.seats.find((s) => s.way === method)!
    return `実際に試すと、定員3人に対して予約は${booked}件でした。`
  }
  return ''
}
export { tidy }
