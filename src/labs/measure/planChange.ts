import record from '../../../examples/plan_change/records.json'

/** 第80章「急に遅くなったSQL」。同じSQLを、講演会の予約の件数と対策を変えて実行した記録 */
export type Count = '1400' | '1600'
export type Way = 'none' | 'hint' | 'index'
export const counts: { value: Count; label: string }[] = [
  { value: '1400', label: '1,400件（追加する前）' },
  { value: '1600', label: '1,600件（追加した後）' },
]
export const ways: { value: Way; label: string }[] = [
  { value: 'none', label: 'なし' },
  { value: 'hint', label: 'ヒントを付ける' },
  { value: 'index', label: '複合インデックスを追加する' },
]
export const planRecord = record
const names: Record<string, string> = {
  index_reservations_on_event_id: 'event_id',
  index_reservations_on_created_at: 'created_at',
  index_reservations_on_event_id_and_created_at: 'event_id, created_at',
}

export function planRun(count: Count, way: Way) {
  const run = record.runs.find((r) => r.count === Number(count) && r.way === way)!
  const { next, last, key, prev } = run.reads as { next?: number; last?: number; key: number; prev?: number }
  return {
    sql: run.sql.replace(/ (FROM|WHERE|ORDER)/g, '\n$1'),
    index: names[run.explain.key],
    estimate: run.explain.rows,
    read: next ?? (last ?? key) + prev!, // 逆順に読むときは、最初の1件が key か last に数えられる
    sorted: run.explain.Extra.includes('filesort'),
    ms: run.ms,
  }
}

const n = (v: number) => v.toLocaleString('ja-JP')
export function planText(count: Count, way: Way) {
  const { read, ms } = planRun(count, way)
  if (way === 'index') return `必要な${read}件だけを読み、${ms}ミリ秒で終わりました。講演会の予約が増えても、読む件数は変わりません。`
  if (count === '1400') return way === 'hint' ? 'ヒントを付けても、選ばれるインデックスは同じです。' : `講演会の${n(read)}件を読み、並べ替えて20件を返しました。`
  return way === 'hint'
    ? `event_id のインデックスに戻り、${ms}ミリ秒で終わりました。`
    : `ほかのイベントの予約も含めて${n(read)}件を読みました。${planRun('1400', 'none').ms}ミリ秒だった時間は、${ms}ミリ秒に延びています。`
}
