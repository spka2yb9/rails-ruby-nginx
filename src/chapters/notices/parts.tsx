import { breakable } from '../../components/breakable'
import type { Letter } from '../../labs/notices/mail'

/** メールソフトで開いたときの表示。 */
export function MailView({ letter, source }: { letter: Letter; source?: string }) {
  return (
    <div className="mail-view">
      <dl>
        <dt>差出人</dt>
        <dd>{letter.from}</dd>
        <dt>宛先</dt>
        <dd>{letter.to.join('、')}</dd>
        <dt>件名</dt>
        <dd>{letter.subject}</dd>
      </dl>
      {source ? (
        <pre tabIndex={0}>{source}</pre>
      ) : letter.html ? (
        <div className="mail-html" dangerouslySetInnerHTML={{ __html: letter.html }} />
      ) : (
        <p className="mail-text">{letter.body}</p>
      )}
    </div>
  )
}

export interface TrailStop {
  name: string
  /** 省くと「まだ調べていない」と出す */
  lines?: string[]
  tone?: 'good' | 'bad' | 'wait'
}
/** 処理の順番に、各段階の記録を左から並べる。 */
export function Trail({ stops, label }: { stops: TrailStop[]; label: string }) {
  return (
    <ol className="trail" aria-label={label} style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
      {stops.map((s) => (
        <li key={s.name} className={s.lines ? s.tone : 'unseen'}>
          <b>{s.name}</b>
          {s.lines ? s.lines.map((l, i) => <span key={i}>{l.includes('::') ? breakable(l) : l}</span>) : <span>まだ調べていない</span>}
        </li>
      ))}
    </ol>
  )
}
