import { AtSign, Mail, MailSearch, MailX, PencilLine, Send, ShieldCheck } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import {
  answerOptions,
  depthOptions,
  draftOptions,
  draftResult,
  errorOptions,
  fateOptions,
  knownNow,
  mailResult,
  openDraft,
  openMail,
  partOptions,
  pickSend,
  pointOptions,
  readerOptions,
  sendBeats,
  sendResult,
  trailOf,
  type Answer,
  type Depth,
  type Draft,
  type Errors,
  type Fate,
  type Parts,
  type Point,
  type Reader,
} from '../../labs/notices/mail'
import { addressResult, addressScenes, askOptions, pickAddress, timingOptions, type AddressView } from '../../labs/notices/address'
import { domainResult, domainRows, routeOptions, settingOptions, type Route, type Setting } from '../../labs/notices/domain'
import { codeOptions, sceneOptions, stopResult, stopRows, type Code, type Scene } from '../../labs/notices/stops'
import { MailView, Trail } from './parts'

export interface BuildView {
  parts: Parts
  reader: Reader
}
export function BuildLab({ view, select }: { view: BuildView; select: (v: BuildView) => void }) {
  const { source, ...letter } = openMail(view.parts, view.reader)
  return (
    <Lab
      title="受信したメールを表示する"
      icon={Mail}
      badge="実行記録"
      options={
        <>
          <Choice label="用意したテンプレート" options={partOptions} value={view.parts} onChange={(parts) => select({ ...view, parts })} />
          <Choice label="メールソフトの表示形式" options={readerOptions} value={view.reader} onChange={(reader) => select({ ...view, reader })} />
        </>
      }
      tone={view.reader === 'source' ? undefined : view.parts === 'html' && view.reader === 'text' ? 'bad' : 'good'}
      result={mailResult(view.parts, view.reader)}
    >
      <MailView letter={letter} source={source} />
    </Lab>
  )
}

export interface DraftView {
  point: Point
  draft: Draft
}
export function DraftLab({ view, select }: { view: DraftView; select: (v: DraftView) => void }) {
  const { letters, error } = openDraft(view.point, view.draft)
  return (
    <Lab
      title="修正前と修正後のメールを比べる"
      icon={PencilLine}
      badge="実行記録"
      options={
        <>
          <Choice label="確認する項目" options={pointOptions} value={view.point} onChange={(point) => select({ ...view, point })} />
          <Choice label="コード" options={draftOptions} value={view.draft} onChange={(draft) => select({ ...view, draft })} />
        </>
      }
      tone={view.draft === 'before' ? 'bad' : 'good'}
      result={draftResult[view.point][view.draft]}
    >
      {error ? (
        <ol className="sent-steps">
          <li className="refused">
            <code>{error}</code>
            <small>テンプレートのレンダリング中に例外が発生しました。</small>
          </li>
        </ol>
      ) : (
        letters.map((l) => <MailView key={l.to.join()} letter={l} />)
      )}
    </Lab>
  )
}

