import { Panel } from '../components/Lab'
import { useState } from 'react'
import {
  ArrowRight,
  PanelsTopLeft,
  Workflow,
  Database,
  Check,
  RefreshCw,
  CircleAlert,
  TicketCheck,
} from 'lucide-react'
import { Sky } from '../components/Sky'
import { Hint, Reading, Replay, Sample } from '../components/Lesson'
import { Decision } from '../components/Workshop'
import { Editor } from '../components/Editor'
import { SaveTrace } from './SaveTrace'
import { saveGuest, type ChapterProps } from '../desk'

type Result = 'ready' | 'success' | 'blank' | 'get'

export function Booking({ tab, desk, update }: ChapterProps) {
  const [name, setName] = useState(desk.draft ?? '青木 葵')
  const rows = desk.names
  const [result, setResult] = useState<Result>('ready')
  const saved = result === 'success' || result === 'get'
  const blank = result === 'blank'
  const steps =
    result === 'get'
      ? [
          ['確認画面を開く', 'GET /reservations/' + rows.length],
          ['予約番号で検索する', 'Reservation.find(' + rows.length + ')'],
          ['1件取得する', 'SELECT ... WHERE id = ' + rows.length],
          ['同じ予約を表示する', '200 OK'],
        ]
      : [
          ['フォームを送信する', 'POST /events/7/reservations'],
          ['名前をチェックする', blank ? 'save → false' : 'validates :name, presence: true'],
          [blank ? '予約を保存しない' : '予約を保存する', blank ? 'INSERT なし' : 'INSERT INTO reservations'],
          [
            blank ? '入力エラーを返す' : '確認画面にリダイレクトする',
            blank ? '422 Unprocessable Content' : '303 See Other → GET',
          ],
        ]
  return (
    <>
      <Panel shared>
        <section className="surface booking" aria-label="予約のシミュレーション">
          <div className="book-form">
            <h2 className="panel-title">
              <PanelsTopLeft />
              予約フォーム
            </h2>
            <Sky />
            {saved ? (
              <div className="receipt" role="status">
                <h3>
                  <TicketCheck size={21} />
                  予約を受け付けました
                </h3>
                <p>
                  予約番号 <span>#{rows.length}</span>　{rows.at(-1)} さん
                </p>
                <button className="primary" onClick={() => setResult('get')}>
                  <RefreshCw size={16} />
                  確認画面を再読み込み
                </button>
                <button
                  className="plain"
                  onClick={() => {
                    setResult('ready')
                    setName('')
                  }}
                >
                  次の人を予約する
                  <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!name.trim()) {
                    setResult('blank')
                    return
                  }
                  update(saveGuest(desk, name))
                  setResult('success')
                }}
              >
                <label className="field">
                  参加者の名前
                  <input
                    aria-invalid={blank}
                    aria-describedby="name-help"
                    placeholder="例　青木 葵"
                    value={name}
                    maxLength={40}
                    onChange={(e) => {
                      setName(e.target.value)
                      setResult('ready')
                    }}
                  />
                </label>
                <small id="name-help">架空の名前を使ってください。</small>
                {blank && (
                  <p role="alert" className="bad">
                    名前を入力してください。
                  </p>
                )}
                <button type="submit" className="primary">
                  予約する
                  <ArrowRight size={18} />
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    setName('')
                    setResult('blank')
                  }}
                >
                  空欄のまま送信する
                </button>
              </form>
            )}
          </div>
          <div className="trace">
            <div className="bar">
              <h2 className="panel-title">
                <Workflow />
                Railsの処理
              </h2>
              <span className="badge">シミュレーション</span>
            </div>
            <ol className={'flow ' + result}>
              {steps.map(([title, detail], j) => (
                <li key={j}>
                  <span>
                    {blank && j === 1 ? (
                      <CircleAlert size={17} />
                    ) : result !== 'ready' && !(blank && j === 2) ? (
                      <Check size={16} />
                    ) : (
                      j + 1
                    )}
                  </span>
                  <div>
                    {title}
                    <code>{detail}</code>
                  </div>
                </li>
              ))}
            </ol>
            <div className="roster">
              <div className="bar">
                <h3>
                  <Database size={16} />
                  予約テーブル <code>reservations</code>
                </h3>
                <span>{rows.length}件</span>
              </div>
              <div className="scroll">
                <table aria-label="保存した予約">
                  <thead>
                    <tr>
                      <th>
                        予約番号 <code>id</code>
                      </th>
                      <th>
                        イベントID <code>event_id</code>
                      </th>
                      <th>
                        名前 <code>name</code>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length ? (
                      rows
                        .map((row, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td>
                            <td>7</td>
                            <td>{row}</td>
                          </tr>
                        ))
                        .reverse()
                    ) : (
                      <tr>
                        <td colSpan={3} className="empty">
                          まだ予約はありません
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div role="status">
                {result !== 'ready' && (
                  <p className={blank ? 'bad' : 'good'}>
                    {blank
                      ? '予約は保存されず、行は増えていません。'
                      : result === 'get'
                        ? 'GETで取得し直しました。予約は' + rows.length + '件のままです。'
                        : '予約番号' + rows.length + 'の行が追加されました。'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </Panel>
      <Reading id="9" tab={tab}>
        <>
          <h2>「予約する」を押すと何が保存されるか</h2>
          <p>
            主催者が後で名簿を確認できるように、参加者の名前と、どのイベントへの申し込みかを一緒に保存します。この章では主催者だけが操作し、定員はまだチェックしません。満席の判定は第37章、最後の1席への同時申し込みは第40章で扱います。
          </p>
          <h3>1　イベントと予約を関連付ける</h3>
          <p>
            天体観測会のイベントIDは7です。予約テーブルの <code>event_id</code> カラムにはこの7を保存し、
            <code>id</code> カラムには予約ごとに異なる番号を割り当てます。<code>event_id</code>{' '}
            のように、ほかのテーブルのレコードを参照するカラムを外部キーと呼びます。このカラムに外部キー制約を付けておくと、イベントのテーブルに存在しないIDを保存しようとしたときに、データベースがエラーを返します。
          </p>
          <Sample
            path="record_spec.rb"
            region="reservations"
            caption="実行記録に使ったテーブルの定義です。メモを保存する note カラムは第10章で使います。"
          />
          <p>
            <code>t.references :event</code> で <code>event_id</code> カラムを作成し、
            <code>foreign_key: true</code>{' '}
            で外部キー制約を付けます。次は2つのテーブルの関係をRubyのモデルに書きましょう。
          </p>
          <Sample
            path="record_spec.rb"
            region="models"
            caption="実行記録に使った小さなアプリでは、第7章の ApplicationRecord の親クラスにあたる ActiveRecord::Base を直接継承しています。"
          />
          <p>
            <code>has_many</code> は1つのイベントに複数の予約があることを、<code>belongs_to</code>{' '}
            は1件の予約がどのイベントに属するかを表します。モデルとモデルのこのような関係を、関連付け（アソシエーション）と呼びます。
          </p>
          <p>
            <code>presence: true</code>{' '}
            を付けると、名前が空欄の予約は保存されません。このように、保存する値が条件を満たすかどうかをチェックする処理をバリデーションと呼びます。
          </p>
          <h3>2　保存できたかどうかでレスポンスを変える</h3>
          <p>
            フォームを送信すると、新しい予約を作成するPOSTリクエストが届きます。URLの7は{' '}
            <code>params[:event_id]</code> に入っています。フォームの値からは <code>expect</code>{' '}
            で名前だけを取り出します。
          </p>
          <Sample
            path="record_spec.rb"
            region="save"
            caption="実行記録に使ったコントローラーです。確認画面では予約番号と名前だけを返します。"
          />
          <p>
            <code>build</code> で作成した予約はまだメモリの中にしかありません。<code>save</code>{' '}
            を呼び出すとバリデーションが実行され、問題がなければ <code>INSERT</code>{' '}
            で行が追加されます。変更を確定するSQLが <code>COMMIT</code>{' '}
            です。コミットした後は、別のブラウザで開いた名簿にも新しい予約が表示されます。
          </p>
          <p>
            <code>if</code> は条件によって処理を分岐する構文です。保存に成功して <code>save</code> が{' '}
            <code>true</code> を返すと、すぐ下の <code>redirect_to</code> が実行されます。文字列の中の{' '}
            <code>{'#{reservation.id}'}</code> の位置には、保存した予約のIDが入ります。名前が空欄で{' '}
            <code>false</code> が返ると、<code>else</code> の下の処理に進みます。
          </p>
          <h3>3　確認画面を再読み込みする</h3>
          <p>
            保存に成功すると、<code>redirect_to</code> で確認画面のURLを付けてステータスコード303を返します。コードの{' '}
            <code>:see_other</code> は303を表すシンボルです。ブラウザはこのレスポンスを受け取ると、確認画面のURLにGETリクエストを送ります。別のURLを開かせるこの仕組みをリダイレクトと呼びます。
          </p>
          <p>
            確認画面を再読み込みしても、もう一度送られるのはGETなので予約は増えません。ただし、送信ボタンを2回押してPOSTリクエストが2件届く場合は別の対策が必要です。この問題は第38章で扱います。
          </p>
          <Hint>
            フォームに戻り、今度は名前を空欄のまま送信してみましょう。422は、送信された内容に問題があって処理できないことを表すステータスコードです。「実行記録とRSpec」では、空欄のときに{' '}
            <code>INSERT</code> が実行されていないことを確認できます。
          </Hint>
          <Decision
            label="保存した後のレスポンス"
            hint="通販のアプリで、注文を保存した後に render で「注文を受け付けました」という画面を返しています。客がこの画面を再読み込みすると、同じ注文がもう1件登録されました。どう直しますか。"
            options={[
              [
                '画面に「再読み込みしないでください」と書く',
                '注意書きを読まない客もいます。再読み込みで直前のPOSTがもう一度送られるという原因は残ります。',
                false,
              ],
              [
                '同じ客が同じ商品を注文したら、2件目を断る',
                '同じ商品をもう一度買いたい客の注文まで断ってしまいます。再読み込みで注文が増えないように、レスポンスの返し方を直します。',
                false,
              ],
              [
                '保存した後に、注文の確認画面へリダイレクトする',
                '再読み込みしても、送られるのは確認画面を開くGETです。注文を保存する処理は実行されないので、注文は増えません。',
                true,
              ],
            ]}
          />
          <p>
            次の2つの節では、名前が空白だけかを調べるRubyの条件と、イベントIDで名簿を絞り込むSQLを、自分で書き換えて試します。最後の節では名前を入力したときと空欄にしたときでRailsがどのメソッドを呼び出したかを比べ、バリデーションを実行するコードを探します。
          </p>
        </>
        <Editor lang="Ruby" names={rows} active={tab === 1} />
        <Editor key={rows.length} lang="SQL" names={rows} active={tab === 2} />
        {tab === 3 && (
          <>
            <Replay />
            <SaveTrace />
          </>
        )}
      </Reading>
    </>
  )
}
