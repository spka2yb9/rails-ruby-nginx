import { useState } from 'react'
import { BellRing, CalendarX2, History, Mail, MailX, OctagonX, RotateCcw } from 'lucide-react'
import { Execute, Rows, Workshop } from '../components/Workshop'
import { Choice } from '../components/controls'
import { CodeBlock, extractRegion } from '../components/code'
import { StepNav, useStep } from '../components/Steps'
import { useRunner } from '../labs/useRunner'
import { tidy } from '../labs/timeline'
import type { StepResult } from '../labs/sqlSteps'
import {
  commitSteps,
  describeNotice,
  describeStop,
  groupSql,
  outcomes,
  pickNotice,
  pickScope,
  pickStop,
  pickTrail,
  pickWay,
  trails,
  txPresets,
  txViews,
  unexplained,
  ways,
  type Outcome,
  type Scope,
  type Timing,
  type Together,
  type Trail,
  type Way,
} from '../labs/commit'
import club from '../../examples/paper_trail/setup.rb?raw'
import clubWays from '../../examples/paper_trail/ways.rb?raw'

const start = { status: 'confirmed', changes: [] as (string | number)[][] }
function Held({ title, held, label }: { title: string; held: typeof start; label: string }) {
  return (
    <div className="held">
      <h3>{title}</h3>
      <Rows label={label + '　予約'} columns={['id', 'name', 'status']} rows={[['3', '森', held.status]]} />
      <Rows
        label={label + '　変更履歴'}
        columns={['reservation_id', 'action', 'reason']}
        rows={held.changes.map((c) => c.map(String))}
        empty="変更履歴はありません"
      />
    </div>
  )
}

export interface StopView {
  kind: Together
  blank: boolean
}
export function StopLab({ view, select }: { view: StopView; select: (v: StopView) => void }) {
  const { steps } = pickStop(view.kind, view.blank)
  const [at, move] = useStep(view, steps.length)
  const now = steps[at - 1]
  const left = now?.left ?? start
  return (
    <section className="surface request-lab" aria-label="キャンセルの処理を途中で中断する">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <OctagonX />
          キャンセルの処理を途中で中断する
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="トランザクション"
          options={[
            { value: 'loose', label: '別々' },
            { value: 'together', label: '1つにまとめる' },
          ]}
          value={view.kind}
          onChange={(kind) => select({ ...view, kind })}
        />
        <Choice
          label="キャンセルの理由"
          options={[
            { value: 'written', label: '電話で連絡' },
            { value: 'blank', label: '空欄' },
          ]}
          value={view.blank ? 'blank' : 'written'}
          onChange={(value) => select({ ...view, blank: value === 'blank' })}
        />
      </div>
      <div className="journey">
        <div>
          <StepNav at={at} last={steps.length} move={move} />
          <ol className="sent-steps">
            {steps.map((s, i) => (
              <li key={i} aria-current={i + 1 === at ? 'step' : undefined} className={i + 1 > at ? 'later' : ''}>
                <code>{tidy(s.sql)}</code>
              </li>
            ))}
          </ol>
          <p role="status">{describeStop(view.kind, view.blank, at)}</p>
        </div>
        <div className="journey-result">
          <Held title="このコネクションで読み取れる行" label="このコネクションで読み取れる行" held={now?.inner ?? start} />
          <Held title="ここで中断した場合に残る行" label="ここで中断した場合に残る行" held={left} />
          {unexplained(left) && <p className="bad">理由のないキャンセルが残ります。</p>}
        </div>
      </div>
    </section>
  )
}

