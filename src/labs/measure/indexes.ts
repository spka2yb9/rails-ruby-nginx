import records from '../../../examples/indexes/records.json'
import unused from '../../../examples/unused_index/records.json'
import source from '../../../examples/indexes/imported.rb?raw'
import eraser from '../../../examples/indexes/erase.rb?raw'
import { extractRegion } from '../../components/code'

export const indexData = records

/* インデックスの並び順と、読む範囲 */
export type Column = 'source' | 'created_at'
export const orders = [
  { value: 'none', label: 'インデックスなし', columns: [] },
  { value: 'source', label: 'source', columns: ['source'] },
  { value: 'created_at', label: 'created_at', columns: ['created_at'] },
  { value: 'time_first', label: 'created_at, source', columns: ['created_at', 'source'] },
  { value: 'source_first', label: 'source, created_at', columns: ['source', 'created_at'] },
] as const satisfies { value: string; label: string; columns: Column[] }[]
export type Order = (typeof orders)[number]['value']
export const searches = [
  { value: 'both', label: 'CSVかつ直近7日' },
  { value: 'source', label: 'CSVだけ' },
  { value: 'time', label: '直近7日だけ' },
] as const
export type Search = (typeof searches)[number]['value']
interface Entry {
  id: number
  source: string
  day: number
}
const kinds = ['web', 'csv', 'web', 'api', 'csv', 'web', 'host', 'web', 'csv', 'web']
/** 6月19日から7月2日までの20件に減らした予約 */
export const entries: Entry[] = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, source: kinds[(i * 3) % 10], day: Math.floor((i * 14) / 20) }))
export const dayLabel = (day: number) => (day < 12 ? `6/${19 + day}` : `7/${day - 11}`)
const since = 7
const matches = (search: Search) => (e: Entry) => (search === 'time' || e.source === 'csv') && (search === 'source' || e.day >= since)
/** インデックスの先頭から順に、読む範囲の絞り込みに使えるカラムを選ぶ。範囲で絞り込むカラムで終わる。 */
export function usable(order: Order, search: Search): Column[] {
  const used: Column[] = []
  for (const column of orders.find((o) => o.value === order)!.columns as readonly Column[]) {
    if (column === 'source' && search !== 'time') used.push(column)
    else if (column === 'created_at' && search !== 'source') return [...used, column]
    else break
  }
  return used
}
export function layout(order: Order, search: Search) {
  const columns = orders.find((o) => o.value === order)!.columns as readonly Column[]
  const key = (e: Entry, c: Column) => (c === 'source' ? e.source : String(e.day).padStart(2, '0'))
  const sorted = [...entries].sort((a, b) => {
    for (const c of columns) if (key(a, c) !== key(b, c)) return key(a, c) < key(b, c) ? -1 : 1
    return a.id - b.id
  })
  const used = usable(order, search)
  const inside = (e: Entry) => used.every((c) => (c === 'source' ? e.source === 'csv' : e.day >= since))
  return sorted.map((e) => ({ ...e, read: inside(e), hit: matches(search)(e) }))
}
export function describeLayout(order: Order, search: Search) {
  const rows = layout(order, search)
  const read = rows.filter((r) => r.read).length
  const hit = rows.filter((r) => r.hit).length
  return usable(order, search).length
    ? `インデックスの連続した${read}件のエントリを読み、条件に合ったのは${hit}件でした。`
    : `読む範囲を絞り込めないので、20件をすべて読んでから、条件に合う${hit}件を選びます。`
}
const where: Record<Search, string> = {
  both: "source = 'csv' AND created_at >= '2027-06-26'",
  source: "source = 'csv'",
  time: "created_at >= '2027-06-26'",
}
export const searchSql = (search: Search) => `SELECT id, name FROM reservations\nWHERE ${where[search]}`
export function planSetup(order: Order) {
  const { columns } = orders.find((o) => o.value === order)!
  return `CREATE TABLE reservations (id INTEGER PRIMARY KEY, name TEXT, source TEXT, created_at TEXT);
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 1999)
INSERT INTO reservations SELECT i + 1, '参加者' || (i + 1), CASE i % 10 WHEN 0 THEN 'csv' WHEN 1 THEN 'host' ELSE 'web' END,
  date('2027-07-03', '-' || (200 - i / 10) || ' days') FROM n;
${columns.length ? `CREATE INDEX by_${columns.join('_')} ON reservations (${columns.join(', ')});` : ''}`
}

