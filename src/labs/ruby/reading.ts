import records from '../../../examples/roster_count/records.json'

export interface ReadView {
  page: 'count' | 'list'
  way: 'group' | 'load' | 'pluck'
  size: number
}
export const pageNames = { count: '集計だけ', list: '名簿と集計' }
export const wayNames = { load: '読み込んで tally', pluck: 'pluck と tally', group: 'SQLの group と count' }
const count = (n: number) => n.toLocaleString('ja-JP')

export const readings = ({ page, way, size }: ReadView) => records.runs.find((r) => r.size === size)![page][way]

export function describeRead(view: ReadView) {
  const { sqls, bytes, models } = readings(view)
  const base = readings({ ...view, way: 'load' })
  const rows = sqls.reduce((n, s) => n + s.rows, 0)
  const total = `SQLを${sqls.length}回発行し、${count(rows)}行、${count(bytes)}バイトを受け取りました。`
  if (view.page === 'list')
    return (
      total +
      (view.way === 'load'
        ? '名簿のために読み込んだ予約を、そのまま集計に使っています。'
        : `名簿を表示するSQLに、集計のためのSQLが1回加わりました。`)
    )
  if (view.way === 'load')
    return `${total}数を表示するだけの画面のために、Reservationのオブジェクトを${count(models)}個作っています。`
  return `${total}Reservationのオブジェクトは作りません。データの量は、予約をすべて読み込む場合の約${(bytes / base.bytes) * 100 < 1 ? ((bytes / base.bytes) * 100).toFixed(1) : Math.round((bytes / base.bytes) * 100)}%です。`
}
