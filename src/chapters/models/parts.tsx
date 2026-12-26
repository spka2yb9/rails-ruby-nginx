import type { ReactNode } from 'react'
import { CodeBlock } from '../../components/code'
import { StepNav, useStep } from '../../components/Steps'
import { brief, compareRows, rowsAt, type Columns, type SqlStep, type Tables } from '../../labs/models/rows'
import './models.css'

const words = { added: '追加', removed: '削除', changed: '変更', same: '' }

/** 操作の前後でテーブルの行を比べ、追加、削除、変更を色と文字で示す。 */
export function RowChanges({
  columns,
  before,
  after,
  side,
  changed,
}: {
  columns: Columns
  before: Tables
  after: Tables
  /** テーブルを横に並べる */
  side?: boolean
  /** 変わった行だけを表示する。見出しの行数は、テーブル全体の行数にする。 */
  changed?: boolean
}) {
  return (
    <div className={side ? 'row-changes side' : 'row-changes'}>
      {Object.entries(columns).map(([name, cols]) => {
        const rows = compareRows(before[name], after[name]).filter((r) => !changed || r.state !== 'same')
        return (
          <section key={name}>
            <h3>
              <code>{name}</code>
              <small>{after[name].length}行</small>
            </h3>
            <div className="scroll">
              <table aria-label={name + ' テーブル'}>
                <thead>
                  <tr>
                    {cols.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                    <th>変化</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className={r.state}>
                      {r.cells.map((c, i) => (
                        <td key={i} className={'was' in c ? 'changed' : undefined}>
                          {'was' in c && <del>{c.was ?? 'NULL'}</del>}
                          {c.value === '' ? <i>空文字</i> : (c.value ?? <i>NULL</i>)}
                        </td>
                      ))}
                      <td>{words[r.state]}</td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td className="empty" colSpan={cols.length + 1}>
                        {changed ? '変わった行はありません' : '行はありません'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}
    </div>
  )
}

/** SQLを1つずつ進め、その時点のテーブルの行を右に表示する。条件を変えると、最後まで進めた状態になる。 */
export function SqlRows({
  id,
  code,
  columns,
  start,
  steps,
  note,
  children,
}: {
  /** 条件を表す値 */
  id: string
  /** SQLを発行したRubyのコード */
  code?: string
  columns: Columns
  start: Tables
  steps: SqlStep[]
  note?: ReactNode
  /** テーブルの下に表示する内容 */
  children?: ReactNode
}) {
  const [at, move] = useStep(id, steps.length)
  return (
    <>
      <StepNav at={at} last={steps.length} move={move} />
      <div className="sql-rows">
        <div>
          {code && <CodeBlock title="実行したコード" lang="rb" code={code} />}
          <ol className="sql-steps" aria-label="発行されたSQL">
            {!at && <li className="edge">まだSQLを発行していません。</li>}
            {steps.slice(0, at).map((s, i) => (
              <li
                key={i}
                className={s.error ? 'failed' : /^(BEGIN|COMMIT|ROLLBACK)$/.test(s.sql) ? 'edge' : undefined}
                aria-current={i + 1 === at ? 'step' : undefined}
              >
                <code>{brief(s.sql)}</code>
                {s.error && <small>　エラー</small>}
              </li>
            ))}
          </ol>
          {note && <p className="lab-note">{note}</p>}
        </div>
        <div>
          <RowChanges columns={columns} before={start} after={rowsAt(start, steps, at)} />
          {children}
        </div>
      </div>
    </>
  )
}
