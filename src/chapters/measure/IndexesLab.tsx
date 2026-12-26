import { useState } from 'react'
import { ArrowDownWideNarrow, BookOpenText, Combine, HardDriveDownload, ScanSearch, ScrollText } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Execute, Rows } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import {
  analyzeText,
  choreCode,
  chores,
  conditionOf,
  conditions,
  countReads,
  dayLabel,
  describeLayout,
  describeMoving,
  describePlan,
  describeRun,
  eraseOf,
  erasers,
  explainRows,
  exporters,
  exportOf,
  layout,
  movingPages,
  movings,
  orders,
  pageCode,
  pageNumbers,
  pageOf,
  pagers,
  planKeys,
  planOf,
  planSetup,
  rowsRead,
  searches,
  searchSql,
  tableSize,
  works,
  writeSets,
  type Chore,
  type Condition,
  type Eraser,
  type Exporter,
  type Moving,
  type Order,
  type PageNumber,
  type Pager,
  type PlanKey,
  type Search,
  type Work,
} from '../../labs/measure/indexes'

export interface OrderView {
  order: Order
  search: Search
}
export function OrderLab({ view, select }: { view: OrderView; select: (v: OrderView) => void }) {
  const runner = useRunner()
  // 条件を変えたら、前の条件の実行計画は表示しない。
  const [ran, setRan] = useState<OrderView>()
  const step = ran === view ? runner.result?.steps?.[0] : undefined
  return (
    <Lab
      title="インデックスの並び順と、読む範囲"
      icon={ArrowDownWideNarrow}
      badge="ブラウザで実行"
      options={
        <>
          <Choice label="インデックスのカラム" options={orders} value={view.order} onChange={(order) => select({ ...view, order })} />
          <Choice label="検索条件" options={searches} value={view.search} onChange={(search) => select({ ...view, search })} />
        </>
      }
      result={describeLayout(view.order, view.search)}
    >
      <figure className="ordered">
        <figcaption>
          {view.order === 'none' ? '予約のテーブル（IDの順）' : 'インデックスの並び順'}
          <span>
            <small className="read">読む範囲</small>
            <small className="read hit">条件に合う</small>
          </span>
        </figcaption>
        <ol>
          {layout(view.order, view.search).map((e) => (
            <li key={e.id} className={(e.read ? 'read' : '') + (e.hit ? ' hit' : '')}>
              <span>{e.source}</span>
              <span>{dayLabel(e.day)}</span>
              {e.read && <span className="visually-hidden">読む</span>}
              {e.hit && <span className="visually-hidden">条件に合う</span>}
            </li>
          ))}
        </ol>
      </figure>
      <p className="assumption">図は20件に減らした例です。下のボタンを押すと、ブラウザの中のSQLiteに2,000件のテーブルとインデックスを作成し、実行計画を調べます。</p>
      <CodeBlock title="SQLiteで実行するSQL" lang="sql" code={'EXPLAIN QUERY PLAN\n' + searchSql(view.search)} />
      <Execute
        runner={runner}
        label="SQLiteの実行計画を調べる"
        execute={() => {
          setRan(view)
          runner.run({ lang: 'SQL', setup: planSetup(view.order), steps: ['EXPLAIN QUERY PLAN ' + searchSql(view.search)] })
        }}
      />
      {step && (
        <Rows label="SQLiteの実行計画" columns={['SQLiteの実行計画']} rows={(step.tables[0]?.values ?? []).map((r) => [r[3]])} empty={step.error} />
      )}
      {ran === view && runner.result?.error && <p className="bad">{runner.result.error}</p>}
    </Lab>
  )
}

export type Tool = 'explain' | 'analyze'
export interface PlanView {
  index: PlanKey
  tool: Tool
}
const tools = [
  { value: 'explain', label: 'EXPLAIN' },
  { value: 'analyze', label: 'EXPLAIN ANALYZE' },
] as const
export function PlanLab({ view, select }: { view: PlanView; select: (v: PlanView) => void }) {
  const { index, table } = countReads(view.index)
  return (
    <Lab
      title="10万件の予約から300件を検索する"
      icon={BookOpenText}
      badge="実行記録"
      options={
        <>
          <Choice label="インデックスのカラム" options={planKeys} value={view.index} onChange={(index) => select({ ...view, index })} />
          <Choice label="実行計画の調べ方" options={tools} value={view.tool} onChange={(tool) => select({ ...view, tool })} />
        </>
      }
      result={describePlan(view.index)}
    >
      <Bars
        label="MySQLが読んだ件数"
        unit="件"
        rows={[
          { label: 'インデックスのエントリ', parts: [{ name: '件数', value: index, tone: 1 }] },
          { label: 'テーブルの行', parts: [{ name: '件数', value: table, tone: 2 }] },
          { label: '検索結果', parts: [{ name: '件数', value: 300, tone: 0 }] },
        ]}
      />
      {view.tool === 'explain' ? (
        <Rows label="EXPLAINの結果" columns={['項目', '値', '意味']} rows={explainRows(planOf(view.index).explain)} />
      ) : (
        <CodeBlock title="EXPLAIN ANALYZE の結果（コストと時間を除く）" lang="txt" code={analyzeText(view.index)} />
      )}
    </Lab>
  )
}