const cells = (step?: StepResult) => step?.tables[0]?.values ?? []
export function TxLab() {
  const runner = useRunner()
  const [code, edit] = useState<string>(txPresets[0][1])
  const [log, save] = useState<{ sql: string; error?: string }[]>([])
  const [views, show] = useState<StepResult[]>()
  const run = (sql: string[]) =>
    runner.run({ lang: 'SQL', setup: commitSteps.table, steps: [...sql, ...txViews] }, ({ steps = [] }) => {
      save(sql.map((s, i) => ({ sql: s, error: steps[i].error })))
      show(steps.slice(-txViews.length))
    })
  const [names, changes, undo, keptNames, keptChanges] = views ?? []
  // ROLLBACKが成功したときは、まだコミットしていないトランザクションがある。
  const open = !!undo && !undo.error
  const initial = [
    ['1', '伊藤', 'confirmed'],
    ['2', '青木 葵', 'confirmed'],
    ['3', '森', 'confirmed'],
  ]
  const pair = (title: string, reservations: string[][], history: string[][]) => (
    <div className="held">
      <h3>{title}</h3>
      <Rows label={title + '　予約'} columns={['id', 'name', 'status']} rows={reservations} />
      <Rows
        label={title + '　変更履歴'}
        columns={['id', 'reservation_id', 'action', 'reason']}
        rows={history}
        empty="変更履歴はありません"
      />
    </div>
  )
  return (
    <Workshop
      label="SQLを1つずつ実行してコミットとロールバックを試す"
      mode="ブラウザで実行"
      left={
        <>
          <div className="row choices">
            {txPresets.map(([label, sql]) => (
              <button key={label} aria-pressed={code === sql} disabled={runner.busy} onClick={() => edit(sql)}>
                {label}
              </button>
            ))}
          </div>
          <label className="field">
            SQLを編集
            <textarea
              aria-label="トランザクションを試すSQL"
              className="inline-code"
              value={code}
              spellCheck={false}
              maxLength={2500}
              rows={5}
              disabled={runner.busy}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <Execute runner={runner} label="SQLを実行" execute={() => run([...log.map((l) => l.sql), code])} />
          <button
            className="repair-reset"
            disabled={runner.busy || !log.length}
            onClick={() => {
              save([])
              show(undefined)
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
            <h3>実行したSQL</h3>
            <small>{open ? '進行中のトランザクションがあります' : '進行中のトランザクションはありません'}</small>
          </div>
          {log.length ? (
            <ol className="sent-steps">
              {log.map((l, i) => (
                <li key={i} className={l.error ? 'refused' : ''}>
                  <code>{l.sql}</code>
                  {l.error && <small>{l.error}</small>}
                </li>
              ))}
            </ol>
          ) : (
            <p>左のボタンでSQLを選び、「SQLを実行」を押してください。</p>
          )}
          {runner.result?.error && <p className="bad">{runner.result.error}</p>}
          {runner.result?.text && <p>{runner.result.text}</p>}
        </div>
      }
    >
      <div className="held-pair">
        {pair('このコネクションで読み取れる行', views ? cells(names) : initial, cells(changes))}
        {pair('ここでROLLBACKした場合に残る行', views ? cells(keptNames) : initial, cells(keptChanges))}
      </div>
    </Workshop>
  )
}

export function WaysLab() {
  const [way, select] = useState<Way>('outside')
  const record = pickWay(way)
  const kept = record.row === 'cancelled'
  return (
    <section className="surface request-lab ways-lab" aria-label="変更履歴の追加に失敗したときの書き方を変える">
      <div className="draw-options">
        <Choice label="理由が空の変更履歴を追加するときの書き方" options={ways} value={way} onChange={select} />
      </div>
      <div className="journey">
        <div>
          <CodeBlock title="Railsのコード" lang="rb" code={record.code} />
        </div>
        <div className="journey-result" role="status">
          <h3>発行されたSQL</h3>
          <ol className="sent-steps">
            {record.sql.map((sql, i) => (
              <li key={i} className={i === record.sql.length - 1 ? (kept ? 'refused' : 'saved') : ''}>
                <code>{tidy(sql)}</code>
              </li>
            ))}
          </ol>
          <dl className="facts">
            <div>
              <dt>テーブルの status</dt>
              <dd>{record.row}</dd>
            </div>
            <div>
              <dt>Rubyの ticket.status</dt>
              <dd>{record.ruby}</dd>
            </div>
            <div>
              <dt>変更履歴</dt>
              <dd>{record.changes}件</dd>
            </div>
          </dl>
          <p className={kept ? 'bad' : 'good'}>
            {kept ? '理由のないキャンセルがコミットされました。' : '予約の変更もロールバックされました。'}
          </p>
        </div>
      </div>
    </section>
  )
}

export interface ScopeView {
  scope: Scope
  blank: number
}
export function ScopeLab({ view, select }: { view: ScopeView; select: (v: ScopeView) => void }) {
  const record = pickScope(view.scope, view.blank)
  const [again, retry] = useState<ScopeView>()
  const second = again === view && !!record.again
  const { error, sql, called_off, tickets } = second ? record.again! : record.first
  const left = tickets.filter((t) => t.status === 'confirmed').length
  return (
    <section className="surface request-lab" aria-label="イベントの中止処理を途中で失敗させる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <CalendarX2 />
          イベントを中止して3人の予約をキャンセルする
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="トランザクションの範囲"
          options={[
            { value: 'each', label: '1人ずつ' },
            { value: 'whole', label: 'イベントと全員分' },
          ]}
          value={view.scope}
          onChange={(scope) => select({ ...view, scope })}
        />
        <Choice
          label="名前が空の予約"
          options={['なし', '予約番号1', '予約番号2', '予約番号3'].map((label, i) => ({ value: String(i), label }))}
          value={String(view.blank)}
          onChange={(blank) => select({ ...view, blank: Number(blank) })}
        />
      </div>
      <div className="journey">
        <div>
          <h3>{second ? '名前を修正して再実行した結果' : '1回目の結果'}</h3>
          <p>
            イベントは{called_off ? '中止になりました' : '募集中のままです'}。
            {error && `予約番号${tickets.find((t) => t.id === view.blank)!.id}でバリデーションエラーが発生しました。`}
          </p>
          <Rows
            label="中止処理を実行した後の予約"
            columns={['id', 'name', 'status', '変更履歴']}
            rows={tickets.map((t) => [String(t.id), t.name || '（空）', t.status, t.changes + '件'])}
          />
          <p role="status" className={called_off && left ? 'bad' : 'good'}>
            {called_off
              ? left
                ? `中止したイベントに、予約中の人が${left}人残りました。`
                : 'イベントが中止になり、全員の予約もキャンセルされました。'
              : 'イベントも予約も実行前と同じ状態です。'}
          </p>
          {record.again && (
            <button onClick={() => retry(second ? undefined : view)}>
              {second ? '1回目の結果に戻る' : '名前を修正して再実行する'}
            </button>
          )}
        </div>
        <div className="journey-result">
          <h3>発行されたSQL</h3>
          <p className="small">COMMITかROLLBACKで終わる枠が、1つのトランザクションです。</p>
          <ol className="tx-groups">
            {groupSql(sql).map((g, i) => (
              <li key={i} className={g.end === 'COMMIT' ? 'saved' : g.end ? 'refused' : 'plain'}>
                {g.sql.map((s, j) => (
                  <code key={j}>{tidy(s).replace(/'2027-08-01 09:00:00'/, '現在の日時')}</code>
                ))}
                {g.end && <b>{g.end}</b>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

export interface NoticeView {
  timing: Timing
  result: Outcome
}
export function NoticeLab({ view, select }: { view: NoticeView; select: (v: NoticeView) => void }) {
  const { log, status, changes, error } = pickNotice(view.timing, view.result)
  const [at, move] = useStep(view, log.length)
  const { good, text } = describeNotice(view.timing, view.result)
  return (
    <section className="surface request-lab" aria-label="通知メールを送るタイミングを変える">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <BellRing />
          キャンセルをメールで通知する
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="メールを送るタイミング"
          options={[
            { value: 'saving', label: 'UPDATEの直後' },
            { value: 'committed', label: 'COMMITの後' },
          ]}
          value={view.timing}
          onChange={(timing) => select({ ...view, timing })}
        />
        <Choice
          label="処理の結果"
          options={outcomes}
          value={view.result}
          onChange={(result) => select({ ...view, result })}
        />
      </div>
      <div className="journey">
        <div>
          <StepNav at={at} last={log.length} move={move} />
          <ol className="sent-steps">
            {log.map((entry, i) => (
              <li
                key={i}
                aria-current={i + 1 === at ? 'step' : undefined}
                className={i + 1 > at ? 'later' : entry.kind === 'notice' ? 'notice' : ''}
              >
                {entry.kind === 'notice' ? (
                  <span>
                    {entry.sent ? <Mail size={15} /> : <MailX size={15} />}
                    {entry.sent ? '森さんに「キャンセルしました」と送信' : 'メールサーバーに接続できず、例外が発生'}
                  </span>
                ) : (
                  <code>{tidy(entry.sql!)}</code>
                )}
              </li>
            ))}
          </ol>
        </div>
        <div className="journey-result" role="status">
          {at === log.length ? (
            <>
              <h3>処理が終わった後</h3>
              <dl className="facts">
                <div>
                  <dt>予約の status</dt>
                  <dd>{status}</dd>
                </div>
                <div>
                  <dt>変更履歴</dt>
                  <dd>{changes.length}件</dd>
                </div>
                <div>
                  <dt>呼び出し元に伝わった例外</dt>
                  <dd>{error ? 'あり' : 'なし'}</dd>
                </div>
              </dl>
              <p className={good ? 'good' : 'bad'}>{text}</p>
            </>
          ) : (
            <p>「次へ」で最後まで進めると、予約とメールの結果を確認できます。</p>
          )}
        </div>
      </div>
    </section>
  )
}

const people: Record<string, string> = { 3: '3（小林さん）', 9: '9（事務局）' }
export function HistoryLab({ way, select }: { way: Trail; select: (way: Trail) => void }) {
  const { sql, row, versions, kept } = pickTrail(way)
  const web = way === 'screen' || way === 'destroy'
  return (
    <section className="surface request-lab" aria-label="予約の取り消し方と、versions に残る行を比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <History />
          予約番号3の取り消し方を変える
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice label="取り消し方" options={trails} value={way} onChange={select} />
      </div>
      <div className="journey">
        <div>
          <CodeBlock
            title={web ? 'reservations_controller.rb' : 'bin/rails console'}
            lang="rb"
            code={extractRegion(web ? club : clubWays, way)}
          />
          <h3>発行されたSQL</h3>
          <ol className="sent-steps">
            {sql.map((s, i) => (
              <li key={i} className={s.endsWith('versions') ? 'saved' : ''}>
                <code>{s}</code>
              </li>
            ))}
          </ol>
        </div>
        <div className="journey-result" role="status">
          <div className="held">
            <h3>versions の行</h3>
            <Rows
              label="versions の行"
              columns={['event', 'whodunnit', 'object の status']}
              rows={versions.map((v) => [
                v.event,
                v.whodunnit ? (people[v.whodunnit] ?? v.whodunnit) : 'NULL',
                v.object?.status ?? 'NULL',
              ])}
            />
          </div>
          <div className="held">
            <h3>予約の行</h3>
            {row ? (
              <dl className="facts">
                <div>
                  <dt>status</dt>
                  <dd>{row.status}</dd>
                </div>
                <div>
                  <dt>updated_at</dt>
                  <dd>{row.touched ? '取り消した日時' : '申し込んだ日時のまま'}</dd>
                </div>
              </dl>
            ) : (
              <p>予約番号3の行はありません。</p>
            )}
          </div>
          <p className={kept ? 'good' : 'bad'}>{trails.find((t) => t.value === way)!.result}</p>
        </div>
      </div>
    </section>
  )
}
