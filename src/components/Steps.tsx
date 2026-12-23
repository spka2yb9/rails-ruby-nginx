import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import type { Moment } from '../labs/timeline'

/** 条件を変えるたびに、最後の手順まで進めた状態から始める。 */
export function useStep(key: unknown, last: number) {
  const [held, hold] = useState<{ key: unknown; at: number }>()
  return [held?.key === key ? held!.at : last, (at: number) => hold({ key, at })] as const
}

export function StepNav({ at, last, move }: { at: number; last: number; move: (to: number) => void }) {
  return (
    <div className="journey-nav">
      <button onClick={() => move(0)} disabled={at === 0}>
        <RotateCcw size={14} />
        最初から
      </button>
      <button aria-label="1つ前へ" disabled={at === 0} onClick={() => move(at - 1)}>
        <ChevronLeft size={16} />
      </button>
      <button className="primary" disabled={at === last} onClick={() => move(at + 1)}>
        次へ
        <ChevronRight size={16} />
      </button>
      <button disabled={at === last} onClick={() => move(last)}>
        最後まで
      </button>
    </div>
  )
}

/** 2つのコネクションで発行したSQLを、左右に分けて実行順に示す。 */
export function DuoSteps({
  names,
  moments,
  at,
  start,
  describe,
}: {
  names: readonly [string, string]
  moments: Moment[]
  at: number
  start: ReactNode
  describe: (moment: Moment, index: number) => string
}) {
  return (
    <>
      <div className="race-names" aria-hidden>
        <span>A　{names[0]}</span>
        <span>B　{names[1]}</span>
      </div>
      {at === 0 && <p>{start}</p>}
      <ol className="race-steps">
        {moments.slice(0, at).map((m, i) => (
          <li key={i} style={{ gridRow: i + 1 }} className={`${m.who === 'B' ? 'second' : ''} ${m.state}`}>
            <code>{m.sql}</code>
            <small>
              {m.who + '　'}
              {describe(m, i)}
            </small>
          </li>
        ))}
      </ol>
    </>
  )
}
