import { useState } from 'react'
import { Armchair, Table2 } from 'lucide-react'
import { Execute, Rows, Workshop } from '../components/Workshop'
import { Choice } from '../components/controls'
import { CodeBlock } from '../components/code'
import { StepNav, useStep } from '../components/Steps'
import { useRunner } from '../labs/useRunner'
import {
  compareSeats,
  countWays,
  describeJudge,
  events,
  judgeSteps,
  pickCount,
  roster,
  seatQueries,
  seatSetup,
  toggle,
  type CountWay,
  type Operator,
  type Ticket,
} from '../labs/seats'

export interface SeatState {
  tickets: Ticket[]
  code: string
}
export function SeatLab({
  tab,
  state,
  change,
}: {
  tab: number
  state: SeatState
  change: (next: Partial<SeatState>) => void
}) {
  const { tickets, code } = state
  const runner = useRunner()
  // 実行した後にSQLかステータスを変えたら、前の結果は見せない。
  const [ran, setRan] = useState<SeatState>()
  const result = ran === state ? runner.result : undefined
  const step = result?.steps?.[0]
  const table = step?.tables.at(-1)
  const gaps = compareSeats(table, tickets)
  return (
    <div className="seat-lab">
      <Workshop
        label="予約のステータスを変えて残席数を計算する"
        mode="ブラウザで実行"
        left={
          <>
            <h3>reservations テーブル</h3>
            <div className="scroll">
              <table aria-label="reservations テーブル">
                <thead>
                  <tr>
                    <th>id</th>
                    <th>event_id</th>
                    <th>name</th>
                    <th>status</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td>{t.id}</td>
                      <td>{t.event}</td>
                      <td>{t.name}</td>
                      <td>
                        <select
                          aria-label={`予約番号${t.id}の status`}
                          value={t.status}
                          onChange={() => change({ tickets: toggle(tickets, t.id) })}
                        >
                          <option>confirmed</option>
                          <option>cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row choices">
              {seatQueries
                .filter((q) => q.tab === tab)
                .map((q) => (
                  <button key={q.label} aria-pressed={code === q.sql} onClick={() => change({ code: q.sql })}>
                    {q.label}
                  </button>
                ))}
            </div>
            <label className="field">
              SQLを編集
              <textarea
                aria-label="残席数を計算するSQL"
                className="inline-code"
                value={code}
                spellCheck={false}
                maxLength={2500}
                rows={Math.max(8, code.split('\n').length)}
                onChange={(e) => change({ code: e.target.value })}
              />
            </label>
            <Execute
              runner={runner}
              label="SQLを実行"
              execute={() => {
                setRan(state)
                runner.run({ lang: 'SQL', setup: seatSetup(tickets), steps: [code] })
              }}
            />
          </>
        }
        right={
          <>
            <h3>主催者の名簿から計算した残席数</h3>
            <Rows
              label="名簿から計算した残席数"
              columns={['イベント', '名簿', '定員', '残席数']}
              rows={roster(tickets).map((e) => [
                `${e.id} ${e.title}`,
                e.names.join('、') || '0人',
                String(e.capacity),
                String(e.remaining),
              ])}
            />
            <div aria-live="polite" className="seat-result">
              <h3>SQLの実行結果</h3>
              {(step?.error ?? result?.error) ? (
                <>
                  <p className="bad">{step?.error ?? result?.error}</p>
                  <p>左のボタンを押すと、元のSQLに戻せます。</p>
                </>
              ) : table ? (
                <>
                  <Rows label="SQLの実行結果" columns={table.columns} rows={table.values} />
                  {gaps &&
                    (gaps.length ? (
                      gaps.map((gap) => (
                        <p className="bad" key={gap}>
                          {gap}
                        </p>
                      ))
                    ) : (
                      <p className="good">3つのイベントとも、名簿から計算した残席数と一致しています。</p>
                    ))}
                </>
              ) : step ? (
                <p>条件に合う行はありません。</p>
              ) : (
                <p>{result?.text ?? '左でSQLを選び、「SQLを実行」を押してください。'}</p>
              )}
            </div>
          </>
        }
      />
    </div>
  )
}

