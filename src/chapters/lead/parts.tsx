import { addDays, daysTo } from '../../labs/lead/calendar'

/** コードを1行ずつ並べ、行ごとに状態を付ける。 */
export function CodeLines({ label, lines }: { label: string; lines: { text: string; state?: 'on' | 'missed' }[] }) {
  return (
    <>
      <p className="lab-note">{label}</p>
      <pre className="dark code-lines" aria-label={label} tabIndex={0}>
        <code>
          {lines.map((l, i) => (
            <span key={i} className={l.state}>
              {l.text || ' '}
            </span>
          ))}
        </code>
      </pre>
    </>
  )
}

/** 発行されたSQLを順番に並べる。mark に一致する行は色を付ける。 */
export function SqlList({ sql, empty, mark }: { sql: string[]; empty?: string; mark?: RegExp }) {
  if (!sql.length) return empty ? <p className="lab-note">{empty}</p> : null
  return (
    <ol className="sql-list" aria-label="発行されたSQL">
      {sql.map((s, i) => (
        <li key={i} className={mark?.test(s) ? 'on' : undefined}>
          <code>{s}</code>
        </li>
      ))}
    </ol>
  )
}

/** レビューや相談のやり取りを、発言した人の名前を付けて並べる。 */
export function Thread({ label, posts }: { label: string; posts: { who: string; text: string }[] }) {
  return (
    <ol className="thread" aria-label={label}>
      {posts.map((p, i) => (
        <li key={i}>
          <b>{p.who}</b>
          <p>{p.text}</p>
        </li>
      ))}
    </ol>
  )
}

export interface Period {
  name: string
  from: string
  to: string
  tone: 0 | 1 | 2 | 3 | 4
}
/** 期間を、同じ日付の目盛りの帯で表示する。日付は文字でも表示する。 */
export function Schedule({
  label,
  from,
  to,
  rows,
  mark,
}: {
  label: string
  from: string
  to: string
  rows: { name: string; periods: Period[]; note: string }[]
  /** この日に縦の線を引く */
  mark?: { date: string; name: string }
}) {
  const all = daysTo(from, to)
  const at = (date: string) => Math.min(100, Math.max(0, (100 * daysTo(from, date)) / all))
  // 目盛りの間隔。2週間までは1日、150日までは1週間、それより長ければ1か月。
  const step = all < 15 ? 1 : all < 150 ? 7 : 0
  const ticks: string[] = []
  for (let d = 0; d < all; d++) {
    const date = addDays(from, d)
    if (step ? d % step === 0 : date.endsWith('-01')) ticks.push(date)
  }
  return (
    <figure className="spans schedule" aria-label={label}>
      <figcaption>
        {label}
        {mark && (
          <small>
            <b />
            {mark.name}
          </small>
        )}
      </figcaption>
      <div className="spans-row schedule-scale" aria-hidden>
        <span />
        <div>
          {ticks.map((t) => (
            <i key={t} style={{ left: at(t) + '%' }}>
              {step ? `${Number(t.slice(5, 7))}/${Number(t.slice(8))}` : Number(t.slice(5, 7)) + '月'}
            </i>
          ))}
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.name} className="spans-row">
          <span>{r.name}</span>
          <div className="spans-track" aria-hidden>
            {r.periods.map((p) => (
              <i key={p.name} className={'tone-' + p.tone} style={{ left: at(p.from) + '%', width: `max(3px, ${at(p.to) - at(p.from)}%)` }} />
            ))}
            {mark && <b style={{ left: at(mark.date) + '%' }} />}
          </div>
          <small>
            {r.periods.map((p) => (
              <span key={p.name}>
                <i className={'tone-' + p.tone} />
                {p.name}
              </span>
            ))}
            {r.note}
          </small>
        </div>
      ))}
    </figure>
  )
}
