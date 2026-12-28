import { CalendarCheck, DatabaseBackup, GitCompare, History, Server } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  capacities,
  changes,
  goalResult,
  groupRows,
  hourOf,
  losses,
  minutes,
  pauseRange,
  reopen,
  replicate,
  rpos,
  rtos,
  serverRows,
  stopResult,
  stopRows,
  stops,
  wayResult,
  ways,
  wayTexts,
  type Capacity,
  type Change,
  type Limit,
  type Loss,
  type Stop,
  type Way,
} from '../../labs/incident/restore'

export interface GoalView {
  loss: Loss
  rpo: Limit
  rto: Limit
}
export function GoalLab({ view, select }: { view: GoalView; select: (v: GoalView) => void }) {
  const { ok, rows, text } = goalResult(view.loss, view.rpo, view.rto)
  return (
    <Lab
      title="データを戻す3つの方法を目標と比べる"
      icon={History}
      badge="シミュレーション"
      options={
        <>
          <Choice label="起きたこと" options={losses} value={view.loss} onChange={(loss) => select({ ...view, loss })} />
          <Choice label="RPO" options={rpos} value={view.rpo} onChange={(rpo) => select({ ...view, rpo })} />
          <Choice label="RTO" options={rtos} value={view.rto} onChange={(rto) => select({ ...view, rto })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="方法ごとの結果" columns={['方法', '失われる変更', '復旧の作業時間', '目標']} rows={rows} />
      <p className="assumption">
        仮定　復元先の準備{minutes.prepare}分、ダンプの読み込み{minutes.load}分、バイナリログの適用{minutes.apply}分、レプリカへの切り替え
        {minutes.change}分。ダンプは毎日午前3時に作り、バイナリログは{minutes.ship}分ごとに別の場所へ保存します。
      </p>
    </Lab>
  )
}

export function ReplicaLab({ change, select }: { change: Change; select: (v: Change) => void }) {
  return (
    <Lab
      title="db01とdb02に書き込まれる内容を調べる"
      icon={Server}
      badge="実行記録"
      options={<Choice label="操作" options={changes} value={change} onChange={select} />}
    >
      <Journey id={change} names={['アプリや担当者', 'db01', 'db02']} beats={replicate(change)} start="「次へ」を押すと、最初の操作から順に表示します。">
        {(_, end) => end && <Rows label="最後のデータベースの内容" columns={['サーバー', '流星群の観測会の予約']} rows={serverRows(change)} />}
      </Journey>
    </Lab>
  )
}

export function StopLab({ stop, select }: { stop: Stop; select: (v: Stop) => void }) {
  const { ok, text } = stopResult(stop)
  return (
    <Lab
      title="restore01にバイナリログを適用する"
      icon={DatabaseBackup}
      badge="実行記録"
      options={<Choice label="適用する範囲" options={stops} value={stop} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="db01のバイナリログ" columns={['位置', '変更の内容', 'restore01']} rows={stopRows(stop)} />
    </Lab>
  )
}

export function WayLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const { ok, text } = wayResult(way)
  return (
    <Lab
      title="予約の戻し方を比べる"
      icon={GitCompare}
      badge="実行記録"
      options={<Choice label="戻し方" options={ways} value={way} onChange={select} />}
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <p className="assumption">{wayTexts[way]}</p>
      <div className="sorted-out">
        <Rows
          label="予約の種類ごとの結果"
          columns={['予約の種類', 'restore01', '本番', 'キャンセルの履歴', '件数', '結果']}
          rows={groupRows(way)}
        />
      </div>
    </Lab>
  )
}

export interface ReopenView {
  at: number
  capacity: Capacity
}
export function ReopenLab({ view, select }: { view: ReopenView; select: (v: ReopenView) => void }) {
  const { ok, bars, text } = reopen(view.at, view.capacity)
  return (
    <Lab
      title="受付を止めた時刻と定員を変える"
      icon={CalendarCheck}
      badge="シミュレーション"
      options={
        <>
          <Range
            label="受付を止めた時刻"
            min={pauseRange[0]}
            max={pauseRange[1]}
            value={view.at}
            onChange={(at) => select({ ...view, at })}
            format={hourOf}
          />
          <Choice label="定員" options={capacities} value={view.capacity} onChange={(capacity) => select({ ...view, capacity })} />
        </>
      }
      tone={ok ? 'good' : 'bad'}
      result={text}
    >
      <Bars label="流星群の観測会の予約と定員" rows={bars} unit="人" max={600} />
      <p className="assumption">仮定　受付を止めるまでは、14時20分から28分までと同じ割合で新しい予約が入り、定員の300人に達すると止まります。</p>
    </Lab>
  )
}
