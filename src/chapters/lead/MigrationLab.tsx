import { FileInput } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import { rehearse, runs, views, type Run, type View } from '../../labs/lead/migration'

/** リハーサルの節では1回目と2回目を、切り替えの節では2回目と、前もって移した場合を比べる。 */
export function MigrationLab({
  cutover = false,
  run,
  view,
  select,
}: {
  cutover?: boolean
  run: Run
  view: View
  select: (run: Run, view: View) => void
}) {
  const got = rehearse(run)
  return (
    <Lab
      title={cutover ? '移さなかった行と、移す日による差を調べる' : '里山クラブのデータを移す'}
      icon={FileInput}
      badge="実行記録"
      options={
        <>
          <Choice label="移し方" options={cutover ? runs.slice(1) : runs.slice(0, 2)} value={run} onChange={(v) => select(v, view)} />
          <Choice label="見る記録" options={views} value={view} onChange={(v) => select(run, v)} />
        </>
      }
      tone={got.gaps.length ? 'bad' : 'good'}
      result={
        got.gaps.length
          ? `理由の分からない差が${got.gaps.length}か所にあります。`
          : '前のシステムとの差には、すべて理由が付いています。'
      }
    >
      {view === 'numbers' ? (
        <Verdicts
          label="前のシステムとの比較"
          columns={['比べる数', '前のシステム', '移した', '移さなかった（理由あり）', '理由の分からない差']}
          rows={got.rows.map((r) => ({ cells: [r.name, ...r.cells], fit: !r.gap }))}
        />
      ) : view === 'wrong' ? (
        got.wrong.length ? (
          <Rows
            label="前のシステムと値が違った行"
            columns={['項目', '番号', 'CSVの値', '移した後の値', '同じ間違い']}
            rows={got.wrong.map((w) => [w.item, w.no, w.before, w.after, w.lines + '行'])}
          />
        ) : (
          <p className="lab-note">移したすべての行で、開催日、入金額、状態が前のシステムと一致しました。</p>
        )
      ) : (
        <Rows
          label="移さなかった行の理由"
          columns={['移すもの', '理由', '行数', '番号の例']}
          rows={got.reasons.map((r) => [r.kind, r.reason, r.lines + '行', r.sample])}
        />
      )}
    </Lab>
  )
}
