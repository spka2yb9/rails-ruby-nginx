import { Megaphone, MessagesSquare, ServerCog, Users, UsersRound } from 'lucide-react'
import { Check, Choice, Range } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  actions,
  claims,
  counted,
  crowd,
  doubts,
  hourOf,
  items,
  judge,
  lastMinute,
  measure,
  noticeResult,
  outcome,
  plans,
  postTimes,
  received,
  schedule,
  serve,
  signNames,
  startAt,
  stateNames,
  timeAfter,
  times,
  troubles,
  ways,
  type Action,
  type Claim,
  type Item,
  type Plan,
  type PostTime,
  type Time,
  type Trouble,
  type Way,
} from '../../labs/incident/response'
import { clock } from '../../labs/incident/timeline'

export interface FactView {
  time: Time
  claim: Claim
}
export function FactLab({ view, select }: { view: FactView; select: (v: FactView) => void }) {
  const { signs, state, text } = judge(view.claim, view.time)
  return (
    <Lab
      title="届いた記録と発言を照合する"
      icon={MessagesSquare}
      badge="架空の事例"
      options={
        <>
          <Choice label="調べる発言" options={claims} value={view.claim} onChange={(claim) => select({ ...view, claim })} />
          <Choice label="時刻" options={times} value={view.time} onChange={(time) => select({ ...view, time })} />
        </>
      }
      tone={state === 'unknown' ? undefined : 'good'}
      result={`${stateNames[state]}　${text}`}
    >
      <ol className="clues" aria-label="届いた記録">
        {received(view.time).map((m) => (
          <li key={m.key} className={signs[m.key]}>
            <time>{m.known}</time>
            <b>{m.who}</b>
            <p>
              {m.known !== m.at && `${clock(m.at)}の記録　`}
              {m.text}
              {m.code && <code>{m.code}</code>}
            </p>
            <span>{signs[m.key] && signNames[signs[m.key]]}</span>
          </li>
        ))}
      </ol>
    </Lab>
  )
}

export interface ImpactView {
  way: Way
  minutes: number
}
export function ImpactLab({ view, select }: { view: ImpactView; select: (v: ImpactView) => void }) {
  const { value, text } = measure(view.way, view.minutes)
  const unit = view.way === 'errors' ? '件' : '人'
  const name = ways.find((w) => w.value === view.way)!.label
  return (
    <Lab
      title="影響を4通りの方法で数える"
      icon={UsersRound}
      badge="シミュレーション"
      options={
        <>
          <Choice label="数えるもの" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Range
            label="時刻"
            min={1}
            max={lastMinute}
            value={view.minutes}
            onChange={(minutes) => select({ ...view, minutes })}
            format={(n) => clock(timeAfter(n))}
          />
        </>
      }
      result={text}
    >
      <p className="assumption">
        1マスは予約1件です。{clock(timeAfter(view.minutes))}の時点で、{name}は
        <strong>
          {value}
          {unit}
        </strong>
        です。濃い色のマスを数えています。薄い色は、500を受け取ったけれど数えていない人です。
        {view.way === 'errors' && 'マスの数字は、その人が500を受け取った回数です。'}
      </p>
      <div className="crowd" role="img" aria-label={`300件の予約のうち、${name}が${value}${unit}`}>
        {crowd(view.minutes).map((s) => (
          <i key={s.id} className={counted[view.way](s) ? 'on' : s.errors ? 'hit' : ''}>
            {view.way === 'errors' && s.errors ? s.errors : ''}
          </i>
        ))}
      </div>
    </Lab>
  )
}

