import { BellRing, FileInput, Languages, MousePointerClick, Trash2 } from 'lucide-react'
import { Lab } from '../../components/Lab'
import { Check, Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  describeFlash,
  describeForm,
  describeLocale,
  describeRemoval,
  flashWays,
  formFields,
  formScreens,
  inputs,
  lastOf,
  localeParts,
  methodField,
  operationNote,
  operations,
  outcomes,
  pathOf,
  pickFlash,
  pickForm,
  pickLocale,
  pickOperation,
  pickRemoval,
  queries,
  removals,
  statusText,
  targets,
  type FlashWay,
  type FormScreen,
  type Input,
  type LocalePart,
  type Operation,
  type Outcome,
  type Removal,
  type Target,
  type Trip,
} from '../../labs/editing/editor'
import './editing.css'

/** 教材のページの main や h1 と重ならないように、記録したHTMLのタグの名前を変える。翻訳のキーは、ドットの後で改行できるようにする。 */
const isolated = (html: string) =>
  html.replace(/(<\/?)(nav|main|h1)\b/g, '$1page-$2').replace(/\bja\.[\w.]+/g, (key) => key.replaceAll('.', '.<wbr>'))

/** 記録したHTMLの表示。中のリンクやボタンは押せない。 */
function Screen({ title, path, html, error }: { title: string; path: string; html?: string; error?: string[] }) {
  return (
    <figure className="editor-screen" aria-label={title}>
      <figcaption>
        <b>{title}</b>
        <code>localhost:3000{path}</code>
      </figcaption>
      {html ? (
        <div inert dangerouslySetInnerHTML={{ __html: isolated(html) }} />
      ) : (
        <div className="failed-page">
          <b>500 Internal Server Error</b>
          <span>{error?.join('　')}</span>
        </div>
      )}
    </figure>
  )
}

/** Railsの処理とレスポンス */
function Handled({ trip }: { trip: Trip }) {
  const sql = queries(trip)
  return (
    <>
      <li className="later">
        <span>Railsが呼び出したアクションと発行したSQL</span>
        <code>{[trip.handled + ' → ' + trip.action, ...(sql.length ? sql : ['（SQLなし）'])].join('\n')}</code>
      </li>
      <li className={trip.status < 400 ? 'saved' : 'refused'}>
        <span>レスポンス</span>
        <code>{[statusText(trip), ...(trip.error ?? [])].join('\n')}</code>
      </li>
    </>
  )
}

/** 送信したリクエストから、リダイレクト先のリクエストまでを順に並べる。 */
function Trips({ trips: [first, next] }: { trips: Trip[] }) {
  const method = methodField(first)
  return (
    <ol className="sent-steps">
      <li>
        <span>ブラウザが送信したリクエスト</span>
        <code>{first.sent + (method ? '\n_method=' + method : '')}</code>
      </li>
      <Handled trip={first} />
      {next && (
        <li>
          <span>リダイレクト先のリクエスト</span>
          <code>{`${next.sent} → ${next.action} → ${statusText(next)}`}</code>
        </li>
      )}
    </ol>
  )
}

export function OperationLab({ op, select }: { op: Operation; select: (v: Operation) => void }) {
  const trips = pickOperation(op)
  const last = lastOf(trips)
  return (
    <Lab
      title="操作を選び、送られるリクエストを見る"
      icon={MousePointerClick}
      badge="実行記録"
      options={<Choice label="操作" options={operations} value={op} onChange={select} />}
      result={operationNote[op]}
    >
      <div className="editor-pair">
        <Trips trips={trips} />
        <Screen title="表示された画面" path={pathOf(last)} html={last.screen} />
      </div>
    </Lab>
  )
}

