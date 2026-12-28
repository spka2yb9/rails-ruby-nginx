import { Fragment, useState, type ReactNode } from 'react'
import { CircleCheck, CircleX, FlaskConical, FileClock, Play, Square } from 'lucide-react'
import type { useRunner } from '../labs/useRunner'

/**
 * 選択肢を選ぶ問い。right は、問いの状況に合う案なら true にする。選ぶと、正解かどうかと理由を表示する。
 * 状況しだいでどれも選べる問いは、すべて true にして、何で決めるかを depends に書く。
 */
export function Decision({
  label,
  options,
  hint,
  depends,
}: {
  label: string
  options: ReadonlyArray<readonly [answer: string, feedback: string, right: boolean]>
  hint: string
  depends?: string
}) {
  const [choice, answer] = useState<number>()
  // 選んだ案の後に、選ばなかった正解の理由も続けて見せる。
  const shown = choice === undefined ? [] : [choice, ...options.flatMap(([, , right], i) => (right && i !== choice ? [i] : []))]
  return (
    <div className="decision decision-card">
      <p>{hint}</p>
      <div role="group" aria-label={label}>
        {options.map(([text, , right], i) => {
          const verdict = choice === undefined || depends ? undefined : right ? 'right' : i === choice ? 'wrong' : undefined
          return (
            <button key={text} aria-pressed={choice === i} data-verdict={verdict} onClick={() => answer(i)}>
              {verdict === 'right' && <CircleCheck size={18} />}
              {verdict === 'wrong' && <CircleX size={18} />}
              {text}
            </button>
          )
        })}
      </div>
      <div role="status">
        {choice !== undefined && depends && (
          <>
            <b>正解は1つに決まりません。どちらも選べます</b>
            <p>{depends}</p>
          </>
        )}
        {shown.map((i) => {
          const [text, feedback, right] = options[i]
          return (
            <Fragment key={i}>
              {depends ? (
                <b>「{text}」を選ぶ場合</b>
              ) : (
                <b data-verdict={right ? 'right' : 'wrong'}>
                  {right ? <CircleCheck size={18} /> : <CircleX size={18} />}
                  {i === choice ? (right ? '正解' : '不正解') : options[choice!][2] ? `「${text}」も正解` : `正解は「${text}」`}
                </b>
              )}
              <p>{feedback}</p>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

export function Workshop({
  label,
  record = false,
  mode,
  left,
  right,
  children,
}: {
  label: string
  record?: boolean
  mode?: string
  left: ReactNode
  right: ReactNode
  children?: ReactNode
}) {
  const Icon = record ? FileClock : FlaskConical
  return (
    <section className="surface workshop" aria-label={label}>
      <div className="bar panel-head">
        <h2 className="panel-title">
          <Icon />
          {label}
        </h2>
        <span className={'badge ' + (record ? 'record' : mode ? 'actual' : '')}>
          {mode ?? (record ? '実行記録' : 'シミュレーション')}
        </span>
      </div>
      <div className="experiment">
        <div>{left}</div>
        <div>{right}</div>
      </div>
      {children}
    </section>
  )
}

export function Execute({
  runner,
  label,
  execute,
}: {
  runner: ReturnType<typeof useRunner>
  label: string
  execute: () => void
}) {
  return (
    <div className="run-action">
      {runner.busy ? (
        <button onClick={() => runner.finish({ text: '実行を停止しました。' })}>
          <Square size={15} />
          停止
        </button>
      ) : (
        <button className="primary" onClick={execute}>
          <Play size={15} />
          {label}
        </button>
      )}
      <span aria-live="polite">{runner.busy ? '実行中…' : runner.result?.version}</span>
    </div>
  )
}

export function Rows({
  label,
  columns,
  rows,
  empty = 'まだ行はありません',
}: {
  label: string
  columns: string[]
  rows: ReactNode[][]
  empty?: string
}) {
  return (
    <div className="scroll">
      <table aria-label={label}>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td className="empty" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