export function TeamLab({ plan, select }: { plan: Plan; select: (v: Plan) => void }) {
  const { crew, removed, posted } = schedule(plan)
  const end = Math.max(...crew.flatMap((p) => p.shifts.map((s) => s.to)))
  return (
    <Lab
      title="分担を変えて、12時12分から対応する"
      icon={Users}
      badge="シミュレーション"
      options={<Choice label="分担" options={plans} value={plan} onChange={select} />}
      tone={plan === 'trio' ? 'good' : 'bad'}
      result={`app02を外し終えるのは${clock(hourOf(removed))}、お知らせの掲載は${clock(hourOf(posted))}です。`}
    >
      <p className="assumption">
        「いつ直りますか」という質問が12時14分から2分おきに4回届き、説明に2分ずつかかると仮定します。
      </p>
      <div
        className="shifts"
        style={{
          gridTemplateColumns: `48px repeat(${crew.length}, minmax(0, 1fr))`,
          gridTemplateRows: `auto repeat(${end - startAt}, 18px)`,
        }}
      >
        {crew.map((p, i) => (
          <b key={p.name} style={{ gridColumn: i + 2, gridRow: 1 }}>
            {p.name}
          </b>
        ))}
        {Array.from({ length: Math.ceil((end - startAt) / 4) }, (_, i) => (
          <time key={i} style={{ gridColumn: 1, gridRow: i * 4 + 2 }}>
            {hourOf(startAt + i * 4)}
          </time>
        ))}
        {crew.map((p, i) =>
          p.shifts.map((s) => (
            <span
              key={`${i}-${s.from}`}
              className={s.key}
              style={{ gridColumn: i + 2, gridRow: `${s.from - startAt + 2} / ${s.to - startAt + 2}` }}
            >
              <span className="visually-hidden">{hourOf(s.from)}　</span>
              {s.label}
            </span>
          )),
        )}
      </div>
    </Lab>
  )
}

export interface ActionView {
  trouble: Trouble
  action: Action
}
export function ActionLab({ view, select }: { view: ActionView; select: (v: ActionView) => void }) {
  const { ok, text, rows } = outcome(view.trouble, view.action)
  return (
    <Lab
      title="最初に行う操作を選ぶ"
      icon={ServerCog}
      badge="シミュレーション"
      options={
        <>
          <Choice label="起きていること" options={troubles} value={view.trouble} onChange={(trouble) => select({ ...view, trouble })} />
          <Choice label="行う操作" options={actions} value={view.action} onChange={(action) => select({ ...view, action })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <ol className="fleet" aria-label="3台のサーバー">
        {serve(view.trouble, view.action).map((s) => (
          <li key={s.name} className={s.pool ? '' : 'out'}>
            <b>{s.name}</b>
            <span>{s.pool ? '転送先に入っている' : '転送先から外した'}</span>
            <div>
              {s.pool ? (
                <>
                  <span className={s.post === false ? 'bad' : ''}>
                    申し込み　{s.post === null ? '停止中' : s.post ? '成功' : '失敗'}
                  </span>
                  <span className={s.page ? '' : 'bad'}>完了画面　{s.page ? '表示' : '500'}</span>
                </>
              ) : (
                <span className="none">リクエストは届かない</span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <Rows label="操作の後の影響" columns={['操作の後', '対象']} rows={rows} />
    </Lab>
  )
}

export interface NoticeView {
  time: PostTime
  keys: readonly Item[]
}
export function NoticeLab({ view, select }: { view: NoticeView; select: (v: NoticeView) => void }) {
  const { ok, text } = noticeResult(view.time, view.keys)
  return (
    <Lab
      title="予約サイトに載せるお知らせを作る"
      icon={Megaphone}
      badge="架空の事例"
      options={
        <>
          <Choice label="掲載する時刻" options={postTimes} value={view.time} onChange={(time) => select({ ...view, time })} />
          <div className="letter-parts" role="group" aria-label="書く内容">
            {items.map((p) => (
              <Check
                key={p.key}
                label={p.label}
                checked={view.keys.includes(p.key)}
                onChange={(on) => select({ ...view, keys: on ? [...view.keys, p.key] : view.keys.filter((k) => k !== p.key) })}
              />
            ))}
          </div>
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <div className="notice-pair">
        <div className="letter" role="group" aria-label="お知らせ">
          <h3>予約完了画面のエラーについて</h3>
          <p className="small">7月10日 {clock(view.time)}</p>
          {items
            .filter((p) => view.keys.includes(p.key))
            .map((p) => (
              <p key={p.key} className={p.key === 'cause' ? 'blank' : undefined}>
                {p.text[view.time]}
              </p>
            ))}
          {!view.keys.length && <p className="blank">（まだ何も書かれていません）</p>}
        </div>
        <Rows
          label="お知らせを読んだ後に残る疑問"
          columns={['読む人', '読んだ後に残る疑問']}
          rows={doubts(view.time, view.keys).map((d) => [d.who, d.left.join('、') || 'なし'])}
        />
      </div>
    </Lab>
  )
}
