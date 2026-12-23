import { Braces, Gauge, KeyRound, Replace } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  accessSteps,
  answerText,
  broken,
  changes,
  describeLimit,
  events,
  limitRows,
  limits,
  pickAccess,
  pickAnswer,
  pickChange,
  pickLimit,
  readers,
  requestOf,
  scenes,
  shownBy,
  tokens,
  type Change,
  type EventId,
  type Limit,
  type Reader,
  type Scene,
  type Token,
} from '../../labs/windows/api'

const Http = ({ label, text }: { label: string; text: string }) => (
  <>
    <h4>{label}</h4>
    <pre className="file-text" tabIndex={0}>
      {text}
    </pre>
  </>
)

export function AnswerLab({ scene, select }: { scene: Scene; select: (v: Scene) => void }) {
  const web = pickAnswer(scene, 'web')
  const api = pickAnswer(scene, 'api')
  return (
    <Lab
      title="同じ申し込みを画面とAPIから送る"
      icon={Braces}
      badge="実行記録"
      options={<Choice label="申し込みの場面" options={scenes} value={scene} onChange={select} />}
      result={`画面には${web.status}、APIには${api.status}を返しました。森さんの予約は、どちらから送った場合も${api.saved.length}件です。`}
    >
      <div className="http-pair">
        {(['web', 'api'] as const).map((from) => (
          <section key={from}>
            <h3>{from === 'web' ? '本人の画面' : '案内サイトのプログラム'}</h3>
            <Http label="送信したリクエスト" text={requestOf(scene, from)} />
            <Http label="返ってきたレスポンス" text={answerText(scene, from)} />
          </section>
        ))}
      </div>
    </Lab>
  )
}

export interface AccessView {
  token: Token
  event: EventId
}
export function AccessLab({ view, select }: { view: AccessView; select: (v: AccessView) => void }) {
  const { status, code } = pickAccess(view.token, view.event)
  return (
    <Lab
      title="トークンを変えて申し込む"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          <Choice label="送信するトークン" options={tokens} value={view.token} onChange={(token) => select({ ...view, token })} />
          <Choice label="申し込むイベント" options={events} value={view.event} onChange={(event) => select({ ...view, event })} />
        </>
      }
      tone={status === 201 ? 'good' : 'bad'}
      result={status === 201 ? '201　予約を登録しました。' : `${status}　${code}　予約は登録されません。`}
    >
      <Rows label="Railsが順番に確認した内容" columns={['確認する内容', '結果']} rows={accessSteps(view.token, view.event)} />
    </Lab>
  )
}

export function LimitLab({ by, select }: { by: Limit; select: (v: Limit) => void }) {
  const first = pickLimit(by).calls.find((c) => c.status === 429)
  return (
    <Lab
      title="1分間に2回までの上限で、4回のリクエストを送る"
      icon={Gauge}
      badge="実行記録"
      options={<Choice label="回数を数える単位" options={limits} value={by} onChange={select} />}
      tone={first?.who === 'B' ? 'bad' : 'good'}
      result={describeLimit(by)}
    >
      <Rows
        label="1分間に届いたリクエスト"
        columns={['順番', '送信元のサイト', '送信元のIPアドレス', 'ステータスコード', '待つ時間']}
        rows={limitRows(by)}
      />
    </Lab>
  )
}

export interface ChangeView {
  change: Change
  reader: Reader
}
export function ChangeLab({ view, select }: { view: ChangeView; select: (v: ChangeView) => void }) {
  const { bodies } = pickChange(view.change)
  const bad = broken(view.change, view.reader)
  return (
    <Lab
      title="APIのレスポンスを変更する"
      icon={Replace}
      badge="実行記録"
      options={
        <>
          <Choice label="予約アプリの変更" options={changes} value={view.change} onChange={(change) => select({ ...view, change })} />
          <Choice label="案内サイトの読み方" options={readers} value={view.reader} onChange={(reader) => select({ ...view, reader })} />
        </>
      }
      tone={bad.length ? 'bad' : 'good'}
      result={bad.length ? `案内サイトは「${bad.join('」「')}」の画面を正しく表示できませんでした。` : '案内サイトは、どちらの画面も正しく表示できました。'}
    >
      <div className="http-pair">
        {['予約できたとき', 'エラーになったとき'].map((title, i) => {
          const { text, error } = shownBy(view.change, view.reader)[i]
          return (
            <section key={title}>
              <h3>{title}</h3>
              <Http label="APIのレスポンス" text={bodies[i]} />
              <h4>案内サイトの画面</h4>
              <p className={bad.includes(title) ? 'site-screen broken' : 'site-screen'}>
                {error ? (
                  <>
                    例外が発生して表示できない <code>{error}</code>
                  </>
                ) : (
                  text
                )}
              </p>
            </section>
          )
        })}
      </div>
    </Lab>
  )
}
