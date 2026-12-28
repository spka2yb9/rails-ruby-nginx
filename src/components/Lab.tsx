import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, ChevronRight, ChevronUp, Play, RotateCcw, type LucideIcon } from 'lucide-react'
import { breakable } from './breakable'
import { StepNav, useStep } from './Steps'

/** 本文の横に実習を並べる幅。course.css の「横に並べる」と同じ値にする。 */
export const beside = () => window.matchMedia('(min-width: 1900px)').matches
const topOf = (el: Element) => el.getBoundingClientRect().top
/** 本文が見え始める高さ。固定した実習があれば、その下。 */
export const readingEdge = () =>
  (document.querySelector('.dock.pinned') ?? document.querySelector('.top'))!.getBoundingClientRect().bottom

/** 変わった部分が枠の外にあれば、枠の中だけをスクロールして見せる。入りきらなければ、変わった所の先頭を上に置く。 */
function showChange(frame: Element, records: MutationRecord[]) {
  const boxes = records
    // 強調が消えただけの要素は、変わった所に数えない。
    .filter((r) => r.type !== 'attributes' || (r.target as Element).getAttribute(r.attributeName!))
    .flatMap((r) => (r.type === 'childList' ? [...r.addedNodes] : [r.target]))
    .map((node) => (node instanceof Element ? node : node.parentElement))
    .filter((el) => el?.isConnected && !el.closest('.panel-head, .draw-options'))
    .map((el) => el!.getBoundingClientRect())
    .filter((box) => box.height)
  if (!boxes.length) return
  const { top, bottom } = frame.getBoundingClientRect()
  // 上端に残る操作と列の名前、下端に残る実行ボタンの分を空ける。
  const head = frame.querySelector('.journey-nav') ? 88 : 12
  const foot = frame.querySelector('.rb-run, .experiment .run-action') ? 64 : 12
  const hidden = Math.max(...boxes.map((box) => box.bottom)) + foot - Math.min(bottom, innerHeight)
  frame.scrollBy(0, Math.min(Math.max(hidden, 0), Math.min(...boxes.map((box) => box.top)) - top - head))
}

interface PanelHandle {
  reveal: (from: Element, action?: () => void) => void
}

/** 本文のボタンから実習の条件を変える。読んでいる場所を保ったまま、実習を画面の上に固定する。 */
export function usePanel() {
  const panel = useRef<PanelHandle>(null)
  const show = (label: string, action?: () => void) => (
    <button onClick={(e) => panel.current?.reveal(e.currentTarget, action)}>
      {label}
      <ChevronRight size={16} />
    </button>
  )
  return { panel, show }
}

/** 実習を置く枠。shared は、章のどの節でも同じ実習を使うときに付ける。 */
export function Panel({
  ref,
  shared = false,
  children,
}: {
  ref?: Ref<PanelHandle>
  shared?: boolean
  children: ReactNode
}) {
  const dock = useRef<HTMLDivElement>(null)
  const hash = typeof window === 'undefined' ? '' : window.location.hash
  // 固定したときのURL。別の節へ移ると、固定を解除する。
  const [held, hold] = useState<string>()
  const pinned = held !== undefined && (shared || held === hash)
  const [away, setAway] = useState(false)
  useImperativeHandle(ref, () => ({
    reveal(from, action) {
      const frame = dock.current!.firstElementChild!
      const watch = new MutationObserver(() => {})
      watch.observe(frame, {
        subtree: true,
        childList: true,
        characterData: true,
        attributeFilter: ['class', 'style', 'aria-current'],
      })
      flushSync(() => {
        action?.()
        if (!beside()) hold(hash)
      })
      if (beside())
        dock.current!.animate([{ outline: '3px solid #91aaff' }, { outline: '3px solid transparent' }], 900)
      else window.scrollBy(0, topOf(from) - readingEdge() - 16)
      showChange(frame, watch.takeRecords())
      watch.disconnect()
    },
  }))
  /** 読んでいる段落の位置を保って、固定と解除を切り替える。 */
  function toggle() {
    const edge = readingEdge()
    const blocks = document.querySelectorAll('.articles > article:not([hidden]) > *')
    const here = [...blocks].find((el) => el.getBoundingClientRect().bottom > edge) ?? dock.current!
    const before = topOf(here)
    flushSync(() => hold(pinned ? undefined : hash))
    window.scrollBy(0, topOf(here) - before + (pinned ? 0 : edge - readingEdge()))
  }
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setAway(!e.isIntersecting && e.boundingClientRect.top < 0), {
      rootMargin: '-90px 0px 0px',
    })
    watch.observe(dock.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!pinned) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) toggle()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  })
  return (
    <>
      <div className={pinned ? 'dock pinned' : 'dock'} data-shared={shared || undefined} ref={dock}>
        <div className="server-panel">{children}</div>
      </div>
      {(pinned || away) && (
        <button className="dock-handle" aria-expanded={pinned} onClick={toggle}>
          {pinned ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {pinned ? '実習を閉じる' : '実習を表示'}
          {pinned && <kbd>Esc</kbd>}
        </button>
      )}
    </>
  )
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
        <span className={'badge' + (badge === '実行記録' ? ' record' : badge === 'ブラウザで実行' ? ' actual' : '')}>{badge}</span>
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
            {b.code && <code>{breakable(b.code)}</code>}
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
  noun = 'コマンド',
}: {
  prompt: string
  commands: Command[]
  label?: string
  /** 入力するものの呼び名 */
  noun?: string
}) {
  const start = `「例を実行」を押すか、${noun}を入力してください。`
  const [log, setLog] = useState<{ cmd: string; output: string }[]>([])
  const [text, setText] = useState('')
  const [note, setNote] = useState(start)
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
      { cmd: found?.cmd ?? cmd, output: found?.output ?? `この実習では用意していない${noun}です。` },
    ])
    setNote(found?.note ?? `下の一覧にある${noun}を試してください。`)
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
        <label htmlFor={id}>{noun}</label>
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
            setNote(start)
          }}
        >
          <RotateCcw size={14} />
          画面を消す
        </button>
      </div>
      <details>
        <summary>使える{noun}</summary>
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
                  内訳　{r.parts.map((p) => `${p.name} ${p.value.toLocaleString('ja-JP')}${unit}`).join('、')}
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
