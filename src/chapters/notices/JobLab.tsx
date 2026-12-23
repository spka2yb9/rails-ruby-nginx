import { FlaskConical, Hourglass, ListOrdered, PackageOpen } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import {
  answerBeats,
  answerResult,
  brokenOptions,
  changeOptions,
  changeResult,
  changeStops,
  countBars,
  countBeats,
  countResult,
  countSteps,
  kindOptions,
  pickAnswer,
  specResult,
  specRows,
  speedOptions,
  waited,
  whereOptions,
  workerOptions,
  type Broken,
  type Change,
  type Kind,
  type Speed,
  type Where,
  type WorkerView,
} from '../../labs/notices/jobs'
import { Trail } from './parts'

export interface AnswerView {
  where: Where
  speed: Speed
}
export function AnswerLab({ view, select }: { view: AnswerView; select: (v: AnswerView) => void }) {
  const seen = pickAnswer(view.where, view.speed)
  const result = answerResult(view.where, view.speed)
  return (
    <Lab
      title="完了画面が表示されるまでの時間を比べる"
      icon={Hourglass}
      badge="実行記録"
      options={
        <>
          <Choice label="メールの送信方法" options={whereOptions} value={view.where} onChange={(where) => select({ ...view, where })} />
          <Choice label="SMTPサーバー" options={speedOptions} value={view.speed} onChange={(speed) => select({ ...view, speed })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey
        id={view.where + view.speed}
        names={['Rails', 'キュー', 'ワーカー', 'SMTPサーバー']}
        beats={answerBeats(view.where, view.speed)}
        start="伊藤さんが申し込みのボタンを押しました。"
      >
        {(_, end) => (
          <Rows
            label="結果"
            columns={['レスポンス', 'レスポンスまでの時間', '予約', '受け付けたメール', 'リトライするジョブ']}
            rows={end ? [[String(seen.status), waited(seen.seconds), seen.reservations + '件', seen.received + '通', seen.retries.length + '件']] : []}
            empty="最後まで進めると、結果を表示します"
          />
        )}
      </Journey>
    </Lab>
  )
}

export function QueueLab({ view, select }: { view: WorkerView; select: (v: WorkerView) => void }) {
  const steps = countSteps(view)
  const result = countResult(view)
  return (
    <Lab
      title="ワーカーを停止したまま3人の予約を受け付ける"
      icon={ListOrdered}
      badge="実行記録"
      options={<Choice label="3人が申し込んだ後のSidekiq" options={workerOptions} value={view} onChange={select} />}
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey id={view} names={['申し込みを受け付けるRails', 'Sidekiq（ワーカー）']} beats={countBeats(view)} start="Sidekiqは停止しています。予約もジョブもありません。">
        {(at) => <Bars label="予約、ジョブ、メールの件数" rows={countBars(steps[at])} unit="件" max={3} />}
      </Journey>
    </Lab>
  )
}

export interface ArgumentView {
  kind: Kind
  change: Change
}
export function ArgumentLab({ view, select }: { view: ArgumentView; select: (v: ArgumentView) => void }) {
  const result = changeResult(view.kind, view.change)
  return (
    <Lab
      title="エンキューした後に予約を変更する"
      icon={PackageOpen}
      badge="実行記録"
      options={
        <>
          <Choice label="ジョブに渡す引数" options={kindOptions} value={view.kind} onChange={(kind) => select({ ...view, kind })} />
          <Choice label="ジョブを実行する前の操作" options={changeOptions} value={view.change} onChange={(change) => select({ ...view, change })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Trail label="エンキューから送信まで" stops={changeStops(view.kind, view.change)} />
    </Lab>
  )
}

export function SpecLab({ broken, select }: { broken: Broken; select: (v: Broken) => void }) {
  const result = specResult(broken)
  return (
    <Lab
      title="バグのあるコードでテストを実行する"
      icon={FlaskConical}
      badge="実行記録"
      options={<Choice label="コードのバグ" options={brokenOptions} value={broken} onChange={select} />}
      tone="good"
      result={result.text}
    >
      <ol className="sent-steps">
        {specRows(broken).map((r) => (
          <li key={r.no} className={r.passed ? 'saved' : 'refused'}>
            {r.no}　{r.title}
            <small>{r.passed ? '成功' : '失敗'}</small>
          </li>
        ))}
      </ol>
    </Lab>
  )
}
