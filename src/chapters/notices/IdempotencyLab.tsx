import { KeyRound, Repeat2, SearchCheck, Unplug } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import {
  actionOptions,
  attemptsOf,
  clock,
  cutBeats,
  cutPointOptions,
  cutPointResult,
  deliveryResult,
  deliveryStops,
  keyOptions,
  outageOptions,
  paceOptions,
  paceResult,
  pickCutPoint,
  resendResult,
  resendStops,
  sceneOptions,
  simulate,
  told,
  troubleOptions,
  type Action,
  type CutPoint,
  type KeyUse,
  type Outage,
  type Pace,
  type Scene,
  type Trouble,
} from '../../labs/notices/idempotency'
import { Trail } from './parts'

export function CutPointLab({ cut, select }: { cut: CutPoint; select: (v: CutPoint) => void }) {
  const result = cutPointResult(cut)
  return (
    <Lab
      title="申し込みの途中で接続を切断する"
      icon={Unplug}
      badge="実行記録"
      options={<Choice label="通信の状況" options={cutPointOptions} value={cut} onChange={select} />}
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey id={cut} names={['案内サイト', '通信', '予約サービス']} beats={cutBeats(cut)} start="伊藤さんが案内サイトで申し込みのボタンを押しました。">
        {(_, end) => (
          <Rows
            label="案内サイトと予約サービスの記録"
            columns={['案内サイトの記録', '予約サービスの予約テーブル']}
            rows={end ? [[told(cut), `${pickCutPoint(cut).reservations}件`]] : []}
            empty="最後まで進めると、2つの記録を表示します"
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface ResendView {
  key: KeyUse
  scene: Scene
}
export function ResendLab({ view, select }: { view: ResendView; select: (v: ResendView) => void }) {
  const result = resendResult(view.key, view.scene)
  return (
    <Lab
      title="同じ申し込みを2回送信する"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice label="Idempotency-Key" options={keyOptions} value={view.key} onChange={(key) => select({ ...view, key })} />
          <Choice label="試す状況" options={sceneOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="2回のレスポンスと予約テーブル" stops={resendStops(view.key, view.scene)} />
    </Lab>
  )
}

export interface PaceView {
  pace: Pace
  outage: Outage
}
export function PaceLab({ view, select }: { view: PaceView; select: (v: PaceView) => void }) {
  const outage = Number(view.outage)
  const { jobs, total, sent, peak } = simulate(view.pace, outage)
  const result = paceResult(view.pace, outage)
  // 右端の目盛り。10分間の停止だけは、停止している時間をすべて表示する。
  const end = outage > 420 ? 660 : 420
  const place = (at: number) => `${(at / end) * 100}%`
  return (
    <Lab
      title="20件のジョブをリトライする間隔を変える"
      icon={Repeat2}
      badge="シミュレーション"
      options={
        <>
          <Choice label="リトライの間隔" options={paceOptions} value={view.pace} onChange={(pace) => select({ ...view, pace })} />
          <Choice label="SMTPサーバーの停止時間" options={outageOptions} value={view.outage} onChange={(v) => select({ ...view, outage: v })} />
        </>
      }
      tone={result.tone}
      result={result.text}
    >
      <figure className="pace-plot" aria-label="20件のジョブの送信時刻">
        <figcaption>
          <span>
            <i className="stopped" />
            SMTPサーバーが停止中
          </span>
          <span>
            <i className="ng" />
            送信に失敗
          </span>
          <span>
            <i className="ok" />
            送信に成功
          </span>
        </figcaption>
        <div className="pace-field">
          <div className="pace-stop" style={{ width: place(outage) }} />
          {jobs.map((_, job) =>
            attemptsOf(job, view.pace, outage).map((t, turn) => (
              <i key={job + '-' + turn} className={t.ok ? 'ok' : 'ng'} style={{ left: place(t.at), top: `${((job + 0.5) / jobs.length) * 100}%` }} />
            )),
          )}
        </div>
        <div className="pace-scale" aria-hidden>
          {Array.from({ length: end / 60 }, (_, m) => (
            <span key={m} style={{ left: place(m * 60) }}>
              {m}分
            </span>
          ))}
        </div>
      </figure>
      <Rows
        label="送信の件数"
        columns={['停止時間', '送信した回数の合計', '成功したジョブ', '5回とも失敗したジョブ', '同じ1秒に成功した最大の件数']}
        rows={[[clock(outage), `${total}回`, `${sent}件`, `${jobs.length - sent}件`, `${peak}件`]]}
      />
    </Lab>
  )
}

export interface DeliveryView {
  scene: Trouble
  action: Action
}
export function DeliveryLab({ view, select }: { view: DeliveryView; select: (v: DeliveryView) => void }) {
  const result = deliveryResult(view.scene, view.action)
  return (
    <Lab
      title="結果が分からないリクエストへの対応を選ぶ"
      icon={SearchCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="1回目のリクエストの結果" options={troubleOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="通信が復旧した後の対応" options={actionOptions} value={view.action} onChange={(action) => select({ ...view, action })} />
        </>
      }
      tone={result.tone}
      result={result.text}
    >
      <Trail label="予約サービスと配信サービスの記録" stops={deliveryStops(view.scene, view.action)} />
    </Lab>
  )
}
