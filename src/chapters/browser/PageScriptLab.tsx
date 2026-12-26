import { AppWindow, FileCode2, GitCompareArrows, Send, Shuffle, Timer } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { PatchView } from '../windows/parts'
import {
  asks,
  channels,
  codes,
  crowds,
  describeCross,
  describeSend,
  describeSlots,
  describeWish,
  exchanges,
  guests,
  pickCross,
  pickFull,
  pickLoad,
  pickName,
  pickSend,
  pickSlots,
  policies,
  states,
  styles,
  threads,
  ways,
  wishes,
  writers,
  type Ask,
  type Channel,
  type Code,
  type Crowd,
  type Guest,
  type Policy,
  type State,
  type Style,
  type Way,
  type Wish,
  type Writer,
} from '../../labs/browser/pageScript'
import './pageScript.css'

const patches = import.meta.glob<string>('/examples/page_script/changes/*.diff', { query: '?raw', import: 'default', eager: true })

/** 開発者ツールのConsoleに出た文 */
const Devtools = ({ text }: { text: string }) => (
  <pre className={text ? 'console-text error' : 'console-text'} tabIndex={0}>
    {text || '（エラーなし）'}
  </pre>
)

export function LoadLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const { head, files, console, before, after } = pickLoad(way)
  const moved = before !== after
  return (
    <Lab
      title="募集ページにJavaScriptを読み込む"
      icon={FileCode2}
      badge="実行記録"
      options={<Choice label="読み込み方" options={ways} value={way} onChange={select} />}
      tone={moved ? 'good' : 'bad'}
      result={moved ? `30秒後に「${after}」へ変わりました。` : `30秒たっても「${after}」のままです。実際の残席は1人です。`}
    >
      <div className="http-pair page-record">
        <section>
          <h3>Railsが返したHTML</h3>
          <h4>headの中のscript</h4>
          <pre className="file-text" tabIndex={0}>
            {head}
          </pre>
        </section>
        <section>
          <h3>Chromeの画面</h3>
          <p className={moved ? 'site-screen seats-change' : 'site-screen seats-change broken'}>
            <span>
              開いた直後<b>{before}</b>
            </span>
            <span>
              30秒後<b>{after}</b>
            </span>
          </p>
          <h4>開発者ツールのConsole</h4>
          <Devtools text={console} />
          <h4>取得したJavaScriptのファイル</h4>
          <Rows label="取得したJavaScriptのファイル" columns={['パス', 'ステータスコード']} rows={files} />
        </section>
      </div>
    </Lab>
  )
}

export interface SendView {
  topic: 'send' | 'name'
  code: Code
  state: State
  writer: Writer
  guest: Guest
}
const topics = [
  { value: 'send', label: '申し込みを送る' },
  { value: 'name', label: '名簿に名前を表示する' },
] as const

export function SendLab({ view, select }: { view: SendView; select: (v: SendView) => void }) {
  const topic = <Choice label="動かす処理" options={topics} value={view.topic} onChange={(topic) => select({ ...view, topic })} />
  if (view.topic === 'name') {
    const { name, html, text, title, ran } = pickName(view.writer, view.guest)
    return (
      <Lab
        title="受け取った名前を画面に表示する"
        icon={AppWindow}
        badge="実行記録"
        options={
          <>
            {topic}
            <Choice label="書き方" options={writers} value={view.writer} onChange={(writer) => select({ ...view, writer })} />
            <Choice label="予約の名前" options={guests} value={view.guest} onChange={(guest) => select({ ...view, guest })} />
          </>
        }
        tone={ran || text !== name ? 'bad' : 'good'}
        result={
          ran
            ? '名前に書かれたJavaScriptが、主催者の画面で実行されました。'
            : text === name
              ? '入力された文字が、そのまま表示されました。'
              : 'JavaScriptは実行されませんでしたが、名前も表示されていません。'
        }
      >
        <div className="http-pair page-record">
          <section>
            <h3>JavaScriptが受け取った名前</h3>
            <pre className="file-text">{name}</pre>
            <h4>画面に追加された要素</h4>
            <pre className="file-text">{html}</pre>
          </section>
          <section>
            <h3>主催者の画面</h3>
            <h4>名簿に見える文字</h4>
            <p className={text === name ? 'site-screen' : 'site-screen broken'}>{text || '（何も見えない）'}</p>
            <h4>ページのタイトル</h4>
            <p className={ran ? 'site-screen broken' : 'site-screen'}>{title}</p>
          </section>
        </div>
      </Lab>
    )
  }
  const { arrived, received, message, console, honest } = pickSend(view.code, view.state)
  return (
    <Lab
      title="募集ページから申し込みを送る"
      icon={Send}
      badge="実行記録"
      options={
        <>
          {topic}
          <Choice label="コード" options={codes} value={view.code} onChange={(code) => select({ ...view, code })} />
          <Choice label="申し込むときの状態" options={states} value={view.state} onChange={(state) => select({ ...view, state })} />
        </>
      }
      tone={honest ? 'good' : 'bad'}
      result={describeSend(view.code, view.state)}
    >
      <Rows
        label="予約アプリに届いたリクエスト"
        columns={['予約アプリに届いたリクエスト', 'Cookie', 'X-CSRF-Token', 'ステータスコード']}
        rows={arrived}
      />
      <div className="send-results page-record">
        <section>
          <h3>JavaScriptが受け取った値</h3>
          <pre className="file-text">{received}</pre>
        </section>
        <section>
          <h3>募集ページのメッセージ</h3>
          <p className={honest ? 'site-screen' : 'site-screen broken'}>{message || '（何も表示されない）'}</p>
        </section>
        <section>
          <h3>開発者ツールのConsole</h3>
          <Devtools text={console} />
        </section>
      </div>
    </Lab>
  )
}

