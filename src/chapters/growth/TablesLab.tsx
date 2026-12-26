import { Copy, Database, KeyRound, Split, Trash2 } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  average,
  databases,
  describeKey,
  describePurge,
  describeReplica,
  describeShard,
  describeSwap,
  fileBars,
  keyBars,
  keyColumns,
  keyData,
  keyKinds,
  man,
  purgeBars,
  purgeSql,
  purgeWays,
  readings,
  replicaBeats,
  replicaStates,
  shardCode,
  shardRows,
  shardTasks,
  swapData,
  swapEnd,
  swapSteps,
  swapWays,
  type KeyKind,
  type PurgeWay,
  type Reading,
  type ReplicaState,
  type ShardTask,
  type SwapWay,
} from '../../labs/growth/tables'
import { num } from '../../labs/growth/words'
import transfer from '../../../examples/shards/transfer.rb?raw'
import '../models/models.css'
import './words.css'
import './tables.css'

export function KeysLab({ kind, select }: { kind: KeyKind; select: (v: KeyKind) => void }) {
  const [text, tone] = describeKey(kind)
  const used = keyData.fill[kind]
  return (
    <Lab
      title="主キーを変えて同じ予約を保存する"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="主キー" options={keyKinds} value={kind} onChange={select} />}
      tone={tone}
      result={text}
    >
      <p className="word-query">
        <code>{keyColumns[kind]}</code>
      </p>
      <div className="sql-rows">
        <figure className="page-fill">
          <figcaption>
            最初の{num(keyData.small)}件が入ったページ
            <small>
              {used.length}ページ、平均{average(kind)}%を使用
            </small>
          </figcaption>
          <div role="img" aria-label={`${used.length}ページの使用率。平均は${average(kind)}%`}>
            {used.map((percent, i) => (
              <i key={i}>
                <b style={{ height: percent + '%' }} />
              </i>
            ))}
          </div>
        </figure>
        <Bars label={`${man(keyData.total)}件のテーブルの大きさ`} unit="MB" rows={keyBars()} />
      </div>
    </Lab>
  )
}

export interface ReplicaView {
  way: Reading
  state: ReplicaState
}
export function ReplicaLab({ view, select }: { view: ReplicaView; select: (v: ReplicaView) => void }) {
  const { way, state } = view
  const [text, tone] = describeReplica(way, state)
  return (
    <Lab
      title="申し込んだ直後に読み取るDB"
      icon={Database}
      badge="実行記録"
      options={
        <>
          <Choice label="GETの接続先" options={readings} value={way} onChange={(next) => select({ ...view, way: next })} />
          <Choice label="レプリカの状態" options={replicaStates} value={state} onChange={(next) => select({ ...view, state: next })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <Journey
        id={way + state}
        names={databases}
        beats={replicaBeats(way, state)}
        start="伊藤さんが夜の天体観測会に申し込む前です。2つのDBには同じデータがあります。"
      />
    </Lab>
  )
}

export function PurgeLab({ way, select }: { way: PurgeWay; select: (v: PurgeWay) => void }) {
  const [text, tone] = describePurge(way)
  return (
    <Lab
      title="古い半年分の記録を削除する"
      icon={Trash2}
      badge="実行記録"
      options={<Choice label="削除の方法" options={purgeWays} value={way} onChange={select} />}
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        <CodeBlock title="実行したSQL" lang="sql" code={purgeSql(way)} />
        <div className="stacked">
          <Bars label="30万行の削除にかかった時間" unit="ミリ秒" rows={purgeBars()} />
          <Bars label="削除した後のファイルの大きさ（削除する前を100%）" unit="%" max={100} rows={fileBars()} />
        </div>
      </div>
    </Lab>
  )
}

/** 申し込み1件を1本の線で表す。左端が始まり、右端が終わり。 */
function Bookings({ way }: { way: SwapWay }) {
  const { from, to, bookings } = swapData[way]
  const [W, H] = [560, 250]
  const x = (ms: number) => 8 + ((W - 16) * ms) / swapEnd
  const y = (i: number) => 24 + ((H - 50) * i) / Math.max(1, bookings.length - 1)
  return (
    <figure className="trend bookings">
      <figcaption>
        申し込みにかかった時間
        <span>
          <small>
            <i className="tone-0" />
            申し込み
          </small>
          <small>
            <i className="shade" />
            変更中
          </small>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`申し込み${bookings.length}件の開始と終了。${describeSwap(way)[0]}`}>
        <rect x={x(from)} width={x(to) - x(from)} y={14} height={H - 34} />
        {bookings.map(([start, end], i) => (
          <line key={i} className={end - start >= 1000 ? 'slow' : undefined} x1={x(start)} x2={Math.max(x(end), x(start) + 3)} y1={y(i)} y2={y(i)} />
        ))}
        {Array.from({ length: Math.floor(swapEnd / 2000) + 1 }, (_, i) => i * 2).map((s) => (
          <text key={s} x={x(s * 1000)} y={H - 4} textAnchor={s ? 'middle' : 'start'}>
            {s}秒
          </text>
        ))}
      </svg>
    </figure>
  )
}
export function SwapLab({ way, select }: { way: SwapWay; select: (v: SwapWay) => void }) {
  const [text, tone] = describeSwap(way)
  return (
    <Lab
      title="申し込みを続けながらカラムの型を変える"
      icon={Copy}
      badge="実行記録"
      options={<Choice label="変更の方法" options={swapWays} value={way} onChange={select} />}
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        <Bookings way={way} />
        {way === 'direct' ? (
          <CodeBlock title="実行したSQL" lang="sql" code={'ALTER TABLE booking_changes\n  MODIFY reason TEXT'} />
        ) : (
          <Rows label="pt-online-schema-change のログ" columns={['開始から', 'ログ', '行ったこと']} rows={swapSteps()} />
        )}
      </div>
    </Lab>
  )
}

export function ShardLab({ task, select }: { task: ShardTask; select: (v: ShardTask) => void }) {
  const [text, tone] = describeShard(task)
  return (
    <Lab
      title="1台のDBと2台に分けたDBを比べる"
      icon={Split}
      badge="実行記録"
      options={<Choice label="処理" options={shardTasks} value={task} onChange={select} />}
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        <CodeBlock title="実行したコード" lang="rb" code={task === 'transfer' ? extractRegion(transfer, 'transfer') : shardCode[task]} />
        <Rows label="実行した結果" columns={['DB', '結果']} rows={shardRows(task)} />
      </div>
    </Lab>
  )
}
