import { useState } from 'react'
import { Armchair, Search, SearchX, UserSearch } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Execute, Rows, Workshop } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import { Verdicts } from '../waiting/parts'
import {
  describeCondition,
  describeGuided,
  describeMissing,
  describeVacancy,
  inputs,
  joinings,
  pickCondition,
  pickGuided,
  pickMissing,
  pickVacancy,
  reportQueries,
  reportRows,
  reportSetup,
  rests,
  sameAsRails,
  targets,
  uses,
  vacancyWays,
  words,
  writings,
  type Input,
  type Joining,
  type Mark,
  type Rest,
  type Target,
  type Use,
  type Vacancy,
  type Word,
  type Writing,
} from '../../labs/models/search'
import byRuby from '../../../examples/event_search/vacancies/ruby.rb?raw'
import byHaving from '../../../examples/event_search/vacancies/having.rb?raw'
import bySubquery from '../../../examples/event_search/vacancies/subquery.rb?raw'
import './models.css'

/** イベントや解説員を1行ずつ並べ、検索で表示されたかを色と文字で示す。 */
function Marks({ label, columns, rows }: { label: string; columns: string[]; rows: { cells: string[]; marks: Mark[] }[] }) {
  return (
    <div className="scroll">
      <table className="mark-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cells[0]}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
              {r.marks.map((m, i) => (
                <td key={'mark' + i} className={m.text && (m.good ? 'hit' : 'wrong')}>
                  {m.text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export interface ConditionView {
  writing: Writing
  input: Input
}
export function ConditionLab({ view, select }: { view: ConditionView; select: (v: ConditionView) => void }) {
  const run = pickCondition(view.writing, view.input)
  const [text, tone] = describeCondition(view.writing, view.input)
  return (
    <Lab
      title="入力を検索条件に変える"
      icon={Search}
      badge="実行記録"
      options={
        <>
          <Choice label="検索条件の書き方" options={writings} value={view.writing} onChange={(writing) => select({ ...view, writing })} />
          <Choice label="入力" options={inputs} value={view.input} onChange={(input) => select({ ...view, input })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        <div>
          <CodeBlock title="発行されたSQLの検索条件" lang="sql" code={run.sql} />
          <p className="lab-note">日時は日本時間に直して表示しています。</p>
        </div>
        <Marks label="主催者のイベント" columns={['イベント', '開始', '結果']} rows={run.rows} />
      </div>
    </Lab>
  )
}

export interface GuidedView {
  joining: Joining
  word: Word
}
export function GuidedLab({ view, select }: { view: GuidedView; select: (v: GuidedView) => void }) {
  const run = pickGuided(view.joining, view.word)
  const [text, tone] = describeGuided(view.joining, view.word)
  return (
    <Lab
      title="イベント名か解説員の名前で探す"
      icon={UserSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="検索条件の書き方" options={joinings} value={view.joining} onChange={(joining) => select({ ...view, joining })} />
          <Choice label="入力した言葉" options={words} value={view.word} onChange={(word) => select({ ...view, word })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        {run.error ? (
          <CodeBlock title="発生した例外" lang="txt" code={`${run.error.class}: ${run.error.message}`} />
        ) : (
          <CodeBlock title="発行されたSQLの結合と検索条件" lang="sql" code={run.sql} />
        )}
        <Marks label="イベントと解説員" columns={['イベント', '主催者', '解説員', '結果']} rows={run.rows} />
      </div>
    </Lab>
  )
}

export interface MissingView {
  target: Target
  rest: Rest
}
export function MissingLab({ view, select }: { view: MissingView; select: (v: MissingView) => void }) {
  const { ways, open, rows } = pickMissing(view.target, view.rest)
  const [text, tone] = describeMissing(view.target, view.rest)
  const guides = view.target === 'guides'
  return (
    <Lab
      title="関連する行がないものを探す"
      icon={SearchX}
      badge="実行記録"
      options={
        <>
          <Choice label="探すもの" options={targets} value={view.target} onChange={(target) => select({ ...view, target })} />
          <Choice label="テーブルの行" options={rests[view.target]} value={view.rest} onChange={(rest) => select({ ...view, rest })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sql-found">
        <Marks
          label={guides ? '解説員と担当' : 'イベントと予約'}
          columns={[...(guides ? ['解説員', '担当する進行表の行'] : ['イベント', '予約']), ...ways.map((w) => w.name)]}
          rows={rows}
        />
        <p className="lab-note">
          {guides
            ? `担当が決まっていない行　${open.map((title) => `${title}（guide_id は NULL）`).join('、') || 'なし'}`
            : '「表示されない」は、条件に合うのに見つからなかったイベントです。'}
        </p>
        <Verdicts
          label="書き方と発行されたSQL"
          columns={['書き方', '発行されたSQLの結合と検索条件']}
          rows={ways.map((w, i) => ({
            cells: [<code key="code">{w.code}</code>, <code key="sql">{w.sql}</code>],
            fit: rows.every((r) => r.marks[i].good !== false),
          }))}
        />
      </div>
    </Lab>
  )
}

const vacancyCode: Record<Vacancy, string> = { ruby: byRuby, having: byHaving, subquery: bySubquery }
export interface VacancyView {
  way: Vacancy
  use: Use
}
export function VacancyLab({ view, select }: { view: VacancyView; select: (v: VacancyView) => void }) {
  const run = pickVacancy(view.way, view.use)
  const [text, tone] = describeVacancy(view.way, view.use)
  return (
    <Lab
      title="残席のあるイベントを探す"
      icon={Armchair}
      badge="実行記録"
      options={
        <>
          <Choice label="残席の調べ方" options={vacancyWays} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="結果の使い方" options={uses} value={view.use} onChange={(use) => select({ ...view, use })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sql-rows sql-found">
        <CodeBlock
          title="実行したコード"
          lang="rb"
          code={`${extractRegion(vacancyCode[view.way], 'vacant')}\n\nvacant(@account.hosted_events).${view.use}`}
        />
        <div>
          <Verdicts
            label="発行されたSQLと、受け取った行数"
            columns={['発行されたSQL', '受け取った行']}
            rows={run.sql.map(([sql, rows]) => ({ cells: [<code key="sql">{sql}</code>, rows], fit: rows !== 'エラー' }))}
          />
          {run.error && (
            <p className="lab-note">
              <code>{run.error.message}</code>
            </p>
          )}
        </div>
      </div>
    </Lab>
  )
}

export function ReportLab({ code, change }: { code: string; change: (code: string) => void }) {
  const runner = useRunner()
  // 実行した後にSQLを変えたら、前の結果は見せない。
  const [ran, setRan] = useState<string>()
  const result = ran === code ? runner.result : undefined
  const step = result?.steps?.[0]
  const error = step?.error ?? result?.error
  const table = step?.tables.at(-1)
  const same = table && sameAsRails(code, table)
  return (
    <div className="report-lab">
      <Workshop
        label="8件の予約をSQLで集計する"
        mode="ブラウザで実行"
        left={
          <>
            <div className="row">
              {reportQueries.map((q) => (
                <button key={q.value} aria-pressed={code === q.sql} onClick={() => change(q.sql)}>
                  {q.label}
                </button>
              ))}
            </div>
            <label className="field">
              SQLを編集
              <textarea
                aria-label="予約を集計するSQL"
                className="inline-code"
                value={code}
                spellCheck={false}
                maxLength={2500}
                rows={13}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <Execute
              runner={runner}
              label="SQLを実行"
              execute={() => {
                setRan(code)
                runner.run({ lang: 'SQL', setup: reportSetup, steps: [code] })
              }}
            />
          </>
        }
        right={
          <>
            <div aria-live="polite" className="report-result">
              <h3>SQLの実行結果</h3>
              {error ? (
                <>
                  <p className="bad">{error}</p>
                  <p>ボタンを押すと、元のSQLに戻せます。</p>
                </>
              ) : table ? (
                <>
                  <Rows label="SQLの実行結果" columns={table.columns} rows={table.values} />
                  <p className={same ? 'good' : undefined}>
                    {same ? 'RailsとMySQLで実行した記録と同じ結果です。' : '編集したSQLの結果です。'}
                  </p>
                </>
              ) : step ? (
                <p>条件に合う行はありません。</p>
              ) : (
                <p>「SQLを実行」を押すと、ここに結果が表示されます。</p>
              )}
            </div>
            <h3>reservations テーブル</h3>
            <Rows label="reservations テーブル" columns={['id', 'event_id', 'name', 'created_at（UTC）', '日本時間']} rows={reportRows} />
          </>
        }
      />
    </div>
  )
}
