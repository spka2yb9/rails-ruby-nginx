import { CalendarClock, CalendarRange, ListOrdered, MessagesSquare, RefreshCw } from 'lucide-react'
import { Bars, Lab } from '../../components/Lab'
import { Check, Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  explain,
  lawRest,
  pace,
  plan,
  prepare,
  rank,
  remaining,
  revise,
  usual,
  winterRoom,
  type Ahead,
  type Candidate,
  type Cut,
  type Dates,
  type Force,
  type Order,
  type Place,
  type Promised,
  type Skipped,
} from '../../labs/team/roadmap'
import { Schedule, Thread } from '../lead/parts'
import './team.css'

const choices = <T extends string>(names: Record<T, string>) => (Object.keys(names) as T[]).map((value) => ({ value, label: names[value] }))

function Candidates({ label, list, from }: { label: string; list: Candidate[]; from: number }) {
  return (
    <div className="scroll found">
      <table aria-label={label}>
        <thead>
          <tr>
            {['順位', '候補', '種類', '届いた回数', '困っている人', '1か月遅らせると', '作業量', '期限'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((c, i) => (
            <tr key={c.name} className={c.due && 'hit'}>
              <td>{from + i}位</td>
              <td>{c.name}</td>
              <td>{c.kind}</td>
              <td>{c.asked}回</td>
              <td>{c.people}人</td>
              <td>{typeof c.lost === 'string' ? c.lost : c.lost ? `${c.lost}時間を失う` : '失う時間はない'}</td>
              <td>{c.range ?? c.days}人日</td>
              <td>{c.due ?? 'なし'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const orders: Record<Order, string> = { asked: '届いた回数', people: '困っている人の数', lost: '1人日で減らせる時間', due: '期限と法律を先にする' }
export function RankLab({ order, select }: { order: Order; select: (order: Order) => void }) {
  const got = rank(order)
  return (
    <Lab
      title="23件の候補を並べ替える"
      icon={ListOrdered}
      badge="架空の事例"
      options={<Choice label="並べる順番" options={choices(orders)} value={order} onChange={select} />}
      tone={got.places.length ? 'bad' : 'good'}
      result={got.result}
    >
      <Candidates label="上位8件" list={got.top} from={1} />
      <details>
        <summary>9位から23位までを見る</summary>
        <Candidates label="9位から23位" list={got.rest} from={9} />
      </details>
      <p className="lab-note">色の付いた行は、期限や法律に関係する作業です。作業量に幅がある候補は、真ん中の値で計算しています。</p>
    </Lab>
  )
}

const amounts: Record<Promised, string> = { '180': '180人日', '240': '240人日', '300': '300人日' }
const cuts: Record<Cut, string> = { none: '入らない', usual: `毎月${usual}人日`, heavy: '11月と2月だけ31人日' }
const places: Record<Place, string> = { first: '最初', last: '最後' }
export function PlanLab({ amount, cut, place, select }: { amount: Promised; cut: Cut; place: Place; select: (a: Promised, c: Cut, p: Place) => void }) {
  const got = plan(amount, cut, place)
  return (
    <Lab
      title="約束する量と割り込みから、終わる月を計算する"
      icon={CalendarRange}
      badge="シミュレーション"
      options={
        <>
          <Choice label="約束する量" options={choices(amounts)} value={amount} onChange={(v) => select(v, cut, place)} />
          <Choice label="割り込み" options={choices(cuts)} value={cut} onChange={(v) => select(amount, v, place)} />
          <Choice label="期限と法律に関係する作業" options={choices(places)} value={place} onChange={(v) => select(amount, cut, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      <Bars label="10月から3月までの300人日" rows={got.bars} unit="人日" max={300} />
      <div className="month-plan">
        <Rows label="作業が終わる月" columns={['月', '割り込み', '終わる作業']} rows={got.rows} />
      </div>
      <p className="lab-note">作業を1件ずつ順番に終わらせる計算です。1か月に使える時間は50人日で、割り込みの分だけ減ります。</p>
    </Lab>
  )
}

const aheads: Record<Ahead, string> = { none: '入れない', design: '調べて設計するまで', all: 'すべて' }
const forces: Record<Force, string> = { '2028-04-01': '2028年4月1日', '2028-07-01': '2028年7月1日' }
export function PrepareLab({ ahead, force, select }: { ahead: Ahead; force: Force; select: (ahead: Ahead, force: Force) => void }) {
  const got = prepare(ahead, force)
  return (
    <Lab
      title="日付が決まっていない仕事を、3月までにどこまで進めるか"
      icon={CalendarClock}
      badge="シミュレーション"
      options={
        <>
          <Choice label="3月までに入れる作業" options={choices(aheads)} value={ahead} onChange={(v) => select(v, force)} />
          <Choice label="施行日を仮に置く" options={choices(forces)} value={force} onChange={(v) => select(ahead, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      <Schedule label="法改正の準備" from="2027-10-01" to="2028-09-01" rows={got.rows} mark={{ date: force, name: `仮に置いた施行日（${forces[force]}）` }} />
      <p className="lab-note">{got.note}施行日は決まっていません。2つの日付は、計画を比べるために仮に置いたものです。</p>
    </Lab>
  )
}

const dateStyles: Record<Dates, string> = { all: 'すべての機能に終わる日を書く', terms: '3つの時期に分ける' }
const skips: Record<Skipped, string> = { hide: '書かない', say: '理由と次に考える日を書く' }
export function ExplainLab({ dates, skipped, select }: { dates: Dates; skipped: Skipped; select: (dates: Dates, skipped: Skipped) => void }) {
  const got = explain(dates, skipped)
  return (
    <Lab
      title="説明の資料と、その後に届いた連絡"
      icon={MessagesSquare}
      badge="架空の事例"
      options={
        <>
          <Choice label="予定の書き方" options={choices(dateStyles)} value={dates} onChange={(v) => select(v, skipped)} />
          <Choice label="作らないもの" options={choices(skips)} value={skipped} onChange={(v) => select(dates, v)} />
        </>
      }
      tone={got.tone}
      result={got.result}
    >
      <div className="ask-pair">
        <div className="adr" role="group" aria-label="説明の資料">
          <h3>10月から3月までの開発計画（9月10日）</h3>
          <p>目的　主催者が、イベントの準備と当日の受付に使う時間を減らす</p>
          <h4>予定</h4>
          <ul>
            {got.plan.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {got.skip && (
            <>
              <h4>今回は作らないもの</h4>
              <ul>
                <li>{got.skip}</li>
              </ul>
            </>
          )}
        </div>
        <Thread label="その後に届いた連絡" posts={got.posts} />
      </div>
    </Lab>
  )
}

export function ReviseLab({ moved, select }: { moved: string[]; select: (moved: string[]) => void }) {
  const got = revise(moved)
  return (
    <Lab
      title="4月以降に移す作業を選ぶ"
      icon={RefreshCw}
      badge="シミュレーション"
      options={
        <div className="move-list" role="group" aria-label="4月以降に移す作業">
          {remaining.map((r) => (
            <Check
              key={r.name}
              label={`${r.name}（残り${r.days}人日）`}
              checked={moved.includes(r.name)}
              onChange={(on) => select(on ? [...moved, r.name] : moved.filter((n) => n !== r.name))}
            />
          ))}
        </div>
      }
      tone={got.tone}
      result={got.result}
    >
      <Bars
        label="1月から3月まで"
        rows={[
          { label: '使える時間', parts: [{ name: '人日', value: winterRoom, tone: 0 }] },
          { label: '残した作業', parts: [{ name: '人日', value: got.days, tone: got.tone === 'bad' ? 2 : 1 }] },
        ]}
        unit="人日"
        max={102}
      />
      <Rows
        label="4月以降に移した作業"
        columns={['移した作業', '作業量', '1か月に失う時間', '伝える相手', 'それまでの方法']}
        rows={got.rows}
        empty="まだ1件も移していません"
      />
      <p className="lab-note">使える時間は、1か月に{pace}人日の割り込みが1月からも続くとして計算しています。法改正の準備の残り{lawRest}人日は、先に引きました。</p>
    </Lab>
  )
}
