import { ListOrdered } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { cells, describe, digest, fixes, kinds, ranking, sorts, type Fix, type Sort } from '../../labs/measure/digest'

export interface DigestView {
  sort: Sort
  fix: Fix
}
const units = { average: 'ミリ秒', total: '秒', times: '回' }
export function DigestLab({ view, select }: { view: DigestView; select: (v: DigestView) => void }) {
  const rows = ranking(view.fix, view.sort)
  const { sort } = view
  return (
    <Lab
      title="昼の10分間に実行されたSQLを並べ替える"
      icon={ListOrdered}
      badge="実行記録"
      options={
        <>
          <Choice label="並べ替えに使う値" options={sorts} value={sort} onChange={(sort) => select({ ...view, sort })} />
          <Choice label="インデックスを追加するSQL" options={fixes} value={view.fix} onChange={(fix) => select({ ...view, fix })} />
        </>
      }
      result={describe(view.fix, sort)}
    >
      <Bars
        label={sorts.find((s) => s.value === sort)!.label}
        unit={units[sort]}
        rows={rows.map((row, i) => ({
          label: kinds[row.kind],
          parts: [{ name: '値', value: sort === 'total' ? Number((row.total / 1000).toFixed(2)) : Number(row[sort].toFixed(2)), tone: i ? 1 : 0 }],
        }))}
      />
      <Rows label="SQLの種類ごとの集計" columns={['SQL', '回数', '平均', '合計', '読んだ行', '返した行']} rows={rows.map(cells)} />
      <CodeBlock title={`1位のSQL（${kinds[rows[0].kind]}）`} lang="sql" code={digest.sqls[rows[0].kind].replace(' WHERE', '\nWHERE')} />
      <p className="assumption">「読んだ行」と「返した行」は1回の平均です。200人が募集ページを開いている10分間を想定して回数を決め、MySQLで続けて実行しました。</p>
    </Lab>
  )
}
