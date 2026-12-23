import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronRight, Play, RotateCcw, type LucideIcon } from 'lucide-react'
import { StepNav, useStep } from './Steps'

/** 本文のボタンから上の実習の条件を変え、実習の先頭へ移る。 */
export function usePanel() {
  const panel = useRef<HTMLDivElement>(null)
  const show = (label: string, action?: () => void) => (
    <button
      onClick={() => {
        action?.()
        panel.current?.focus({ preventScroll: true })
        panel.current?.scrollIntoView({ block: 'start' })
      }}
    >
      {label}
      <ChevronRight size={16} />
    </button>
  )
  return { panel, show }
}

export type Badge = '実行記録' | 'シミュレーション' | 'ブラウザで実行' | '架空の事例'

/** 実習の枠。上に条件、下に結果のまとめを置く。 */
export function Lab({
  title,
  icon: Icon,
  badge,
  options,
  result,
  tone,
  children,
}: {
  title: string
  icon: LucideIcon
  badge: Badge
  options?: ReactNode
  /** 今の条件で何が起きたか。省くと欄を出さない。空文字なら高さだけ残す。 */
  result?: ReactNode
  tone?: 'good' | 'bad'
  children: ReactNode
}) {
  return (
    <section className="surface request-lab" aria-label={title}>
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Icon />
          {title}
        </h2>
        <span className="badge">{badge}</span>
      </div>
      {options && <div className="draw-options">{options}</div>}
      <div className="race-body">
        {children}
        {result !== undefined && (
          <div role="status" className="race-result">
            <p className={tone}>{result}</p>
          </div>
        )}
      </div>
    </section>
  )
}

export interface Beat {
  /** 何番目の列に置くか。0から数える。 */
  lane: number
  text: ReactNode
  /** SQL、コマンド、HTTPの1行など、等幅で出す内容 */
  code?: string
  state?: 'done' | 'waiting' | 'refused' | 'quiet'
}