export interface SendView {
  answer: Answer
  errors: Errors
}
export function SendLab({ view, select }: { view: SendView; select: (v: SendView) => void }) {
  const sent = pickSend(view.answer, view.errors)
  const result = sendResult(view.answer, view.errors)
  return (
    <Lab
      title="SMTPサーバーにメールを送信する"
      icon={Send}
      badge="実行記録"
      options={
        <>
          <Choice label="SMTPサーバーのレスポンス" options={answerOptions} value={view.answer} onChange={(answer) => select({ ...view, answer })} />
          <Choice label="raise_delivery_errors" options={errorOptions} value={view.errors} onChange={(errors) => select({ ...view, errors })} />
        </>
      }
      tone={result.good ? 'good' : 'bad'}
      result={result.text}
    >
      <Journey
        id={view.answer + view.errors}
        names={['Rails', 'SMTPサーバー']}
        beats={sendBeats(view.answer, view.errors)}
        start="伊藤さんが申し込みのボタンを押しました。"
      >
        {(_, end) => (
          <Rows
            label="処理が終わった後の状態"
            columns={['予約テーブル', 'SMTPサーバー', 'Railsのログ']}
            rows={end ? [[sent.reservations + '件', `受け付けたメール ${sent.received}通`, sent.log.join('')]] : []}
            empty="最後まで進めると、結果を表示します"
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface TraceView {
  fate: Fate
  depth: Depth
}
export function TraceLab({ view, select }: { view: TraceView; select: (v: TraceView) => void }) {
  const { known, unknown } = knownNow(view.fate, view.depth)
  return (
    <Lab
      title="メールがどこまで届いたかを調べる"
      icon={MailSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="SMTPサーバーが受け付けた後の結果" options={fateOptions} value={view.fate} onChange={(fate) => select({ ...view, fate })} />
          <Choice label="どこまで調べるか" options={depthOptions} value={view.depth} onChange={(depth) => select({ ...view, depth })} />
        </>
      }
      result={
        <>
          {known}
          {unknown}
        </>
      }
    >
      <Trail label="予約してからメールが届くまでの記録" stops={trailOf(view.fate, view.depth)} />
    </Lab>
  )
}

export interface DomainView {
  setting: Setting
  route: Route
}
export function DomainLab({ view, select }: { view: DomainView; select: (v: DomainView) => void }) {
  const { good, text } = domainResult(view.setting, view.route)
  return (
    <Lab
      title="受信するサーバーが差出人を確認する"
      icon={ShieldCheck}
      badge="実行記録"
      options={
        <>
          <Choice label="DNSに登録した情報" options={settingOptions} value={view.setting} onChange={(setting) => select({ ...view, setting })} />
          <Choice label="送信元" options={routeOptions} value={view.route} onChange={(route) => select({ ...view, route })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="差出人の確認の結果" columns={['仕組み', '確認したドメイン', '結果']} rows={domainRows(view.setting, view.route)} />
    </Lab>
  )
}

export interface StopView {
  scene: Scene
  code: Code
}
export function StopLab({ view, select }: { view: StopView; select: (v: StopView) => void }) {
  const { good, text } = stopResult(view.scene, view.code)
  return (
    <Lab
      title="次のメールを送信するかを調べる"
      icon={MailX}
      badge="実行記録"
      options={
        <>
          <Choice label="前のメールで起きたこと" options={sceneOptions} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="コード" options={codeOptions} value={view.code} onChange={(code) => select({ ...view, code })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <Rows label="次に送信するメール" columns={['メールの種類', '同じ宛先への次の送信']} rows={stopRows(view.scene, view.code)} />
    </Lab>
  )
}

export function AddressLab({ view, select }: { view: AddressView; select: (v: AddressView) => void }) {
  const { message, mails, account } = pickAddress(view)
  const { good, text } = addressResult(view)
  return (
    <Lab
      title="メールアドレスを変更した結果を比べる"
      icon={AtSign}
      badge="実行記録"
      options={
        <>
          <Choice label="場面" options={addressScenes} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
          <Choice label="変更する時期" options={timingOptions} value={view.timing} onChange={(timing) => select({ ...view, timing })} />
          <Choice label="今のパスワード" options={askOptions} value={view.password} onChange={(password) => select({ ...view, password })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <dl className="facts">
        <div>
          <dt>画面の表示</dt>
          <dd>{message}</dd>
        </div>
        <div>
          <dt>伊藤さんの email</dt>
          <dd>{account.email}</dd>
        </div>
        {view.timing === 'confirmed' && (
          <div>
            <dt>伊藤さんの new_email</dt>
            <dd>{account.new_email ?? 'NULL'}</dd>
          </div>
        )}
      </dl>
      <Rows label="送信したメール" columns={['メールの宛先', '件名']} rows={mails} empty="メールは送信していません" />
    </Lab>
  )
}
