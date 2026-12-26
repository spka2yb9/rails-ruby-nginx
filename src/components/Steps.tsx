import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react'
import type { Moment } from '../labs/timeline'
import { breakable } from './breakable'

/** 条件を変えるたびに、最後の手順まで進めた状態から始める。 */
export function useStep(key: unknown, last: number) {
  const [held, hold] = useState<{ key: unknown; at: number }>()
  return [held?.key === key ? held!.at : last, (at: number) => hold({ key, at })] as const
}

export function StepNav({ at, last, move }: { at: number; last: number; move: (to: number) => void }) {
  const nav = useRef<HTMLDivElement>(null)
  /** 進めたステップが枠や画面の外にあれば、見える所までスクロールする。最後まで進めたら、図の下の結果も見せる。 */
  function go(to: number) {
    flushSync(() => move(to))
    if (to === last) nav.current!.parentElement!.lastElementChild!.scrollIntoView({ block: 'nearest' })
    nav.current!.closest('section')?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className="journey-nav" ref={nav}>
      <button onClick={() => go(0)} disabled={at === 0}>
        <RotateCcw size={14} />
        最初から
      </button>
      <button aria-label="1つ前へ" disabled={at === 0} onClick={() => go(at - 1)}>
        <ChevronLeft size={16} />
      </button>
      <button className="primary" disabled={at === last} onClick={() => go(at + 1)}>
        次へ
        <ChevronRight size={16} />
      </button>
      <button disabled={at === last} onClick={() => go(last)}>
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
          <li
            key={i}
            style={{ gridRow: i + 1 }}
            className={`${m.who === 'B' ? 'second' : ''} ${m.state}`}
            aria-current={i + 1 === at ? 'step' : undefined}
          >
            <code>{breakable(m.sql)}</code>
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
