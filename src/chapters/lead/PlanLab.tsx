import { CalendarRange, ChartColumn, ClipboardList, MessagesSquare } from 'lucide-react'
import { Lab } from '../../components/Lab'
import { Check, Choice, Range } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import { addDays, dateName } from '../../labs/lead/calendar'
import {
  compareProposals,
  events,
  finishDates,
  judgeDate,
  judgeRange,
  letterFor,
  percent,
  planRelease,
  progress,
  questions,
  replan,
  taskNames,
  trials,
  usualDays,
  type Action,
  type Days,
  type EventId,
  type First,
  type Measure,
  type Plan,
  type Question,
  type Scope,
  type Spike,
} from '../../labs/lead/plan'
import { MailView } from '../notices/parts'
import { Schedule } from './parts'

export function RequestLab({ asked, select }: { asked: readonly Question[]; select: (asked: Question[]) => void }) {
  const got = compareProposals(asked)
  return (
    <Lab
      title="主催者に聞いて、案を比べる"
      icon={MessagesSquare}
      badge="架空の事例"
      options={questions.map((q) => (
        <Check
          key={q.id}
          label={q.text}
          checked={asked.includes(q.id)}
          onChange={(v) => select(questions.map((x) => x.id).filter((id) => (id === q.id ? v : asked.includes(id))))}
        />
      ))}
      result={got.result}
    >
      <Rows
        label="主催者の答え"
        columns={['聞いたこと', '主催者の答え']}
        rows={questions.filter((q) => asked.includes(q.id)).map((q) => [q.text, q.answer])}
        empty="まだ何も聞いていません"
      />
      <table className="verdicts sessions" aria-label="案ごとの結果">
        <thead>
          <tr>
            <th>案</th>
            <th>開発</th>
            {questions.map((q) => (
              <th key={q.id}>{q.column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r) => (
            <tr key={r.name} className={r.fit ? undefined : 'dropped'}>
              <td>{r.name}</td>
              <td>{r.build ? '必要' : 'なし'}</td>
              {questions.map((q) => {
                const [text, fit] = r.cells[q.id]
                return asked.includes(q.id) ? (
                  <td key={q.id} className={fit ? 'kept' : 'lost'}>
                    {text}
                  </td>
                ) : (
                  <td key={q.id}>未確認</td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Lab>
  )
}

const spikes: { value: Spike; label: string }[] = [
  { value: 'none', label: '試作しない' },
  { value: 'mail', label: '案内メール' },
  { value: 'offer', label: '席の案内' },
]
const range = ([short, , long]: Days) => (short === long ? `${short}日` : `${short}〜${long}日`)

export function EstimateLab({ spike, select }: { spike: Spike; select: (spike: Spike) => void }) {
  const got = finishDates(spike)
  const top = Math.max(...got.bars.map((b) => b.share))
  return (
    <Lab
      title="見積もりの幅から、終わる日を計算する"
      icon={ChartColumn}
      badge="シミュレーション"
      options={<Choice label="先に1日で試作する作業" options={spikes} value={spike} onChange={select} />}
      result={got.result}
    >
      <figure className="finishes" aria-label="自動の案内を公開できる日の分布">
        <figcaption>
          自動の案内を公開できる日の分布
          <span>
            <small>
              <i className="tone-1" />
              期限の8月16日まで
            </small>
            <small>
              <i className="tone-4" />
              期限の後
            </small>
          </span>
        </figcaption>
        <ol>
          {got.bars.map((b) => (
            <li key={b.date}>
              <b>{b.share < 0.005 ? '' : Math.round(b.share * 100) + '%'}</b>
              <i className={b.late ? 'tone-4' : 'tone-1'} style={{ height: `${(100 * b.share) / top}px` }} />
              <span>
                {Number(b.date.slice(5, 7))}/{Number(b.date.slice(8))}
              </span>
            </li>
          ))}
        </ol>
      </figure>
      <table className="verdicts estimates" aria-label="作業ごとの見積もり">
        <thead>
          <tr>
            {['作業', '担当', '先に終える作業', '短い', 'ふつう', '長い'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {got.rows.map((t) => (
            <tr key={t.id} className={t.changed ? 'chosen' : undefined}>
              <td>{taskNames[t.id]}</td>
              <td>{t.who}</td>
              <td>{t.needs.map((id) => taskNames[id]).join('、') || 'なし'}</td>
              {t.days.map((d, i) => (
                <td key={i}>{d}日</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lab-note">日数は仮の値です。3つの値の範囲で日数を変えながら、{trials.toLocaleString('ja-JP')}回計算しました。土曜日、日曜日、祝日は数えません。</p>
    </Lab>
  )
}

/** 確率を横棒で比べる。値は結果の文と同じ表記にする。 */
const Shares = ({ label, rows }: { label: string; rows: { name: string; share: number; tone: number }[] }) => (
  <figure className="bars" aria-label={label}>
    <figcaption>{label}</figcaption>
    {rows.map((r) => (
      <div key={r.name} className="bars-row">
        <span>{r.name}</span>
        <div className="bars-track" aria-hidden>
          <i className={'tone-' + r.tone} style={{ width: 100 * r.share + '%' }} />
        </div>
        <span>{percent(r.share)}</span>
      </div>
    ))}
  </figure>
)

const eventOptions = (Object.keys(events) as EventId[]).map((value) => ({ value, label: `${dateName(events[value].date)} ${events[value].name}` }))
const scopes: { value: Scope; label: string }[] = [
  { value: 'list', label: '登録フォームと一覧' },
  { value: 'auto', label: '自動の案内' },
  { value: 'switch', label: '自動の案内。遅れたら一覧に切り替える' },
]
const firsts: { value: First; label: string }[] = [
  { value: 'form', label: '登録フォーム' },
  { value: 'offer', label: '席の案内' },
]
const tones = { 担当A: 0, 担当B: 1, 加わった担当者: 3 } as const

export function PlanLab({ plan, select }: { plan: Plan; select: (view: Partial<Plan>) => void }) {
  const { event, scope, first, extra, before } = plan
  const got = planRelease(plan)
  const { deadline, reason } = events[event]
  const share = { auto: '自動の案内を公開', list: '登録フォームと一覧を公開', late: scope === 'switch' ? 'どちらも間に合わない' : '間に合わない' }
  const kinds = ({ list: ['list', 'late'], auto: ['auto', 'late'], switch: ['auto', 'list', 'late'] } as const)[scope]
  const judge = judgeDate(event, before)
  return (
    <Lab
      title="開催日に合わせて、順番と範囲を決める"
      icon={CalendarRange}
      badge="シミュレーション"
      options={
        <>
          <Choice label="開催日" options={eventOptions} value={event} onChange={(v) => select({ event: v, before: Math.min(before, judgeRange(v)) })} />
          <Choice label="作る範囲" options={scopes} value={scope} onChange={(v) => select({ scope: v })} />
          {scope === 'switch' && (
            <Range
              label="切り替えを判断する日"
              min={0}
              max={judgeRange(event) - 1}
              value={judgeRange(event) - before}
              onChange={(v) => select({ before: judgeRange(event) - v })}
              format={(v) => dateName(judgeDate(event, judgeRange(event) - v))}
            />
          )}
          {scope !== 'list' && (
            <>
              <Choice label="担当Aが最初に作るもの" options={firsts} value={first} onChange={(v) => select({ first: v })} />
              <Check label="アップグレードの担当者を1人加え、承諾の画面を任せる" checked={extra} onChange={(v) => select({ extra: v })} />
            </>
          )}
        </>
      }
      tone={got.fit ? 'good' : 'bad'}
      result={got.result}
    >
      <Shares
        label={`${dateName(deadline)}の時点で公開できるもの`}
        rows={kinds.map((k) => ({ name: share[k], share: got.shares[k], tone: { auto: 1, list: 2, late: 4 }[k] }))}
      />
      <Schedule
        label="作業の見込みの日程"
        from="2027-07-26"
        to={event === 'moon' ? '2027-09-27' : '2027-08-30'}
        mark={{ date: addDays(deadline, 1), name: `公開の期限（${dateName(deadline)}の終わり）` }}
        rows={[
          ...got.rows.map((t) => ({
            name: t.name,
            periods: [{ name: t.who, from: t.from, to: t.to, tone: tones[t.who] }],
            note: `${range(t.days)}。${t.needs.length ? t.needs.map((id) => taskNames[id]).join('、') + 'の後' : '最初に始める'}`,
          })),
          ...(scope === 'switch'
            ? [{ name: '切り替えの判断', periods: [{ name: dateName(judge), from: judge, to: addDays(judge, 1), tone: 4 as const }], note: '席の案内が終わっていなければ、一覧に切り替える' }]
            : []),
        ]}
      />
      <p className="lab-note">
        公開の期限は、{reason}です。帯は、{trials.toLocaleString('ja-JP')}回の計算で真ん中になった開始日と終了日を表します。
      </p>
    </Lab>
  )
}

const measures: { value: Measure; label: string }[] = [
  { value: 'feeling', label: '「8割終わった」という報告' },
  { value: 'record', label: '終わった作業の実績' },
]
const actions: { value: Action; label: string }[] = [
  { value: 'keep', label: '今の計画のまま続ける' },
  { value: 'extra', label: '担当者を1人増やす' },
  { value: 'split', label: '期限切れの処理を後に回す' },
  { value: 'list', label: '登録フォームと一覧だけにする' },
]

export function ProgressLab({ measure, action, select }: { measure: Measure; action: Action; select: (measure: Measure, action: Action) => void }) {
  const got = replan(measure, action)
  return (
    <Lab
      title="8月4日の進み具合から、計画を見直す"
      icon={ClipboardList}
      badge="シミュレーション"
      options={
        <>
          <Choice label="残りの日数の計算に使うもの" options={measures} value={measure} onChange={(v) => select(v, action)} />
          <Choice label="この後の進め方" options={actions} value={action} onChange={(v) => select(measure, v)} />
        </>
      }
      tone={got.share >= 0.8 ? 'good' : 'bad'}
      result={got.result}
    >
      <Rows
        label="8月4日の進み具合"
        columns={['作業', '見積もり', '実績', '状態']}
        rows={progress.map((p) => [
          taskNames[p.id],
          `${usualDays(p.id)}日`,
          p.spent ? `${p.spent}日` : '',
          p.id === 'offer' && measure === 'feeling' ? '「8割終わりました」' : p.state,
        ])}
      />
      <MailView letter={letterFor(measure, action)} />
    </Lab>
  )
}
