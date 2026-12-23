import { ArrowRightLeft, CalendarCheck, MailWarning, ServerCog, TicketCheck } from 'lucide-react'
import { Journey, Lab } from '../../components/Lab'
import { Check, Choice, Range } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  CLOSE,
  atHours,
  measure,
  overlapLanes,
  overlapStarts,
  playSeat,
  recover,
  rollOut,
  runOverlap,
  span,
  timeName,
  versionNames,
  type Days,
  type Order,
  type Overlap,
  type RowLock,
  type Rule,
  type Scene,
  type Version,
} from '../../labs/lead/waitlist'
import { MailView, Trail } from '../notices/parts'
import { Spans, Verdicts } from '../waiting/parts'

const rules: { value: Rule; label: string }[] = [
  { value: 'merged', label: '定員に達している' },
  { value: 'until_moved', label: '期限切れの案内も数えて、定員に達している' },
  { value: 'waiting', label: '定員に達しているか、待っている人がいる' },
]
const scenes: { value: Scene; label: string }[] = [
  { value: 'expired', label: '案内した青木さんから返事がない' },
  { value: 'held', label: '仮予約した人が支払わない' },
  { value: 'alone', label: '青木さんの次に待っている人がいない' },
]
export function SeatLab({ rule, scene, select }: { rule: Rule; scene: Scene; select: (rule: Rule, scene: Scene) => void }) {
  const got = playSeat(rule, scene)
  return (
    <Lab
      title="空いた席が次の人に移るまで"
      icon={TicketCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="新しい申し込みを受け付けない条件" options={rules} value={rule} onChange={(v) => select(v, scene)} />
          <Choice label="席が空く理由と、待っている人" options={scenes} value={scene} onChange={(v) => select(rule, v)} />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <Trail label="1つの席が移った順番" stops={got.stops} />
      <Rows label="操作と結果" columns={['日時', '操作', '操作する前の、募集ページの残席数', '結果']} rows={got.rows} />
    </Lab>
  )
}

const overlaps: { value: Overlap; label: string }[] = [
  { value: 'next', label: '承諾と、次の人への案内' },
  { value: 'booking', label: '承諾と、別の人の申し込み' },
  { value: 'cancels', label: '2人のキャンセル' },
]
const locks: { value: RowLock; label: string }[] = [
  { value: 'none', label: 'ロックしない' },
  { value: 'entry', label: '待っている人の行' },
  { value: 'event', label: 'イベントの行' },
]
export function OverlapLab({ overlap, lock, select }: { overlap: Overlap; lock: RowLock; select: (overlap: Overlap, lock: RowLock) => void }) {
  const got = runOverlap(overlap, lock)
  return (
    <Lab
      title="2つの操作を同時に実行する"
      icon={ArrowRightLeft}
      badge="実行記録"
      options={
        <>
          <Choice label="同時に実行する操作" options={overlaps} value={overlap} onChange={(v) => select(v, lock)} />
          <Choice label="最初にロックする行" options={locks} value={lock} onChange={(v) => select(overlap, v)} />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <p className="lab-note">SQLの日時はUTCです。日本時間は9時間後なので、09:00:01 は18時0分1秒を表します。</p>
      <Journey id={overlap + lock} names={overlapLanes[overlap]} beats={got.beats} start={`${overlapStarts[overlap]}2つの操作は、まだ始まっていません。`}>
        {(_, end) => end && <Rows label="2つの操作が終わった後の席" columns={['定員', '確定した予約', '案内中の人', '席の合計']} rows={got.rows} />}
      </Journey>
    </Lab>
  )
}

const versions = (Object.keys(versionNames) as Version[]).map((value) => ({ value, label: versionNames[value] }))
export function RolloutLab({
  enabled,
  web,
  job,
  select,
}: {
  enabled: boolean
  web: Version
  job: Version
  select: (enabled: boolean, web: Version, job: Version) => void
}) {
  const got = rollOut(enabled, web, job)
  return (
    <Lab
      title="サーバーごとのバージョンを変えて動かす"
      icon={ServerCog}
      badge="実行記録"
      options={
        <>
          <Choice label="app03 のバージョン" options={versions} value={web} onChange={(v) => select(enabled, v, job)} />
          <Choice label="job01 のバージョン" options={versions} value={job} onChange={(v) => select(enabled, web, v)} />
          <Check label="夜の天体観測会のキャンセル待ちを有効にする" checked={enabled} onChange={(v) => select(v, web, job)} />
        </>
      }
      tone={got.good ? 'good' : 'bad'}
      result={got.result}
    >
      <p className="lab-note">app01 と app02 は新しいバージョンに更新済みです。イベントの定員は1人で、伊藤さんが予約しています。</p>
      <Verdicts label="8月16日の操作と結果" columns={['時刻とサーバー', '操作', '結果']} rows={got.rows} />
    </Lab>
  )
}

const orders: { value: Order; label: string }[] = [
  { value: 'keep', label: '変えない' },
  { value: 'before', label: '延ばしてから送信する' },
  { value: 'after', label: '送信してから延ばす' },
]
export function RecoveryLab({ sentAt, order, select }: { sentAt: number; order: Order; select: (sentAt: number, order: Order) => void }) {
  const got = recover(sentAt, order)
  return (
    <Lab
      title="案内メールを送信し直す"
      icon={MailWarning}
      badge="シミュレーション"
      options={
        <>
          <Range label="送信し直す時刻" min={15} max={47} value={sentAt} onChange={(v) => select(v, order)} format={(v) => timeName(atHours(v))} />
          <Choice label="青木さんの返事の期限" options={orders} value={order} onChange={(v) => select(sentAt, v)} />
        </>
      }
      tone={got.good ? undefined : 'bad'}
      result={got.result}
    >
      <Spans
        label="8月16日18時から、締め切りの8月20日18時まで"
        unit="時間"
        end={CLOSE}
        brief
        rows={[
          {
            name: '青木さん',
            spans: [
              { name: 'メールが届いていない', from: 0, to: sentAt, tone: 4 },
              { name: '返事ができる', from: sentAt, to: sentAt + got.aoki, tone: 1 },
            ],
          },
          { name: '森さん', spans: got.mori ? [{ name: '返事ができる', from: got.next, to: got.next + got.mori, tone: 1 }] : [] },
        ]}
      />
      <p className="spans-key">
        <i className="tone-4" />
        メールが届いていない
        <i className="tone-1" />
        返事ができる
      </p>
      <Rows
        label="2人が返事できる時間"
        columns={['待っている人', '返事ができる時間', '返事の期限']}
        rows={[
          ['青木さん', span(got.aoki), `メールには${timeName(got.written)}、データベースには${timeName(got.saved)}`],
          ['森さん（青木さんから返事がない場合）', ...(got.mori ? [span(got.mori), timeName(atHours(CLOSE))] : ['案内できない', 'なし'])],
        ]}
      />
      <MailView letter={got.letter} />
    </Lab>
  )
}

const days = [
  { value: '2', label: '2日' },
  { value: '1', label: '1日' },
] as const
const ways = [
  { value: 'button', label: '受付担当がボタンを押す' },
  { value: 'auto', label: '自動で案内する' },
] as const
export function EffectLab({ limit, auto, select }: { limit: Days; auto: boolean; select: (limit: Days, auto: boolean) => void }) {
  const got = measure(limit, auto)
  return (
    <Lab
      title="空いた席ごとに、案内と予約を並べる"
      icon={CalendarCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="返事の期限" options={days} value={limit === 1 ? '1' : '2'} onChange={(v) => select(Number(v) as Days, auto)} />
          <Choice label="期限が過ぎた席の案内" options={ways} value={auto ? 'auto' : 'button'} onChange={(v) => select(limit, v === 'auto')} />
        </>
      }
      result={got.result}
    >
      <Spans label="8月16日18時から、締め切りの8月20日18時まで" unit="時間" end={CLOSE} brief rows={got.seats.map(({ name, spans }) => ({ name, spans }))} />
      <p className="spans-key">
        <i className="tone-2" />
        返事を待っている
        <i className="tone-4" />
        誰にも案内していない
        <i className="tone-1" />
        予約が確定した
      </p>
      <Rows label="案内の履歴" columns={['席', '案内した人', '案内した日時', '結果']} rows={got.rows} />
    </Lab>
  )
}
