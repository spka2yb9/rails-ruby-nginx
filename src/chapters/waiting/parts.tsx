import type { ReactNode } from 'react'

/** 第11部の実習で共通に使う、ログの表示。on の行だけを濃く表示する。 */
export function Logs({ name, lines }: { name: string; lines: { text: string; on: boolean }[] }) {
  return (
    <div className="log-block">
      <h3>
        {name}
        <small>{lines.filter((l) => l.on).length}行</small>
      </h3>
      <ol>
        {!lines.length && <li>該当する行はありません</li>}
        {lines.map((l, i) => (
          <li key={i} className={l.on ? 'on' : undefined}>
            <code>{l.text}</code>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** 期待どおりの行とそうでない行を、色で分ける表 */
export function Verdicts({
  label,
  columns,
  rows,
}: {
  label: string
  columns: string[]
  rows: { cells: ReactNode[]; fit: boolean }[]
}) {
  // fit の行で緑にする列。3列以上の表の「結果」の列で、なければ3列の表の最後の列。
  const outcome = columns.findLastIndex((c) => c.endsWith('結果'))
  const mark = columns.length < 3 ? -1 : outcome < 0 && columns.length === 3 ? 2 : outcome
  return (
    <table className="verdicts" aria-label={label}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, n) => (
          <tr key={n} className={r.fit ? 'fit' : 'unfit'}>
            {r.cells.map((c, i) => (
              <td key={i} className={i === mark ? 'mark' : undefined}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export interface Span {
  name: string
  from: number
  to: number
  tone: 0 | 1 | 2 | 3 | 4 | 5
}
export interface SpanRow {
  name: string
  spans: Span[]
  /** 帯がない行に表示する文 */
  empty?: string
}
/** 始まりと終わりの時刻を、同じ目盛りの帯で表示する。値は文字でも表示する。brief なら帯だけを表示する。 */
export function Spans({
  label,
  rows,
  unit = 'ミリ秒',
  end,
  brief,
  now,
}: {
  label: string
  rows: SpanRow[]
  unit?: string
  end: number
  brief?: boolean
  /** この時刻に縦の線を引く */
  now?: number
}) {
  const at = (v: number) => (100 * v) / end + '%'
  return (
    <figure className="spans" aria-label={label}>
      <figcaption>
        {label}
        <small>
          0〜{end.toLocaleString('ja-JP')}
          {unit}
        </small>
      </figcaption>
      {rows.map((r) => (
        <div key={r.name} className="spans-row">
          <span>{r.name}</span>
          <div className="spans-track" aria-hidden>
            {r.spans.map((s, i) => (
              <i
                key={i}
                className={'tone-' + s.tone}
                style={{ left: at(s.from), width: `max(3px, ${at(s.to - s.from)})` }}
              />
            ))}
            {now !== undefined && <b style={{ left: `min(${at(now)}, 100% - 2px)` }} />}
          </div>
          <small className={brief ? 'visually-hidden' : undefined}>
            {r.spans.map((s, i) => (
              <span key={i}>
                <i className={'tone-' + s.tone} />
                {s.name}　{s.from.toLocaleString('ja-JP')}〜{s.to.toLocaleString('ja-JP')}
              </span>
            ))}
            {!r.spans.length && r.empty}
          </small>
        </div>
      ))}
    </figure>
  )
}