/** 登場するサーバーや処理を列に分け、起きた順に上から並べる。 */
export function Lanes({ names, beats, at, start }: { names: string[]; beats: Beat[]; at: number; start: ReactNode }) {
  const grid = { gridTemplateColumns: `repeat(${names.length}, minmax(0, 1fr))` }
  return (
    <>
      <div className="race-names" style={grid} aria-hidden>
        {names.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
      {at === 0 && <p>{start}</p>}
      <ol className="race-steps" style={grid}>
        {beats.slice(0, at).map((b, i) => (
          <li
            key={i}
            style={{ gridRow: i + 1, gridColumn: b.lane + 1 }}
            className={`lane-${b.lane % 4} ${b.state ?? 'done'}`}
            aria-current={i + 1 === at ? 'step' : undefined}
          >
            <span className="lane-name">{names[b.lane]}　</span>
            {b.code && <code>{b.code}</code>}
            <small>{b.text}</small>
          </li>
        ))}
      </ol>
    </>
  )
}

/** 条件ごとの処理を1ステップずつ進める。条件を変えると、最後まで進めた状態になる。 */
export function Journey({
  id,
  names,
  beats,
  start,
  children,
}: {
  /** 条件を表す値。変わると最後のステップに移る。 */
  id: string
  names: string[]
  beats: Beat[]
  start: ReactNode
  /** 今のステップまでの結果を、図の下に表示する。 */
  children?: (at: number, end: boolean) => ReactNode
}) {
  const [at, move] = useStep(id, beats.length)
  return (
    <>
      <StepNav at={at} last={beats.length} move={move} />
      <Lanes names={names} beats={beats} at={at} start={start} />
      {children?.(at, at === beats.length)}
    </>
  )
}

export interface Command {
  cmd: string
  output: string
  /** 出力のどこを読むか */
  note: string
}

/** 用意したコマンドだけを受け付けるターミナル。例を順に実行するか、自分で入力して試す。 */
export function Console({
  prompt,
  commands,
  label = '仮想ターミナル',
}: {
  prompt: string
  commands: Command[]
  label?: string
}) {
  const [log, setLog] = useState<{ cmd: string; output: string }[]>([])
  const [text, setText] = useState('')
  const [note, setNote] = useState('「例を実行」を押すか、コマンドを入力してください。')
  const screen = useRef<HTMLDivElement>(null)
  const id = useId()
  const done = new Set(log.map((l) => l.cmd))
  const example = commands.find((c) => !done.has(c.cmd))
  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight
  }, [log])
  function run(input: string) {
    const cmd = input.trim().replace(/\s+/g, ' ')
    if (!cmd) return
    const found = commands.find((c) => c.cmd.replace(/\s+/g, ' ') === cmd)
    setLog([
      ...log,
      { cmd: found?.cmd ?? cmd, output: found?.output ?? 'この実習では用意していないコマンドです。' },
    ])
    setNote(found?.note ?? '下の一覧にあるコマンドを試してください。')
    setText('')
  }
  return (
    <div className="replay-console">
      <div className="screen" ref={screen} tabIndex={0} role="log" aria-label={label}>
        {log.map((l, i) => (
          <div key={i}>
            <b>{prompt}</b> {l.cmd}
            {l.output && <pre>{l.output}</pre>}
          </div>
        ))}
        {!log.length && <span>{prompt}</span>}
      </div>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          run(text)
        }}
      >
        <label htmlFor={id}>コマンド</label>
        <input
          id={id}
          value={text}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          onChange={(e) => setText(e.target.value)}
        />
        <button>入力を実行</button>
      </form>
      <p role="status">{note}</p>
      <div className="row">
        <button className="primary" disabled={!example} onClick={() => example && run(example.cmd)}>
          <Play size={15} />
          例を実行
        </button>
        <button
          disabled={!log.length}
          onClick={() => {
            setLog([])
            setNote('「例を実行」を押すか、コマンドを入力してください。')
          }}
        >
          <RotateCcw size={14} />
          画面を消す
        </button>
      </div>
      <details>
        <summary>使えるコマンド</summary>
        <ul>
          {commands.map((c) => (
            <li key={c.cmd}>
              <button onClick={() => run(c.cmd)}>
                <code>{c.cmd}</code>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

export interface BarRow {
  label: string
  parts: { name: string; value: number; tone?: 0 | 1 | 2 | 3 | 4 }[]
  note?: string
}
/** 同じ尺度で長さを比べる横棒。値は文字でも出す。 */
export function Bars({
  label,
  rows,
  unit,
  max = Math.max(1, ...rows.map((r) => r.parts.reduce((n, p) => n + p.value, 0))),
}: {
  label: string
  rows: BarRow[]
  unit: string
  max?: number
}) {
  const names = [...new Map(rows.flatMap((r) => r.parts.map((p) => [p.name, p.tone ?? 0] as const))).entries()]
  return (
    <figure className="bars" aria-label={label}>
      <figcaption>
        {label}
        {names.length > 1 && (
          <span>
            {names.map(([name, tone]) => (
              <small key={name}>
                <i className={'tone-' + tone} />
                {name}
              </small>
            ))}
          </span>
        )}
      </figcaption>
      {rows.map((r) => {
        const total = r.parts.reduce((n, p) => n + p.value, 0)
        return (
          <div key={r.label} className="bars-row">
            <span>{r.label}</span>
            <div className="bars-track" aria-hidden>
              {r.parts.filter((p) => p.value > 0).map((p) => (
                <i key={p.name} className={'tone-' + (p.tone ?? 0)} style={{ width: (100 * p.value) / max + '%' }} />
              ))}
            </div>
            <span>
              {r.parts.length > 1 && '合計 '}
              {total.toLocaleString('ja-JP')}
              {unit}
              {r.parts.length > 1 && (
                <small className="visually-hidden">
                  内訳　{r.parts.map((p) => `${p.name} ${p.value}${unit}`).join('、')}
                </small>
              )}
            </span>
            {r.note && <small>{r.note}</small>}
          </div>
        )
      })}
    </figure>
  )
}