export interface CrossView {
  ask: Ask
  policy: Policy
}
export function CrossLab({ view, select }: { view: CrossView; select: (v: CrossView) => void }) {
  const { text, console } = pickCross(view.ask, view.policy)
  return (
    <Lab
      title="案内サイトのページから予約アプリを呼び出す"
      icon={Shuffle}
      badge="実行記録"
      options={
        <>
          <Choice label="送るリクエスト" options={asks} value={view.ask} onChange={(ask) => select({ ...view, ask })} />
          <Choice label="CORSの設定" options={policies} value={view.policy} onChange={(policy) => select({ ...view, policy })} />
        </>
      }
      tone={text ? 'good' : 'bad'}
      result={describeCross(view.ask, view.policy)}
    >
      <div className="scroll">
        <table className="exchanges" aria-label="Chromeと予約アプリのやり取り">
          <thead>
            <tr>
              <th>Chromeが送ったリクエスト</th>
              <th>予約アプリが返したレスポンス</th>
              <th>Chromeの判断</th>
            </tr>
          </thead>
          <tbody>
            {exchanges(view.ask, view.policy).map(({ request, response, allowed, verdict }) => (
              <tr key={request[0]}>
                {[request, response].map((lines, i) => (
                  <td key={i}>
                    {lines.map((line) => (
                      <code key={line}>{line}</code>
                    ))}
                  </td>
                ))}
                <td className={allowed ? 'good' : 'bad'}>{verdict}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cross-results page-record">
        <section>
          <h3>案内サイトの画面</h3>
          <p className={text ? 'site-screen' : 'site-screen broken'}>{text || '（変わらない）'}</p>
        </section>
        <section>
          <h3>開発者ツールのConsole</h3>
          <Devtools text={console} />
        </section>
      </div>
    </Lab>
  )
}

export interface SlotView {
  channel: Channel
  crowd: Crowd
}
export function SlotLab({ view, select }: { view: SlotView; select: (v: SlotView) => void }) {
  const { viewers, free, waited } = pickSlots(view.channel, view.crowd)
  return (
    <Lab
      title="募集ページを開いたままにする"
      icon={Timer}
      badge="実行記録"
      options={
        <>
          <Choice label="残席数の受け取り方" options={channels} value={view.channel} onChange={(channel) => select({ ...view, channel })} />
          <Choice label="開いたままの人" options={crowds} value={view.crowd} onChange={(crowd) => select({ ...view, crowd })} />
        </>
      }
      tone={waited === null ? 'bad' : 'good'}
      result={describeSlots(view.channel, view.crowd)}
    >
      <h3>Pumaのスレッド（{threads}本）</h3>
      <ul className="thread-slots">
        {Array.from({ length: threads }, (_, i) => {
          const busy = i < threads - free
          return (
            <li key={i} className={busy ? 'busy' : undefined}>
              <b>スレッド{i + 1}</b>
              <small>{busy ? `${i + 1}人目へのレスポンスを送信中` : '空いている'}</small>
            </li>
          )
        })}
        {view.channel === 'cable' && (
          <li className="loop">
            <b>Action Cableが監視している接続　{viewers}本</b>
            <small>Pumaのスレッドとは別のスレッドで監視します。</small>
          </li>
        )}
      </ul>
    </Lab>
  )
}

export interface StyleView {
  wish: Wish
  style: Style
}
export function StyleLab({ view, select }: { view: StyleView; select: (v: StyleView) => void }) {
  const { opened } = pickFull(view.style)
  return (
    <Lab
      title="同じ仕様変更を3つの作り方で比べる"
      icon={GitCompareArrows}
      badge="実行記録"
      options={
        <>
          <Choice label="仕様変更" options={wishes} value={view.wish} onChange={(wish) => select({ ...view, wish })} />
          <Choice label="募集ページの作り方" options={styles} value={view.style} onChange={(style) => select({ ...view, style })} />
        </>
      }
      tone={view.wish === 'full' && opened.form ? 'bad' : 'good'}
      result={describeWish(view.style, view.wish)}
    >
      <div className="style-patches">
        <PatchView patch={patches[`/examples/page_script/changes/${view.style}_${view.wish}.diff`]} paths={{}} />
      </div>
    </Lab>
  )
}
