import { ArrowLeftRight, BadgeCheck, FlaskConical, Scale, Ticket, Unplug } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  answerOptions,
  arrivalOptions,
  arrivalResult,
  caseOptions,
  checkedOptions,
  checkOptions,
  lossOptions,
  lossResult,
  lossStops,
  noticeResult,
  noticeStops,
  orderOptions,
  orderResult,
  orderStops,
  reconcileResult,
  reconcileRows,
  senderOptions,
  specRows,
  testedOptions,
  testResult,
  timeline,
  toolOptions,
  type Answer,
  type Arrival,
  type Case,
  type Checked,
  type Checks,
  type Loss,
  type Order,
  type Sender,
  type Tested,
  type Tool,
} from '../../labs/notices/payment'
import { Trail } from './parts'

export interface OrderView {
  way: Order
  scene: Case
}
export function OrderLab({ view, select }: { view: OrderView; select: (v: OrderView) => void }) {
  const result = orderResult(view.way, view.scene)
  return (
    <Lab
      title="資料代500円を支払って、最後の1席に申し込む"
      icon={Ticket}
      badge="実行記録"
      options={
        <>
          <Choice label="処理の順番" options={orderOptions} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="試す状況" options={caseOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="予約と決済のステータス" stops={orderStops(view.way, view.scene)} />
    </Lab>
  )
}

export interface LossView {
  scene: Loss
  action: Answer
}
export function LossLab({ view, select }: { view: LossView; select: (v: LossView) => void }) {
  const result = lossResult(view.scene, view.action)
  return (
    <Lab
      title="レスポンスが届かなかった請求への対応を選ぶ"
      icon={Unplug}
      badge="実行記録"
      options={
        <>
          <Choice label="1回目の請求の結果" options={lossOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="その後の対応" options={answerOptions} value={view.action} onChange={(action) => select({ ...view, action })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="2つのサービスに残った記録" stops={lossStops(view.scene, view.action)} />
    </Lab>
  )
}

export interface NoticeView {
  checks: Checks
  scene: Sender
}
export function NoticeLab({ view, select }: { view: NoticeView; select: (v: NoticeView) => void }) {
  const result = noticeResult(view.checks, view.scene)
  return (
    <Lab
      title="支払い完了の通知を受け取る"
      icon={BadgeCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="届いた通知" options={senderOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="検証する項目" options={checkOptions} value={view.checks} onChange={(checks) => select({ ...view, checks })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="リクエストと記録の変化" stops={noticeStops(view.checks, view.scene)} />
    </Lab>
  )
}

const ROW = 92
export function ArrivalLab({ scene, select }: { scene: Arrival; select: (v: Arrival) => void }) {
  const { rows, arrows } = timeline(scene)
  const result = arrivalResult(scene)
  const middle = (row: number) => (row + 0.5) * ROW
  return (
    <Lab
      title="通知が届く順番と回数を変える"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={<Choice label="通知の届き方" options={arrivalOptions} value={scene} onChange={select} />}
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <div className="crossing">
        <div className="crossing-names" aria-hidden>
          <span />
          <span>ミナト決済</span>
          <span />
          <span>予約サービス</span>
          <span>届いた順に上書きする</span>
          <span>記録して問い合わせる</span>
        </div>
        <ol style={{ gridAutoRows: ROW }}>
          {rows.map((r) => (
            <li key={r.time}>
              <time>{r.time}</time>
              <span>{r.theirs}</span>
              <span className="got">{r.got}</span>
              {[r.draft, r.kept].map((lines, i) => (
                <span key={i} className="kept">
                  {lines?.map((l) => (
                    <small key={l}>{l}</small>
                  ))}
                </span>
              ))}
            </li>
          ))}
        </ol>
        <svg viewBox={`0 0 100 ${rows.length * ROW}`} height={rows.length * ROW} preserveAspectRatio="none" aria-hidden>
          {arrows.map((a) => (
            <g key={a.id + a.to}>
              <line x1="3" y1={middle(a.from)} x2="93" y2={middle(a.to)} />
              <circle cx="95" cy={middle(a.to)} r="4" />
            </g>
          ))}
        </svg>
      </div>
    </Lab>
  )
}

const Compared = ({ scene }: { scene: Checked | Tested }) => (
  <Rows label="前日の決済の照合" columns={['決済と申込者', '予約サービスの決済', '予約', 'ミナト決済', '判定']} rows={reconcileRows(scene)} />
)
export function ReconcileLab({ scene, select }: { scene: Checked; select: (v: Checked) => void }) {
  const result = reconcileResult(scene)
  return (
    <Lab
      title="前日の決済を照合する"
      icon={Scale}
      badge="実行記録"
      options={<Choice label="前日に起きたこと" options={checkedOptions} value={scene} onChange={select} />}
      tone={result.tone}
      result={result.text}
    >
      <Compared scene={scene} />
    </Lab>
  )
}

export interface TestView {
  scene: Tested
  tool: Tool
}
export function TestLab({ view, select }: { view: TestView; select: (v: TestView) => void }) {
  const result = testResult(view.scene, view.tool)
  return (
    <Lab
      title="決済サービスを使うコードを確認する"
      icon={FlaskConical}
      badge="実行記録"
      options={
        <>
          <Choice label="試す状況" options={testedOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="確認する方法" options={toolOptions} value={view.tool} onChange={(tool) => select({ ...view, tool })} />
        </>
      }
      tone={result.tone}
      result={result.text}
    >
      {view.tool === 'reconcile' ? (
        <Compared scene={view.scene} />
      ) : (
        <ol className="sent-steps">
          {specRows(view.scene, view.tool).map((r) => (
            <li key={r.name} className={r.passed ? 'saved' : 'refused'}>
              <span>
                {r.name}
                <small>{r.passed ? '成功' : '失敗'}</small>
              </span>
              {r.error && <code>{r.error}</code>}
            </li>
          ))}
        </ol>
      )}
    </Lab>
  )
}