export interface ConditionView {
  search: Condition
  way: 0 | 1
}
export function ConditionLab({ view, select }: { view: ConditionView; select: (v: ConditionView) => void }) {
  const { by, ways } = conditionOf(view.search)
  const { run } = ways[view.way]
  return (
    <Lab
      title="10万件を検索したときに読んだ件数"
      icon={ScanSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="検索する内容" options={conditions} value={view.search} onChange={(search) => select({ ...view, search })} />
          <Choice
            label={by}
            options={ways.map(({ label }, i) => ({ value: String(i), label }))}
            value={String(view.way)}
            onChange={(way) => select({ ...view, way: Number(way) as 0 | 1 })}
          />
        </>
      }
      result={describeRun(run)}
    >
      <CodeBlock title="MySQLで実行したSQL" lang="sql" code={run.sql} />
      <Bars
        label="読んだ件数"
        unit="件"
        rows={ways.map((w, i) => ({ label: w.label, parts: [{ name: '件数', value: rowsRead(w.run), tone: i === view.way ? 0 : 1 }] }))}
      />
      <Bars
        label="検索にかかった時間（21回の中央値）"
        unit="ミリ秒"
        rows={ways.map((w, i) => ({ label: w.label, parts: [{ name: '時間', value: w.run.ms, tone: i === view.way ? 0 : 1 }] }))}
      />
      <Rows label="EXPLAINの結果" columns={['項目', '値', '意味']} rows={explainRows(run.explain)} />
      {run.warnings.length > 0 && <CodeBlock title="SHOW WARNINGS の結果（1件目）" lang="txt" code={run.warnings[0].replace(' due to', '\ndue to')} />}
    </Lab>
  )
}

export interface PagerView {
  look: 'reads' | 'moving'
  pager: Pager
  page: PageNumber
  moving: Moving
}
const looks = [
  { value: 'reads', label: '読む件数' },
  { value: 'moving', label: '途中でデータが変わった場合' },
] as const
export function PagerLab({ view, select }: { view: PagerView; select: (v: PagerView) => void }) {
  const reads = view.look === 'reads'
  // 途中でデータが変わる場合は、続きを正しく取得できる2つの方法だけを記録している。
  const moving = view.pager === 'offset' ? 'offset' : 'cursor'
  const pager = reads ? view.pager : moving
  const page = pageOf(pager, view.page)
  const moved = describeMoving(view.moving, moving)
  const count = (n: PageNumber) => pageOf(pager, n).read
  const text = !reads
    ? moved.text
    : page.right
      ? `${view.page}ページ目の20件を取得するために、インデックスのエントリを${count(view.page).toLocaleString('ja-JP')}件読みました。`
      : page.first
        ? `${view.page}ページ目に別の20件が表示されました。前のページと日時が同じ予約を読み飛ばしています。`
        : `${view.page}ページ目は空になりました。前のページと日時が同じ予約を読み飛ばしています。`
  return (
    <Lab
      title="20件ずつ次のページを取得する"
      icon={ScrollText}
      badge="実行記録"
      options={
        <>
          <Choice label="調べる内容" options={looks} value={view.look} onChange={(look) => select({ ...view, look })} />
          <Choice label="ページネーションの方法" options={reads ? pagers : pagers.slice(0, 2)} value={pager} onChange={(pager) => select({ ...view, pager })} />
          {reads ? (
            <Choice
              label="開くページ"
              options={pageNumbers.map((n) => ({ value: String(n), label: n + 'ページ目' }))}
              value={String(view.page)}
              onChange={(n) => select({ ...view, page: Number(n) as PageNumber })}
            />
          ) : (
            <Choice label="1ページ目を読んでいる間に" options={movings} value={view.moving} onChange={(moving) => select({ ...view, moving })} />
          )}
        </>
      }
      result={text}
      tone={(reads ? page.right : moved.ok) ? 'good' : 'bad'}
    >
      {reads ? (
        <>
          <CodeBlock title="app/controllers/reservations_controller.rb" lang="rb" code={pageCode(pager)} />
          <Bars
            label="1ページを取得するために読んだインデックスのエントリ"
            unit="件"
            max={10000}
            rows={pageNumbers.map((n) => ({ label: n + 'ページ目', parts: [{ name: 'エントリ', value: count(n), tone: n === view.page ? 0 : 1 }] }))}
          />
        </>
      ) : (
        <div className="held-pair">
          {movingPages(view.moving, moving).map((names, i) => (
            <div key={i} className="held">
              <h3>{i + 1}ページ目</h3>
              <p>{names.map((n) => '参加者' + n).join('、')}</p>
            </div>
          ))}
        </div>
      )}
    </Lab>
  )
}