/* MySQLの実行計画 */
export type PlanKey = Order | 'covering'
export const planKeys: { value: PlanKey; label: string }[] = [
  ...orders.map(({ value, label }) => ({ value, label })),
  { value: 'covering', label: 'source, created_at, name' },
]
interface Plan {
  explain: { type: string; key?: string; key_len?: string; rows: number; filtered: number; Extra: string }
  analyze: string
  reads: Record<string, number>
  icp: number
}
export const planOf = (key: PlanKey) => records.plans[key].list as unknown as Plan
/** インデックスのエントリを読んだ数と、テーブルの行を読んだ数 */
export function countReads(key: PlanKey) {
  const { reads, icp, explain } = planOf(key)
  const walked = (reads.next ?? 0) + (reads.prev ?? 0)
  // インデックスの値で条件を判定すると、範囲の外にある1件まで読んでから終わる。その1件は除く。
  const index = Math.max(walked, icp - 1)
  if (explain.type === 'ALL') return { index: 0, table: reads.rnd_next - 1 }
  return { index, table: explain.Extra.includes('Using index;') ? 0 : walked }
}
const types: Record<string, string> = {
  ALL: 'テーブルの行を最初から最後まで読む',
  ref: 'インデックスから、値が等しいエントリを読む',
  range: 'インデックスから、範囲に入るエントリを読む',
  index_merge: '複数のインデックスを別々に読み、結果を合わせる',
}
const extras: Record<string, string> = {
  'Using where': '読んだ行から、条件に合うものを選ぶ',
  'Using filesort': '読んだ後に並べ替える',
  'Using index condition': 'テーブルの行を読む前に、インデックスの値で条件を判定する',
  'Using index': 'インデックスの値だけで結果を返し、テーブルの行を読まない',
  'Backward index scan': 'インデックスを末尾から逆順に読む',
}
export const explainRows = ({ type, key, rows, Extra }: { type: string; key?: string; rows: number; Extra?: string }) => [
  ['type', type, types[type]],
  ['key', key?.replaceAll(',', ', ') ?? 'NULL', key ? '使用するインデックスの名前' : 'インデックスを使用しない'],
  ['rows', rows.toLocaleString('ja-JP'), '読む行数の見積もり'],
  // Using union( の後には、key と同じインデックスの名前が続く。
  ...(Extra?.split('; ') ?? []).map((e) =>
    e.startsWith('Using union(') ? ['Extra', 'Using union(…)', '別々に読んだ結果のどちらかに含まれる行を返す'] : ['Extra', e, extras[e]],
  ),
]
export const analyzeText = (key: PlanKey) =>
  planOf(key)
    .analyze.replace(/TIMESTAMP'2027-06-25 15:00:00'|'2027-06-25 15:00:00\.000000'/g, "'06-25 15:00'")
    .replace(/reservations\.(source|created_at|id)/g, '$1')
    .replace(/^( *)(->.*?)((?:, with index condition: .*?)?)  (\(rows=)/gm, (_, pad, head, cond, rows) =>
      [pad + head, ...(cond ? [`${pad}     ${cond.slice(2)}`] : []), `${pad}     ${rows}`].join('\n'),
    )
export const describePlan = (key: PlanKey) => {
  const { index, table } = countReads(key)
  const n = (v: number) => v.toLocaleString('ja-JP')
  return `300件を取得するために読んだのは、インデックスのエントリが${n(index)}件、テーブルの行が${n(table)}行です。${planOf(key).explain.Extra.includes('filesort') ? '読んだ後に並べ替えもしています。' : ''}`
}

/* インデックスが使われない条件 */
export const unusedIndex = unused
interface Run {
  sql: string
  returned: number
  explain: { type: string; key?: string; rows: number; Extra?: string }
  warnings: string[]
  reads: { next?: number; rnd_next?: number }
  ms: number
}
type Pair = [{ label: string; run: Run }, { label: string; run: Run }]
export const conditions = [
  { value: 'day', label: '7月2日の予約', by: '条件の書き方', ways: [{ label: 'DATE(created_at)', run: unused.day.date }, { label: '日時の範囲', run: unused.day.range }] as Pair },
  { value: 'code', label: '会員コード', by: '条件の書き方', ways: [{ label: '引用符なし', run: unused.code.number }, { label: '引用符あり', run: unused.code.string }] as Pair },
  { value: 'either', label: '会員コードかメールアドレス', by: 'インデックスのあるカラム', ways: [{ label: 'メールアドレスだけ', run: unused.either.one }, { label: '両方', run: unused.either.both }] as Pair },
  { value: 'confirmed', label: '予約中', by: 'statusのインデックス', ways: [{ label: '使う', run: unused.confirmed.used }, { label: '使わない', run: unused.confirmed.without }] as Pair },
  { value: 'cancelled', label: 'キャンセル済み', by: 'statusのインデックス', ways: [{ label: '使う', run: unused.cancelled.used }, { label: '使わない', run: unused.cancelled.without }] as Pair },
] as const
export type Condition = (typeof conditions)[number]['value']
export const conditionOf = (value: Condition) => conditions.find((c) => c.value === value)!
/** 検索結果を求めるために読んだ行数。全件を読むと、最後に「次の行はない」と返る1回が加わるので除く。 */
export const rowsRead = ({ reads }: Run) => (reads.rnd_next ? reads.rnd_next - 1 : reads.next!)
export function describeRun(run: Run) {
  const n = (v: number) => v.toLocaleString('ja-JP')
  return run.explain.key
    ? `インデックスを使って${n(rowsRead(run))}件を読み、${n(run.returned)}件が見つかりました。`
    : `${n(rowsRead(run))}件をすべて読み、${n(run.returned)}件が見つかりました。`
}

/* ページネーション */
export const pagers = [
  { value: 'offset', label: 'OFFSET' },
  { value: 'cursor', label: '日時とIDのカーソル' },
  { value: 'time_only', label: '日時だけのカーソル' },
] as const
export type Pager = (typeof pagers)[number]['value']
export const pageNumbers = [1, 10, 100, 500] as const
export type PageNumber = (typeof pageNumbers)[number]
export function pageOf(pager: Pager, number: PageNumber) {
  const { ids, right, reads, icp } = records.pages[pager][String(number) as '1']
  return { first: ids[0] as number | null, last: ids[1] as number | null, right, read: Math.max(icp, ((reads as { prev?: number }).prev ?? 0) + 1) }
}
export const pageCode = (pager: Pager) => extractRegion(source, { offset: 'offset', cursor: 'cursor_page', time_only: 'time_only' }[pager])
export type Moving = 'added' | 'cancelled'
export const movings = [
  { value: 'added', label: '予約が1件追加される' },
  { value: 'cancelled', label: '予約が1件キャンセルされる' },
] as const
export const movingPages = (moving: Moving, pager: 'offset' | 'cursor') => records.moving[moving][pager]
export function describeMoving(moving: Moving, pager: 'offset' | 'cursor') {
  const [first, second] = movingPages(moving, pager)
  const again = second.find((n) => first.includes(n))
  if (again) return { ok: false, text: `参加者${again}が、1ページ目と2ページ目の両方に表示されました。` }
  const next = Math.min(...first) - 1
  return second[0] === next
    ? { ok: true, text: '1ページ目の続きから表示され、重複も抜けもありません。' }
    : { ok: false, text: `参加者${next}が、どちらのページにも表示されませんでした。` }
}

/* 書き込みのコスト */
export const works = [
  { value: 'insert', label: '1,000件を追加' },
  { value: 'rename', label: '1,000件の名前を変更' },
  { value: 'cancel', label: '1,000件をキャンセル' },
  { value: 'size', label: 'インデックスのサイズ' },
] as const
export type Work = (typeof works)[number]['value']
const setNames = { base: '追加なし', one: '1つ追加', cover: 'nameも含めて1つ追加', four: '4つ追加' } as const
export const writeSets = (Object.keys(setNames) as (keyof typeof setNames)[]).map((key) => {
  const { indexes, pages, ...cost } = records.writes[key]
  const added = Object.entries(pages as Record<string, number>).filter(([name]) => name.startsWith('by_'))
  // InnoDBの1ページは16KB。
  return { key, name: setNames[key], indexes, ...cost, size: Math.round((added.reduce((n, [, p]) => n + p, 0) * 16) / 102.4) / 10 }
})
export const tableSize = Math.round((records.writes.base.pages.PRIMARY * 16) / 102.4) / 10

/* バッチ処理 */
export const chores = [
  { value: 'erase', label: '4,000件の備考を削除' },
  { value: 'export', label: '20,000件の名前をCSVに出力' },
] as const
export type Chore = (typeof chores)[number]['value']
export const erasers = [
  { value: 'offset', label: 'OFFSETで進める' },
  { value: 'batches', label: 'in_batches' },
] as const
export type Eraser = (typeof erasers)[number]['value']
export const exporters = [
  { value: 'each', label: 'each' },
  { value: 'find_each', label: 'find_each' },
  { value: 'pluck', label: 'in_batchesとpluck' },
] as const
export type Exporter = (typeof exporters)[number]['value']
export const eraseOf = (eraser: Eraser) => records.erase[eraser]
export const exportOf = (exporter: Exporter) => records.exports[exporter]
export const choreCode = (region: string) => extractRegion(eraser, region)