export interface FormView {
  screen: FormScreen
  input: Input
}
export function FormLab({ view, select }: { view: FormView; select: (v: FormView) => void }) {
  const trips = pickForm(view.screen, view.input)
  const { tag, rows } = formFields(view.screen, view.input)
  const last = lastOf(trips)
  return (
    <Lab
      title="フォームに入力して送信する"
      icon={FileInput}
      badge="実行記録"
      options={
        <>
          <Choice label="画面" options={formScreens} value={view.screen} onChange={(screen) => select({ ...view, screen })} />
          <Choice label="入力" options={inputs} value={view.input} onChange={(input) => select({ ...view, input })} />
        </>
      }
      tone={last.status === 200 ? 'good' : 'bad'}
      result={describeForm(view.screen, view.input)}
    >
      <div className="editor-pair">
        <div className="editor-form">
          <code>{tag}</code>
          <div className="scroll">
            <table aria-label="フォームのHTMLに入っている値と、送信した値">
              <thead>
                <tr>
                  <th>name</th>
                  <th>最初の value</th>
                  <th>送信した値</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name} className={r.first === r.sent ? undefined : 'typed'}>
                    <td>{r.name}</td>
                    <td>{r.first}</td>
                    <td>{r.sent || '（空）'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ol className="sent-steps">
            <Handled trip={trips[0]} />
          </ol>
        </div>
        <Screen title="送信した後の画面" path={pathOf(last)} html={last.screen} />
      </div>
    </Lab>
  )
}

export interface FlashView {
  outcome: Outcome
  way: FlashWay
}
export function FlashLab({ view, select }: { view: FlashView; select: (v: FlashView) => void }) {
  const { code, screens } = pickFlash(view.outcome, view.way)
  return (
    <Lab
      title="通知が表示される画面を比べる"
      icon={BellRing}
      badge="実行記録"
      options={
        <>
          <Choice label="保存の結果" options={outcomes} value={view.outcome} onChange={(outcome) => select({ ...view, outcome })} />
          <Choice label="通知の書き方" options={flashWays} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      tone={(view.way === 'flash') === (view.outcome === 'saved') ? 'good' : 'bad'}
      result={describeFlash(view.outcome, view.way)}
    >
      <pre className="file-text">{code}</pre>
      <div className="editor-pair">
        <Screen title="送信した直後の画面" path="/events/7" html={screens[0]} />
        <Screen title="次に開いた画面" path="/events" html={screens[1]} />
      </div>
    </Lab>
  )
}

export function LocaleLab({ kept, select }: { kept: LocalePart[]; select: (v: LocalePart[]) => void }) {
  const set = new Set(kept)
  const { form, page } = pickLocale(set)
  return (
    <Lab
      title="ja.yml の項目を外す"
      icon={Languages}
      badge="実行記録"
      options={
        <div className="editor-parts" role="group" aria-label="ja.yml に書く項目">
          <span>ja.yml に書く項目</span>
          {localeParts.map((p) => (
            <Check
              key={p.value}
              label={p.label}
              checked={set.has(p.value)}
              onChange={(on) => select(on ? [...kept, p.value] : kept.filter((k) => k !== p.value))}
            />
          ))}
        </div>
      }
      tone={kept.length === localeParts.length ? 'good' : 'bad'}
      result={describeLocale(set)}
    >
      <div className="editor-pair">
        <Screen title="入力エラーのある編集画面" path="/events/7" html={form} />
        <Screen title="募集ページ" path="/events/7" html={page.screen} error={page.error} />
      </div>
    </Lab>
  )
}

export interface RemovalView {
  target: Target
  way: Removal
}
export function RemovalLab({ view, select }: { view: RemovalView; select: (v: RemovalView) => void }) {
  const { trips, events, reservations } = pickRemoval(view.way, view.target)
  const last = lastOf(trips)
  return (
    <Lab
      title="イベントを削除するか、中止にする"
      icon={Trash2}
      badge="実行記録"
      options={
        <>
          <Choice label="イベント" options={targets} value={view.target} onChange={(target) => select({ ...view, target })} />
          <Choice label="方法" options={removals} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      result={describeRemoval(view.way, view.target)}
    >
      <div className="editor-pair">
        <Trips trips={trips} />
        <div>
          <Screen title="表示された画面" path={pathOf(last)} html={last.screen} error={last.error?.slice(0, 1)} />
          <Rows
            label="残った行"
            columns={['残ったイベント', '残った予約']}
            rows={events.map(([id, title, off]) => [
              `ID ${id}　${title}${off ? '（中止）' : ''}`,
              reservations.filter((r) => r[1] === id).map((r) => r[2]).join('、') || 'なし',
            ])}
          />
        </div>
      </div>
    </Lab>
  )
}