export function WriteLab({ work, select }: { work: Work; select: (v: Work) => void }) {
  const unit = work === 'size' ? 'MB' : 'KB'
  const [base, , , four] = writeSets
  return (
    <Lab
      title="インデックスを追加したときの書き込み量"
      icon={HardDriveDownload}
      badge="実行記録"
      options={<Choice label="比べる内容" options={works} value={work} onChange={select} />}
      result={
        work === 'size'
          ? `追加した4つのインデックスは合わせて${four.size}MBです。予約のテーブルは${tableSize}MBなので、テーブルに近いサイズになりました。`
          : `redoログに書き込んだ量は、インデックスを追加する前が約${base[work]}KB、4つ追加した後が約${four[work].toLocaleString('ja-JP')}KBです。`
      }
    >
      <Bars
        label={work === 'size' ? '追加したインデックスのサイズ' : 'redoログに書き込んだ量'}
        unit={unit}
        rows={writeSets.map((s) => ({ label: s.name, parts: [{ name: '量', value: s[work], tone: 2 }] }))}
      />
      <Rows label="追加したインデックス" columns={['条件', '追加したインデックスのカラム']} rows={writeSets.map((s) => [s.name, s.indexes.map((i) => `(${i})`).join('　') || 'なし'])} />
    </Lab>
  )
}

export interface ChoreView {
  chore: Chore
  eraser: Eraser
  exporter: Exporter
}
export function ChoreLab({ view, select }: { view: ChoreView; select: (v: ChoreView) => void }) {
  const erase = view.chore === 'erase'
  const { left, blocks } = eraseOf(view.eraser)
  const out = exportOf(view.exporter)
  const n = (v: number) => v.toLocaleString('ja-JP')
  return (
    <Lab
      title="大量の予約をバッチ処理する"
      icon={Combine}
      badge="実行記録"
      options={
        <>
          <Choice label="処理の内容" options={chores} value={view.chore} onChange={(chore) => select({ ...view, chore })} />
          {erase ? (
            <Choice label="繰り返しの方法" options={erasers} value={view.eraser} onChange={(eraser) => select({ ...view, eraser })} />
          ) : (
            <Choice label="取得方法" options={exporters} value={view.exporter} onChange={(exporter) => select({ ...view, exporter })} />
          )}
        </>
      }
      result={
        erase
          ? left
            ? `例外は発生しませんでしたが、${n(left)}件の備考が残っています。`
            : '4,000件の備考をすべて削除しました。'
          : `SQLを${n(out.queries)}本実行し、1回に作成した予約のモデルは${out.held ? `最大${n(out.held)}個` : '0個'}でした。`
      }
      tone={erase ? (left ? 'bad' : 'good') : undefined}
    >
      <CodeBlock title={erase ? 'lib/note_eraser.rb' : 'lib/reservation_export.rb'} lang="rb" code={choreCode(erase ? view.eraser : view.exporter)} />
      {erase ? (
        <Rows
          label="予約番号の範囲ごとに残った備考"
          columns={['予約番号', '残った備考']}
          rows={blocks.map((b, i) => [`${n(i * 1000 + 1)}〜${n((i + 1) * 1000)}`, `${n(b)}件`])}
        />
      ) : (
        <Rows
          label="CSVの出力で実行したSQLと、作成したモデル"
          columns={['取得方法', '実行したSQL', '1本のSQLで取得した最大の行数', '1回に作成したモデル']}
          rows={exporters.map(({ value, label }) => {
            const e = exportOf(value)
            return [label, `${n(e.queries)}本`, `${n(e.most)}行`, `${n(e.held)}個`]
          })}
        />
      )}
    </Lab>
  )
}
