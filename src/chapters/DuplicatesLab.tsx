import { useState } from 'react'
import { ArrowRight, ListChecks, RotateCcw, SearchCheck, Users } from 'lucide-react'
import { Execute, Rows, Workshop } from '../components/Workshop'
import { Check, Choice } from '../components/controls'
import { CodeBlock } from '../components/code'
import { DuoSteps, StepNav, useStep } from '../components/Steps'
import { useRunner } from '../labs/useRunner'
import {
  describeLookup,
  describeMoment,
  hasIndex,
  indexes,
  keyColumns,
  matchers,
  moments,
  pickLookup,
  pickRace,
  receive,
  repairPresets,
  repairSetup,
  repairView,
  searches,
  surprises,
  trial,
  trialSetup,
  trialSteps,
  uniqueIndex,
  type Guard,
  type IndexKind,
  type KeyColumn,
  type Matcher,
  type SearchKind,
} from '../labs/duplicates'

export function ReceiptLab({ by, select }: { by: Matcher; select: (v: Matcher) => void }) {
  const items = receive(by)
  const wrong = items.filter((s) => s.accepted !== s.accept).length
  return (
    <section className="surface request-lab" aria-label="同じ申し込みかどうかを何で判定するか">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <ListChecks />
          5回の申し込みを判定する
        </h2>
        <span className="badge">シミュレーション</span>
      </div>
      <div className="draw-options">
        <Choice label="同じなら重複と見なす値" options={matchers} value={by} onChange={select} />
      </div>
      <div className="receipts">
        <div className="scroll">
          <table aria-label="届いた申し込みと判定の結果">
            <thead>
              <tr>
                <th>順番</th>
                <th>トークン</th>
                <th>会員ID</th>
                <th>名前</th>
                <th>イベントID</th>
                <th>状況</th>
                <th>判定</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s, i) => (
                <tr key={i} className={s.accepted === s.accept ? '' : 'mismatch'}>
                  <td>{i + 1}</td>
                  <td>{s.form}</td>
                  <td>{s.account}</td>
                  <td>{s.name}</td>
                  <td>{s.event}</td>
                  <td>{s.note}</td>
                  <td>
                    {s.accepted ? '新しく予約する' : `${s.first}件目の予約を表示`}
                    {s.accepted !== s.accept && <small>主催者のルールと違います</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p role="status" className={wrong ? 'bad' : 'good'}>
          {wrong
            ? `5回のうち${wrong}回は、主催者のルールと違う結果になりました。`
            : '5回とも、主催者のルールどおりになりました。'}
        </p>
      </div>
    </section>
  )
}

export interface LookupView {
  index: IndexKind
  query: SearchKind
}
export function IndexLab({ view, select }: { view: LookupView; select: (v: LookupView) => void }) {
  const record = pickLookup(view.index, view.query)
  return (
    <section className="surface request-lab" aria-label="インデックスと読んだ行数を比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <SearchCheck />
          1万件の予約を検索する
        </h2>
        <span className="badge">MySQLの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="インデックス"
          options={indexes}
          value={view.index}
          onChange={(index) => select({ ...view, index })}
        />
        <Choice
          label="検索条件"
          options={searches}
          value={view.query}
          onChange={(query) => select({ ...view, query })}
        />
      </div>
      <div className="lookup" role="status">
        <CodeBlock title="実行したSQL" lang="sql" code={`SELECT * FROM reservations\nWHERE ${record.where};`} />
        <dl>
          <div>
            <dt>読んだ行</dt>
            <dd>{record.read.toLocaleString('ja-JP')}行</dd>
          </div>
          <div>
            <dt>見つかった行</dt>
            <dd>{record.found}行</dd>
          </div>
        </dl>
        <div className="lookup-bar" aria-hidden>
          <span style={{ width: record.read / 100 + '%' }} />
        </div>
        <small>バー全体が1万行です。</small>
        <p>{describeLookup(view.index, view.query)}</p>
      </div>
    </section>
  )
}

export interface RaceView {
  guard: Guard
  together: boolean
}
export function RaceLab({ view, select }: { view: RaceView; select: (v: RaceView) => void }) {
  const steps = moments(view.guard, view.together)
  const race = pickRace(view.guard, view.together)
  const [at, move] = useStep(view, steps.length)
  const finished = at === steps.length
  return (
    <section className="surface request-lab" aria-label="2つの申し込みが発行したSQL">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Users />
          続けて届いた2つの申し込み
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="二重予約を防ぐ方法"
          options={[
            { value: 'validation', label: 'Railsのバリデーションだけ' },
            { value: 'index', label: 'ユニークインデックスと例外処理' },
          ]}
          value={view.guard}
          onChange={(guard) => select({ ...view, guard })}
        />
        <Choice
          label="リクエストのタイミング"
          options={[
            { value: 'one', label: 'Aが終わってからB' },
            { value: 'both', label: 'ほぼ同時' },
          ]}
          value={view.together ? 'both' : 'one'}
          onChange={(value) => select({ ...view, together: value === 'both' })}
        />
      </div>
      <div className="race-body">
        <StepNav at={at} last={steps.length} move={move} />
        <DuoSteps
          names={['先に届いた申し込み', '後から届いた申し込み']}
          moments={steps}
          at={at}
          start="まだSQLを発行していません。どちらも会員ID 2の青木 葵さんが、イベント7に申し込みます。"
          describe={(m, i) =>
            describeMoment(
              m,
              view.guard,
              steps.slice(0, i).some((s) => s.sql === 'COMMIT'),
            )
          }
        />
        <div role="status" className="race-result">
          {finished && (
            <>
              <p className={race.rows.length > 1 ? 'bad' : 'good'}>
                保存された予約は{race.rows.length}件です。
                {race.rows.length > 1 && '青木 葵さんが名簿に2回載ります。'}
              </p>
              <p>
                {race.responses.map((r, i) => (
                  <span key={i}>
                    {'AB'[i]}へのレスポンスは{r.status}
                    {r.path ? `で、${r.path} にリダイレクトします。` : 'です。'}
                  </span>
                ))}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export function UniqueLab({
  columns,
  select,
}: {
  columns: KeyColumn[]
  select: (v: KeyColumn[]) => void
}) {
  const runner = useRunner()
  // 実行した後にカラムを変えたら、前の結果は見せない。
  const [ran, setRan] = useState<KeyColumn[]>()
  const result = ran === columns ? runner.result : undefined
  const steps = result?.steps
  const odd = steps ? surprises(steps) : []
  return (
    <div className="unique-lab">
      <Workshop
        label="ユニークにするカラムの組み合わせを試す"
        mode="ブラウザで実行"
        left={
          <>
            <h3>ユニークインデックスのカラム</h3>
            <div className="key-columns">
              {keyColumns.map((name) => (
                <Check
                  key={name}
                  label={name}
                  checked={columns.includes(name)}
                  onChange={(on) =>
                    select(keyColumns.filter((c) => (c === name ? on : columns.includes(c))))
                  }
                />
              ))}
            </div>
            <CodeBlock
              title="これから追加するインデックス"
              lang="sql"
              code={uniqueIndex(columns) || '-- ユニークインデックスなし'}
            />
            <Execute
              runner={runner}
              label="9回の操作を試す"
              execute={() => {
                setRan(columns)
                runner.run({ lang: 'SQL', setup: trialSetup(columns), steps: trialSteps })
              }}
            />
            <p className="small">
              <code>confirmed_account_id</code> は、予約中なら会員ID、キャンセル済みなら <code>NULL</code>{' '}
              になるカラムです。
            </p>
          </>
        }
        right={
          <div aria-live="polite">
            {steps ? (
              <>
                <ol className="trial-steps">
                  {trial.steps.map((s, i) => {
                    const done = !steps[i].error
                    return (
                      <li key={i} className={odd.includes(i + 1) ? 'mismatch' : ''}>
                        <span>{s.label}</span>
                        <b>{done ? '成功' : 'エラー'}</b>
                        {odd.includes(i + 1) && (
                          <small>{s.expected ? '成功するはずの操作です。' : 'エラーにしたい申し込みです。'}</small>
                        )}
                      </li>
                    )
                  })}
                </ol>
                <p className={odd.length ? 'bad' : 'good'}>
                  {odd.length
                    ? `9回のうち${odd.length}回が、主催者のルールと違いました。`
                    : '9回とも、主催者のルールどおりになりました。'}
                </p>
              </>
            ) : result?.error ? (
              <p className="bad">{result.error}</p>
            ) : (
              <p>
                {result?.text ??
                  'カラムを選んで実行すると、申し込みとキャンセルを順に試し、エラーになった操作を表示します。'}
              </p>
            )}
          </div>
        }
      >
        {steps && (
          <details className="trial-rows">
            <summary>実行後の reservations テーブルを見る</summary>
            <Rows
              label="実行後の reservations テーブル"
              columns={steps.at(-1)!.tables[0]?.columns ?? []}
              rows={steps.at(-1)!.tables[0]?.values ?? []}
            />
          </details>
        )}
      </Workshop>
    </div>
  )
}

const initialRows = [
  ['1', '7', '2', '青木 葵', 'confirmed'],
  ['2', '7', '2', '青木 葵', 'confirmed'],
  ['3', '7', '1', '伊藤', 'confirmed'],
  ['4', '8', '2', '青木 葵', 'confirmed'],
]
export function RepairLab() {
  const runner = useRunner()
  const [code, edit] = useState<string>(repairPresets[0][1])
  const [state, save] = useState({ history: [] as string[], rows: initialRows, unique: false })
  const [step] = runner.result?.steps?.slice(-3) ?? []
  const error = runner.result?.error ?? step?.error
  const table = step?.tables.at(-1)
  const execute = () =>
    runner.run(
      { lang: 'SQL', setup: repairSetup, steps: [...state.history, code, repairView, hasIndex] },
      ({ steps = [] }) => {
        const [now, view, index] = steps.slice(-3)
        if (now.error) return
        save({
          history: [...state.history, code],
          rows: view.tables[0]?.values ?? [],
          unique: index.tables[0]?.values[0][0] === '1',
        })
      },
    )
  return (
    <Workshop
      label="重複があるテーブルにユニークインデックスを追加する"
      mode="ブラウザで実行"
      left={
        <>
          <div className="row choices">
            {repairPresets.map(([label, sql]) => (
              <button
                key={label}
                aria-pressed={code === sql}
                disabled={runner.busy}
                onClick={() => {
                  edit(sql)
                  runner.finish()
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="field">
            SQLを編集
            <textarea
              aria-label="reservations テーブルを修正するSQL"
              className="inline-code"
              value={code}
              spellCheck={false}
              maxLength={2500}
              rows={6}
              disabled={runner.busy}
              onChange={(e) => {
                edit(e.target.value)
                runner.finish()
              }}
            />
          </label>
          <Execute runner={runner} label="SQLを実行" execute={execute} />
          <button
            className="repair-reset"
            disabled={runner.busy || !state.history.length}
            onClick={() => {
              save({ history: [], rows: initialRows, unique: false })
              runner.finish()
            }}
          >
            <RotateCcw size={14} />
            テーブルを元に戻す
          </button>
        </>
      }
      right={
        <div aria-live="polite">
          <div className="bar">
            <h3>reservations テーブル</h3>
            <small>ユニークインデックス　{state.unique ? 'あり' : 'なし'}</small>
          </div>
          <Rows
            label="修正中の reservations テーブル"
            columns={['id', 'event_id', 'account_id', 'name', 'status']}
            rows={state.rows}
          />
          {error ? (
            <>
              <p className="bad">{error}</p>
              <p>
                {error.includes('UNIQUE constraint')
                  ? /create\s+unique/i.test(code)
                    ? '重複した予約が残っているので、インデックスを作成できませんでした。'
                    : '同じ会員の予約がすでにあるので、重複エラーになりました。'
                  : 'SQLを確認してください。テーブルは変更されていません。'}
              </p>
            </>
          ) : table ? (
            <>
              <h3 className="mini">SQLが返した行</h3>
              <Rows label="SQLが返した行" columns={table.columns} rows={table.values} />
            </>
          ) : step ? (
            <p>{/^\s*select/i.test(code) ? '条件に合う行はありません。' : 'SQLを実行しました。上のテーブルを確認してください。'}</p>
          ) : (
            <p>
              {runner.result?.text ?? (
                <>
                  左のボタンを順に試してください
                  <ArrowRight size={14} aria-hidden />
                </>
              )}
            </p>
          )}
        </div>
      }
    />
  )
}