export interface CountView {
  way: CountWay
  total: number
}
export function CountLab({ view, select }: { view: CountView; select: (v: CountView) => void }) {
  const record = pickCount(view.way, view.total)
  const found = new Map(record.result.map(([id, count]) => [id, count]))
  const rest = record.total - record.sql.length
  return (
    <section className="surface request-lab" aria-label="Railsで予約中の人数を数える4つの書き方">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Table2 />
          書き方ごとに発行されるSQLを比べる
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="書き方"
          options={countWays}
          value={view.way}
          onChange={(way) => select({ ...view, way })}
        />
        <Choice
          label="イベントの件数"
          options={[
            { value: '3', label: '3件' },
            { value: '30', label: '30件' },
          ]}
          value={String(view.total)}
          onChange={(total) => select({ ...view, total: Number(total) })}
        />
      </div>
      <div className="journey">
        <div>
          <CodeBlock title="Railsのコード" lang="rb" code={record.code} />
          <h3>イベントごとの予約中の人数</h3>
          <Rows
            label="イベントごとの予約中の人数"
            columns={['イベント', '人数']}
            rows={events.map((e) => [`${e.id} ${e.title}`, found.has(e.id) ? `${found.get(e.id)}人` : '結果に含まれない'])}
          />
          {view.total === 30 && (
            <p>
              {record.result.length === 30
                ? 'イベントIDが10から36までのイベントは、どれも0人でした。'
                : 'イベントIDが10から36までのイベントも、結果に含まれません。'}
            </p>
          )}
        </div>
        <div className="journey-result" role="status">
          <h3>発行されたSQL　{record.total}本</h3>
          <ol className="sent-sql">
            {record.sql.map((sql, i) => (
              <li key={i}>
                <code>{sql}</code>
              </li>
            ))}
          </ol>
          {rest > 0 && <p>この後に、イベントIDだけが違うSQLが{rest}本続きます。</p>}
        </div>
      </div>
    </section>
  )
}

export function JudgeLab({ operator, select }: { operator: Operator; select: (v: Operator) => void }) {
  const steps = judgeSteps(operator)
  const [at, move] = useStep(operator, steps.length - 1)
  const step = steps[at]
  const over = step.roster.length > step.capacity
  return (
    <section className="surface request-lab" aria-label="満席の判定条件を比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Armchair />
          申し込みを受け付けるか判定する
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="満席と判定する条件"
          options={[
            { value: '==', label: '予約中の人数 == 定員' },
            { value: '>=', label: '予約中の人数 >= 定員' },
          ]}
          value={operator}
          onChange={select}
        />
      </div>
      <div className="journey">
        <div>
          <StepNav at={at} last={steps.length - 1} move={move} />
          <ol className="judge-steps">
            {steps.map((s, i) => (
              <li key={i} aria-current={i === at ? 'step' : undefined} className={i > at ? 'later' : ''}>
                <span>
                  {s.who && s.who + (s.status === null ? 'が' : 'さんが')}
                  {s.action}
                </span>
                <b className={s.status === 409 ? 'stopped' : ''}>{i > at ? '' : (s.status ?? '')}</b>
              </li>
            ))}
          </ol>
        </div>
        <div className="journey-result">
          <p className="journey-now" role="status">
            {describeJudge(step)}
          </p>
          <h3>
            予約 {step.roster.length}人 / 定員 {step.capacity}人
          </h3>
          <div className="judge-seats">
            {step.roster.map((name, i) => (
              <span key={name} className={i >= step.capacity ? 'over' : ''}>
                <Armchair size={18} />
                {name}
              </span>
            ))}
            {Array.from({ length: step.remaining }, (_, i) => (
              <span key={i} className="vacant">
                <Armchair size={18} />
                空席
              </span>
            ))}
          </div>
          <p>
            募集ページに表示する残席数は{step.remaining}です。
            {over && `予約は定員を${step.roster.length - step.capacity}人超えています。`}
          </p>
        </div>
      </div>
    </section>
  )
}
