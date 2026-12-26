import { useState, type ReactNode } from 'react'
import { FlaskConical, FileClock, Play, Square } from 'lucide-react'
import type { useRunner } from '../labs/useRunner'

export function Decision({
  label,
  options,
  hint,
}: {
  label: string
  options: ReadonlyArray<readonly [answer: string, feedback: string]>
  hint: string
}) {
  const [choice, answer] = useState<number>()
  return (
    <div className="decision decision-card">
      <p>{hint}</p>
      <div role="group" aria-label={label}>
        {options.map(([text], i) => (
          <button key={text} aria-pressed={choice === i} onClick={() => answer(i)}>
            {text}
          </button>
        ))}
      </div>
      <p role="status">{choice !== undefined && options[choice][1]}</p>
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
