import records from '../../../examples/statement_digest/records.json'

/** 昼の10分間に発行されるSQLを、種類ごとに集計した記録 */
export const digest = records
export type Kind = keyof typeof records.none
type Row = (typeof records.none)[Kind]
export const kinds: Record<Kind, string> = {
  seats: '残席数',
  lock: '予約の確定',
  event: 'イベントの取得',
  report: '変更履歴の集計',
  roster: '名簿',
}
export const sorts = [
  { value: 'average', label: '1回の平均' },
  { value: 'total', label: '10分間の合計' },
  { value: 'times', label: '回数' },
] as const
export type Sort = (typeof sorts)[number]['value']
export const fixes = [
  { value: 'none', label: 'なし' },
  { value: 'report', label: '変更履歴の集計' },
  { value: 'seats', label: '残席数' },
] as const
export type Fix = (typeof fixes)[number]['value']

const table = (fix: Fix): Record<Kind, Row> => (fix === 'none' ? records.none : fix === 'report' ? records.report_fixed : records.seats_fixed)
export const statement = (fix: Fix, kind: Kind) => table(fix)[kind]
export const ranking = (fix: Fix, sort: Sort) =>
  (Object.entries(table(fix)) as [Kind, Row][]).map(([kind, row]) => ({ kind, ...row })).sort((a, b) => b[sort] - a[sort])
/** 5種類の合計（秒） */
export const load = (fix: Fix) => ranking(fix, 'total').reduce((sum, row) => sum + row.total, 0) / 1000

const count = (v: number) => v.toLocaleString('ja-JP')
export const ms = (v: number) => v.toFixed(v < 1 ? 2 : v < 10 ? 1 : 0)
export const seconds = (v: number) => (v / 1000).toFixed(v < 100 ? 2 : 1)
export const cells = (row: ReturnType<typeof ranking>[number]) => [
  kinds[row.kind],
  count(row.times) + '回',
  ms(row.average) + 'ミリ秒',
  seconds(row.total) + '秒',
  count(Math.round(row.examined / row.times)) + '行',
  count(Math.round(row.sent / row.times)) + '行',
]
export function describe(fix: Fix, sort: Sort) {
  const rows = ranking(fix, sort)
  const [top] = rows
  const most = rows.filter((row) => row.times === top.times).map((row) => `「${kinds[row.kind]}」`)
  const first = {
    average: `1回の平均が一番長いのは「${kinds[top.kind]}」の${ms(top.average)}ミリ秒です。`,
    total: `10分間の合計が一番長いのは「${kinds[top.kind]}」の${seconds(top.total)}秒です。`,
    times: `回数が一番多いのは${most.join('と')}の${count(top.times)}回です。`,
  }[sort]
  const all = load(fix).toFixed(1)
  return first + (fix === 'none' ? `5種類の合計は${all}秒でした。` : `5種類の合計は、${load('none').toFixed(1)}秒から${all}秒に減りました。`)
}
