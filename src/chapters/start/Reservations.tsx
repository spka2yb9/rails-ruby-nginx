import { useRef, useState } from 'react'
import { ArrowRight, Database, FileText, Users, Check, ChevronRight, Plus, Minus } from 'lucide-react'
import { Reading, Hint, Sample } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Choice } from '../../components/controls'
import { Workshop, Execute, Rows } from '../../components/Workshop'
import { saveGuest, type ChapterProps } from '../../desk'
import { useRunner } from '../../labs/useRunner'
import records from '../../../examples/records.json'

const [event, other] = records.events
const insert = (item: typeof event) =>
  'INSERT INTO events\n  (id, title, schedule, capacity)\nVALUES\n  (' +
  item.id +
  ", '" +
  item.title +
  "',\n   '" +
  item.schedule +
  "', " +
  item.capacity +
  ');'
const examples = [
  ['天体観測会を追加', insert(event)],
  ['ID 7を検索', 'SELECT title, schedule\nFROM events\nWHERE id = 7;'],
  ['写真教室を追加', insert(other)],
  ['定員を変更', 'UPDATE events SET capacity = 3\nWHERE id = 7;'],
]

export function EventsTable({ tab }: ChapterProps) {
  const [code, edit] = useState(examples[0][1])
  const [data, save] = useState<{ rows: string[][]; snapshot?: Uint8Array }>({ rows: [] })
  const [delta, setDelta] = useState('')
  const runner = useRunner()
  const { busy, result } = runner
  const execute = () =>
    runner.run({ lang: 'SQL', code, events: true, previous: data.snapshot }, ({ snapshot, rows = [] }) => {
      const before = data.rows.length
      setDelta('実行前 ' + before + '件 → 実行後 ' + rows.length + '件')
      save({ snapshot, rows })
    })
  return (
    <>
      <Workshop
        label="eventsテーブルにSQLを実行する"
        mode="ブラウザで実行"
        left={
          <>
            <div className="row choices">
              {examples.map(([label, sql]) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => {
                    edit(sql)
                    runner.finish()
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="field">
              SQLを編集
              <textarea
                aria-label="eventsテーブルのSQL"
                className="inline-code"
                value={code}
                spellCheck={false}
                maxLength={2500}
                onChange={(e) => {
                  edit(e.target.value)
                  runner.finish()
                }}
                disabled={busy}
                rows={6}
              />
            </label>
            <Execute runner={runner} label="SQLを実行" execute={execute} />
            <p className="small">
              ボタンを選ぶと入力欄にSQLが入ります。書き換えてから実行しても構いません。「最初に戻す」を押すとテーブルが空になります。
            </p>
          </>
        }
        right={
          <div aria-live="polite">
            <div className="bar">
              <h3>
                <Database size={17} />
                events
              </h3>
              <span>{data.rows.length}件</span>
            </div>
            <Rows label="eventsテーブル" columns={['id', 'title', 'schedule', 'capacity']} rows={data.rows} />
            {result?.error ? (
              <>
                <p className="bad">{result.error}</p>
                <p>
                  {result.error.includes('UNIQUE')
                    ? '同じIDのイベントがすでに登録されています。「ID 7を検索」で登録済みの内容を確認しましょう。'
                    : 'SQLの書き方を確認してください。'}{' '}
                  エラーになった実行の変更は保存されません。
                </p>
              </>
            ) : result?.snapshot ? (
              <p className="good">{delta}</p>
            ) : (
              <p>
                {result?.text ??
                  (data.rows.length
                    ? 'これまでの操作で保存した行が残っています。'
                    : 'テーブルはまだ空です。最初のSQLを実行すると、IDが7の行が追加されます。')}
              </p>
            )}
            {result?.tables?.map((table, i) => (
              <div key={i}>
                <h3 className="mini">SQLの実行結果</h3>
                <Rows label="検索結果" {...table} rows={table.values} />
              </div>
            ))}
            {!!result?.tables && !result.tables.length && (
              <p>
                {/^\s*select/i.test(code)
                  ? '条件に一致する行はありません。'
                  : 'このSQLは行を返しません。テーブルの内容がどう変わったかを確認しましょう。'}
              </p>
            )}
            {data.rows.length > 0 && (
              <p className="small">SELECTではテーブルのカラムのうち、必要なものだけを指定できます。</p>
            )}
          </div>
        }
      />
      <Reading id="6" tab={tab}>
        <>
          <h2>1つのイベントを1行に保存する</h2>
          <p>
            イベントの名前や日時はデータベースに保存します。データベースはデータを保存し、必要なときに検索して取り出すための仕組みです。
          </p>
          <p>
            天体観測会と写真教室には、どちらにも名前と日時があります。同じ項目を持つデータは1つのテーブルにまとめて保存できます。テーブルの縦方向の項目をカラム、横方向の1件分のデータを行（レコード）と呼びます。
          </p>
          <p>
            上のテーブルの名前は <code>events</code> です。<code>title</code> カラムにイベント名、
            <code>schedule</code> に表示用の日時、<code>capacity</code> に定員を保存します。
          </p>
          <h3>INSERTで追加してSELECTで検索する</h3>
          <p>
            データベースの操作にはSQLという言語を使います。<code>INSERT INTO</code>{' '}
            の後にテーブル名とカラム名を書き、<code>VALUES</code> の後に同じ順番で値を並べます。<code>id</code>{' '}
            は1行を特定するためのカラムで、主キーと呼びます。名前が同じイベントでも <code>id</code> で区別できます。
          </p>
          <p>
            「天体観測会を追加」のSQLを実行したら、次に「ID 7を検索」を選んで実行してください。<code>SELECT</code> の後には取り出すカラム、<code>FROM</code>{' '}
            の後にはテーブル、<code>WHERE</code>{' '}
            の後には検索条件を書きます。検索結果に定員がないのは、取り出すカラムに指定していないからです。テーブルには定員も残っています。
          </p>
          <h3>UPDATEで1行だけ変更する</h3>
          <p>
            「写真教室を追加」を実行したら「定員を変更」を選びましょう。<code>UPDATE</code>{' '}
            は既存の行を更新するSQLです。<code>SET capacity = 3</code> で定員を3人に変更し、
            <code>WHERE id = 7</code> で対象を天体観測会に絞ります。
          </p>
          <p>
            実行しても、IDが8の写真教室の定員は6人のままです。もしこのSQLから <code>WHERE</code>{' '}
            を外すと、両方の定員が変わってしまいます。更新する前に同じ条件で <code>SELECT</code>{' '}
            を実行すると、対象の行を確認できます。
          </p>
          <Hint>
            この実習ではブラウザで動くSQLiteというデータベースを使っています。別の章に移るとテーブルの内容は消えます。次の章で見るのは、2つのイベントを登録したMySQLでの実行記録で、天体観測会の定員は変更前の2人です。
          </Hint>
        </>
        <>
          <h2>テーブルの定義をチームで共有する</h2>
          <p>
            行を追加する前に、テーブルにどのカラムが必要かを決めます。Railsではテーブルの作成や変更をマイグレーションというファイルに書き、
            <code>bin/rails db:migrate</code>{' '}
            で未適用の変更をデータベースに反映します。このファイルを共有すれば、チームの全員が同じ構造のテーブルを用意できます。
          </p>
          <Sample
            path="record_spec.rb"
            region="events"
            caption="実行記録に使ったテーブルの定義です。マイグレーションではこの処理を change メソッドの中に書きます。"
          />
          <p>
            <code>create_table :events</code> で <code>events</code> テーブルを作成します。<code>:events</code> や{' '}
            <code>:title</code> のように、先頭に <code>:</code>{' '}
            を付けて書く値をシンボルと呼び、テーブルやカラムなどの名前を表すときに使います。
          </p>
          <p>
            第5章で見たブロックの先頭に{' '}
            <code>|t|</code> と書くと、ブロックの中で <code>t</code>{' '}
            という変数を使えます。この変数を使って、必要なカラムを1つずつ定義します。
          </p>
          <p>
            <code>string</code> は文字列、<code>integer</code> は整数を保存するカラムです。<code>null: false</code>{' '}
            を付けると、値がない状態を表す <code>NULL</code> を保存できなくなります。空の文字列は{' '}
            <code>NULL</code> とは別の値なので、これだけでは空欄での登録を防げません。
          </p>
          <p>
            主キーの <code>id</code>{' '}
            は書かなくてもRailsが追加します。上の実習では実行記録とIDをそろえるために7と8を指定しました。通常はデータベースが自動で番号を割り当てます。
          </p>
          <Hint>
            ここでは日時を画面に表示する文字列のまま保存しました。「開始前のイベントだけを一覧にしたい」という依頼が来たら、日時を比較できるカラムを追加し、どの地域の時刻を基準にするか（タイムゾーン）も決める必要があります。
          </Hint>
        </>
      </Reading>
    </>
  )
}

export function Model({ tab }: ChapterProps) {
  const [choice, select] = useState(0)
  const rec = records.lookup[choice]
  const item = records.events.find((e) => e.id === rec.id)
  return (
    <>
      <Workshop
        label="URLのIDでイベントを検索する"
        record
        left={
          <>
            <h3>イベントIDを選ぶ</h3>
            <div className="row choices">
              {records.lookup.map(({ id }, i) => (
                <button key={id} aria-pressed={choice === i} onClick={() => select(i)}>
                  ID {id}
                </button>
              ))}
            </div>
            <div className="pathway">
              <div>
                パス<code>{rec.path}</code>
              </div>
              <div>
                パラメータ<code>params[:id] → "{rec.id}"</code>
              </div>
              <div>
                Rubyで検索<code>Event.find("{rec.id}")</code>
              </div>
            </div>
            <pre className="log">{rec.sql}</pre>
          </>
        }
        right={
          <div aria-live="polite">
            <div className="bar">
              <h3>検索結果とレスポンス</h3>
              <span className={item ? 'good' : 'bad'}>HTTP {rec.status}</span>
            </div>
            {item ? (
              <>
                <div className="property-list">
                  {Object.entries(item).map(([key, value]) => (
                    <div key={key}>
                      <code>@event.{key}</code>
                      <span>{value}</span>
                    </div>
                  ))}
                </div>
                <div className="response">
                  <small>画面に表示される内容</small>
                  {item.title}
                  <p>{item.schedule}</p>
                </div>
              </>
            ) : (
              <>
                <p className="bad">ActiveRecord::RecordNotFound</p>
                <p>ルートには一致しましたが、このIDのレコードがありません。</p>
                <div className="response">
                  <small>レスポンスボディ</small>
                  {rec.body}
                </div>
              </>
            )}
          </div>
        }
      />
      <Reading id="7" tab={tab}>
        <>
          <h2>URLからイベントIDを受け取って検索する</h2>
          <p>
            第3章のルートはID 7のイベント専用でした。写真教室にも同じ処理を使えるように、IDの部分を{' '}
            <code>:id</code> に置き換えます。呼び出すアクションも、イベントのデータを扱う{' '}
            <code>EventsController</code> の <code>show</code> に変えます。
          </p>
          <CodeBlock title="config/routes.rb" lang="rb" code={'get "/events/:id", to: "events#show"'} />
          <p>
            <code>/events/8</code> を開くと、Railsはパスから <code>"8"</code>{' '}
            を取り出し、<code>id</code> という名前のパラメータとしてコントローラーに渡します。コントローラーでは{' '}
            <code>params[:id]</code> と書いてこの値を参照します。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={'class Event < ApplicationRecord\nend'} />
          <p>
            データと、そのデータを扱う処理をまとめたクラスをモデルと呼びます。<code>Event</code>{' '}
            はイベントのモデルです。第3章のコントローラーと同じように、<code>&lt; ApplicationRecord</code>{' '}
            と書いてデータベースを扱う機能を継承します。
          </p>
          <p>
            この機能を提供するのがActive Recordです。Railsの標準の命名規則では、<code>Event</code>{' '}
            クラスは小文字で複数形の <code>events</code> テーブルに対応します。
          </p>
          <CodeBlock
            title="EventsController の show アクション（抜粋）"
            lang="rb"
            code={'@event = Event.find(params[:id])'}
          />
          <p>
            ID 7を選ぶと、パスから取り出した値は文字列の <code>"7"</code> です。Active
            Recordが主キーの型に合わせて変換するため、SQLでは整数の <code>7</code>{' '}
            になっています。両方の表記を上の記録で探してみましょう。
          </p>
          <p>
            <code>find</code> は見つかったレコードを <code>Event</code>{' '}
            クラスのオブジェクトとして返します。クラスから作られた個々のオブジェクトをインスタンスと呼びます。
          </p>
          <Hint>
            検索結果を <code>@event</code> に代入すると、イベント名を <code>@event.title</code>{' '}
            で参照できます。ID 8に切り替えて、同じコードで値だけが変わることを確認しましょう。
          </Hint>
        </>
        <>
          <h2>ルートに一致しても404になる場合</h2>
          <p>
            ID 99を選んでください。SQLが記録されているので、コントローラーまで処理が進んだことが分かります。
            <code>find</code> は主キーに一致するレコードがないと、<code>ActiveRecord::RecordNotFound</code>{' '}
            という例外を発生させます。
          </p>
          <Sample
            path="foundations.rb"
            region="find"
            caption="実行記録ではビューのファイルを作らず、短いERBをアクションの中に書きました。"
          />
          <p>
            <code>rescue</code>{' '}
            の後に例外のクラスを指定し、レコードがなかった場合だけ404を返しています。データベースに接続できない場合まで404にすると、障害を見落とします。
          </p>
          <p>
            <code>rescue</code>{' '}
            を書いたのは、404のときに表示する文を決めるためです。書かなくても、この例外が発生するとRailsは404を返します。その仕組みは第29章で調べます。
          </p>
          <Hint>
            一致するルートがなかった第3章では、SQLを実行するところまで進みませんでした。404の原因を調べるときは、ステータスコードと一緒に、最後に実行された処理も記録しておきましょう。
          </Hint>
        </>
      </Reading>
    </>
  )
}

export function Form({ tab, desk, update }: ChapterProps) {
  const [name, setName] = useState(desk.draft ?? '青木 葵')
  const [extra, add] = useState(false)
  const [sent, send] = useState(false)
  const value = JSON.stringify(name)
  return (
    <>
      <Workshop
        label="フォームの送信内容を確認する"
        left={
          <>
            <div className="mini-event">
              {event.title}
              <small>イベントID 7</small>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send(true)
                update({ ...desk, draft: name })
              }}
            >
              <label className="field" htmlFor="guest-name">
                参加者の名前
              </label>
              <input
                id="guest-name"
                name="reservation[name]"
                aria-describedby="name-help"
                value={name}
                maxLength={40}
                onChange={(e) => {
                  setName(e.target.value)
                  send(false)
                }}
              />
              <small id="name-help">架空の名前を使ってください。</small>
              <label className="extra">
                <input
                  type="checkbox"
                  checked={extra}
                  onChange={(e) => {
                    add(e.target.checked)
                    send(false)
                  }}
                />
                送信データにイベントID 8も加える
              </label>
              <button className="primary">
                送信内容を確認する
                <ArrowRight size={16} />
              </button>
            </form>
          </>
        }
        right={
          <div aria-live="polite">
            <h3>
              <FileText size={17} />
              POST /events/7/reservations
            </h3>
            {sent ? (
              <>
                <small>params に入った値（抜粋）</small>
                <pre className="log">
                  {'{ event_id: "7",\n  reservation: { name: ' +
                    value +
                    (extra ? ',\n                 event_id: "8"' : '') +
                    ' } }'}
                </pre>
                <small>予約の保存に使う値</small>
                <pre className="log">{'{ name: ' + value + ' }'}</pre>
                <p>
                  {extra ? 'フォームから受け取るのは名前だけなので、8は使いません。' : ''}
                  対象のイベントはURLにあるID 7の天体観測会です。次の章でこの名前を使って、予約を1件保存します。
                </p>
                <a className="link-action" href="#/9">
                  この名前で第9章へ
                  <ArrowRight size={16} />
                </a>
              </>
            ) : (
              <>
                <div className="pathway">
                  <div>
                    入力欄の名前<code>reservation[name]</code>
                  </div>
                  <div>
                    URLのイベントID<code>7</code>
                  </div>
                </div>
                <p>まだ送信していません。送信すると、入力した名前がどのような形で届くかを表示します。</p>
              </>
            )}
          </div>
        }
      />
      <Reading id="8" tab={tab}>
        <>
          <h2>フォームから参加者の名前を送信する</h2>
          <p>
            主催者は電話で受け付けた予約を、自分で名簿に登録したいと考えています。一般の参加者にはまだ公開しません。まず主催者が参加者1人分の名前を送信できるようにします。
          </p>
          <CodeBlock
            lang="txt"
            title="フォームのHTML（抜粋）"
            code={`<form method="post" action="/events/7/reservations">
  <label for="guest">参加者の名前</label>
  <input id="guest" name="reservation[name]">
  <button type="submit">予約する</button>
</form>`}
          />
          <p>
            ページを取得するときはGETを使いましたが、ここでは新しい予約を作成するのでPOSTを使います。<code>action</code>{' '}
            は送信先のパスです。ラベルの <code>for</code> と入力欄の <code>id</code>{' '}
            を同じ値にすると、ラベルをクリックしたときも入力欄にカーソルが移ります。
          </p>
          <p>
            送信するデータのキー（値に付ける名前）は、入力欄の <code>name</code> 属性で決まります。<code>reservation[name]</code> と書くと、
            <code>reservation</code> の中に <code>name</code> がある、ネストした（入れ子の）データになります。
          </p>
          <h3>CSRFトークンが必要な理由</h3>
          <p>
            ログイン中のユーザーのブラウザに、別のサイトから本人が意図しない操作をさせる攻撃をCSRFと呼びます。たとえば、主催者が別のページを開いただけで、主催者の操作として予約が登録されては困ります。
          </p>
          <p>
            そこで、通常のRailsのフォームでは、Railsが発行したCSRFトークンという値も一緒に送り、サーバーで検証します。別のサイトはこの値を知らないため、偽のリクエストを区別できます。上のHTMLと実習ではCSRFトークンを省略しました。
          </p>
          <Hint>
            実際のアプリではRailsの <code>form_with</code>{' '}
            を使ってフォームを作ります。CSRFトークンの値を自分で決めたり、上のHTMLをそのまま公開したりしないでください。
          </Hint>
        </>
        <>
          <h2>許可したパラメータだけを受け取る</h2>
          <p>
            Rubyではキー（名前）と値の組を集めたものをハッシュと呼びます。<code>params</code>{' '}
            からも同じようにキーを使って値を取り出せます。キーに使っている <code>:name</code>{' '}
            は、第6章のテーブルの定義でも使ったシンボルです。
          </p>
          <CodeBlock
            lang="rb"
            title="ルートと受け取るパラメータ"
            code={`# config/routes.rb
post "/events/:event_id/reservations", to: "reservations#create"

# ReservationsController#create
event = Event.find(params[:event_id])
input = params.expect(reservation: [:name])`}
          />
          <p>
            ここでは <code>reservation</code> の中から <code>name</code>{' '}
            だけを許可します。受け取るパラメータを明示的に許可するこの仕組みを、Strong Parametersと呼びます。この{' '}
            <code>expect</code> はRailsのメソッドで、第5章のテストで使ったRSpecの <code>expect</code>{' '}
            とは別のものです。
          </p>
          <p>
            <code>params.expect</code> はRails 8.0で追加されました。それより前からあるアプリでは、同じ目的で{' '}
            <code>params.require(:reservation).permit(:name)</code> と書かれていることがよくあります。
          </p>
          <p>
            「送信データにイベントID 8も加える」を選んで送信しても、対象はID 7のイベントです。ただし、URLのIDもユーザーが変更できます。対象のイベントを特定した後に、そのユーザーが操作してよいかを別に確認する必要があります。
          </p>
        </>
      </Reading>
    </>
  )
}

export function Correction({ tab, desk, update }: ChapterProps) {
  const [name, setName] = useState('')
  const [note, setNote] = useState('双眼鏡を借りたい')
  const [response, status] = useState(0)
  const [before] = useState(desk.names.length)
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Workshop
        label="入力エラーを修正して再送信する"
        left={
          <>
            <h3>{event.title}</h3>
            <form
              className="retry"
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) {
                  status(422)
                  field.current?.focus()
                  return
                }
                update(saveGuest(desk, name, note))
                status(303)
              }}
            >
              <label className="field" htmlFor="retry-name">
                参加者の名前
              </label>
              <input
                id="retry-name"
                ref={field}
                aria-invalid={response === 422}
                aria-describedby={response === 422 ? 'why' : 'name-help'}
                value={name}
                disabled={response === 303}
                maxLength={40}
                onChange={(e) => {
                  setName(e.target.value)
                  status(0)
                }}
              />
              <small id="name-help">名前とメモには架空の情報を使ってください。</small>
              {response === 422 && (
                <p className="bad" id="why" role="alert">
                  参加者の名前を入力してください。
                </p>
              )}
              <label className="field" htmlFor="memo">
                メモ
              </label>
              <input
                id="memo"
                value={note}
                disabled={response === 303}
                maxLength={100}
                onChange={(e) => setNote(e.target.value)}
              />
              {response === 303 ? (
                <a className="link-action" href="#/11">
                  名簿で確認する
                  <ArrowRight size={16} />
                </a>
              ) : (
                <button className="primary">
                  予約する
                  <ArrowRight size={16} />
                </button>
              )}
            </form>
          </>
        }
        right={
          <div aria-live="polite">
            <h3>
              <Database size={17} />
              天体観測会の予約
            </h3>
            <div className="counts">
              <div>
                開始時<span>{before}件</span>
              </div>
              <ChevronRight size={18} />
              <div>
                現在<span>{desk.names.length}件</span>
              </div>
            </div>
            {response === 422 ? (
              <>
                <p className="bad">422　保存できませんでした</p>
                <p>メモの内容は残っています。カーソルが名前の入力欄に戻るので、入力してからもう一度送信してください。</p>
              </>
            ) : response === 303 ? (
              <>
                <p className="good">
                  <Check size={16} /> 303　予約番号 #{desk.names.length}
                </p>
                <p>
                  {name} さんの予約を1件保存しました。メモは「{desk.notes?.[desk.names.length] || '記入なし'}
                  」です。
                </p>
              </>
            ) : name.trim() ? (
              <p>名前が入力されました。メモの内容を確認してから「予約する」を押し、件数がどう変わるかを見てみましょう。</p>
            ) : (
              <p>最初は名前を空欄のまま送信してみてください。名前を入力するまで、予約の件数は増えません。</p>
            )}
          </div>
        }
      />
      <Reading id="10" tab={tab}>
        <>
          <h2>エラーになっても入力内容を残す</h2>
          <p>
            主催者から「電話で聞いた貸し出しの希望も書きたい」と頼まれました。予約のテーブルに、任意入力のメモを保存する{' '}
            <code>note</code>{' '}
            カラムを追加します。名前は必須です。名前の入力エラーでメモまで消えると、参加者に電話をかけ直さなければならないかもしれません。
          </p>
          <Sample
            path="foundations.rb"
            region="retry"
            caption="ReservationsController の create アクションです。受け取るパラメータに note を追加しました。"
          />
          <p>
            保存できなかったときは、<code>render :new</code>{' '}
            で同じリクエストのまま入力画面を表示します。入力した値が <code>@reservation</code>{' '}
            に残っているので、メモも画面に表示できます。ここでリダイレクトすると新しいリクエストになり、
            <code>@reservation</code> の値は引き継がれません。
          </p>
          <h3>キーボードだけで修正できるようにする</h3>
          <p>
            エラーメッセージの <code>id</code> を入力欄の <code>aria-describedby</code>{' '}
            に指定すると、スクリーンリーダーが入力欄と一緒にエラーメッセージも読み上げます。上の画面ではエラーになると名前の入力欄にカーソルを移しています。空白だけの名前を送信し、マウスを使わずに修正してみましょう。
          </p>
          <Sample
            path="views/desk/reservations/new.html.erb"
            caption="入力画面のビューです。入力欄にカーソルを移す処理は上の実習だけに入れています。"
          />
          <p>
            <code>scope: :reservation</code> を指定すると、入力欄の <code>name</code> 属性が第8章で見た{' '}
            <code>reservation[name]</code> の形になります。<code>local: true</code>{' '}
            は通常のフォームとして送信する指定です。<code>value</code> には <code>@reservation</code>{' '}
            に残っている値を渡しています。
          </p>
        </>
        <>
          <h2>保存されないことと入力内容が残ることをテストする</h2>
          <p>
            予約が0件の状態から始め、名前を空欄にしてメモだけを送信します。<code>not_to change</code>{' '}
            で、ブロックを実行しても予約の件数が変わらないことを確認します。
          </p>
          <Sample
            path="foundations.rb"
            region="correction"
            caption="path はフォームの送信先、input は空欄の名前と「双眼鏡を借りたい」というメモです。"
          />
          <Rows
            label="名前を修正する前後の実行結果"
            columns={['送信した名前', 'ステータスコード', '保存済みの予約']}
            rows={records.correction.map((r, i) => [i ? '青木 葵' : '空欄', String(r.status), r.count + '件'])}
          />
          <p>
            名前を入力して再送信すると、予約が1件だけ増えました。成功した場合と失敗した場合の両方をテストに書いておくと、エラーメッセージだけを変更したつもりで入力内容まで消えるようにしてしまっても、テストの失敗で気づけます。
          </p>
        </>
      </Reading>
    </>
  )
}

export function Directory({ tab, desk }: ChapterProps) {
  const [includeOther, setOther] = useState(true)
  const [filter, change] = useState<'all' | 'seven'>('seven')
  const [desc, reverse] = useState(false)
  const demo = desk.names.length === 0
  const names = demo ? ['青木 葵', '伊藤'] : desk.names
  const rows = names.map((name, i) => [String(i + 1), '7', name])
  if (includeOther) rows.push([String(rows.length + 1), '8', '森'])
  const shown = rows.filter((row) => filter === 'all' || row[1] === '7')
  if (desc) shown.reverse()
  const unsafe = filter === 'all' && includeOther
  return (
    <>
      <Workshop
        label="天体観測会の名簿を作る"
        left={
          <>
            <h3>
              <Database size={17} />
              reservationsテーブル
            </h3>
            <p>
              {demo
                ? '登録済みの予約がないので、天体観測会のサンプルデータを2件使います。'
                : '第9・10章で登録した予約を使います。'}
            </p>
            <Rows label="reservationsテーブル" columns={['id', 'event_id', 'name']} rows={rows} />
            <button onClick={() => setOther(!includeOther)}>
              {includeOther ? (
                <>
                  <Minus size={15} />
                  写真教室の予約を外す
                </>
              ) : (
                <>
                  <Plus size={15} />
                  写真教室の予約を追加
                </>
              )}
            </button>
          </>
        }
        right={
          <>
            <Choice
              label="表示する範囲"
              options={[
                { value: 'seven', label: 'イベントID 7だけ' },
                { value: 'all', label: 'すべての予約' },
              ]}
              value={filter}
              onChange={change}
            />
            <div className="bar roster-title">
              <h3>
                <Users size={17} />
                参加者 {shown.length}人
              </h3>
              <button onClick={() => reverse(!desc)}>{desc ? '新しい順' : '古い順'} ↕</button>
            </div>
            <div aria-live="polite">
              <ol className="participants">
                {shown.map(([id, eventId, name]) => (
                  <li key={id} className={eventId === '8' ? 'bad' : ''}>
                    <code>#{id}</code>
                    {name}
                    {eventId === '8' && <small>写真教室</small>}
                  </li>
                ))}
              </ol>
              <pre className="log">
                {(filter === 'seven' ? 'event.reservations' : 'Reservation.all') +
                  '.order(id: :' +
                  (desc ? 'desc' : 'asc') +
                  ')'}
              </pre>
              {unsafe ? (
                <p className="bad">森さんは写真教室の参加者です。「イベントID 7だけ」に戻してください。</p>
              ) : (
                <p className="good">天体観測会の予約だけが表示されています。</p>
              )}
            </div>
          </>
        }
      />
      <Reading id="11" tab={tab}>
        <>
          <h2>イベントの予約だけに絞り込む</h2>
          <p>
            主催者が知りたいのは、天体観測会の当日に誰が来るかです。予約のテーブルには写真教室に申し込んだ森さんのレコードもあります。「すべての予約」を選んで、名簿に森さんが表示されてしまうことを確認しましょう。
          </p>
          <Sample path="foundations.rb" region="roster" caption="ReservationsController の index アクションです。" />
          <p>
            <code>index</code> アクションではまずURLのイベントIDで天体観測会を検索します。
            <code>event.reservations</code>{' '}
            は第9章で設定した関連付けを使って、このイベントの予約だけに絞り込みます。<code>order(:id)</code>{' '}
            を続けると、予約番号の小さい順に並びます。
          </p>
          <p>
            この実習では受け付けた順に予約番号を付けています。実際のアプリで受け付けた時刻の順に並べる必要があるなら、保存した時刻を使い、同じ時刻の場合の順番も決めておきます。
          </p>
          <Hint>
            同じ名前でも別の人かもしれません。問い合わせを受けたら、イベント名と予約番号も聞いて、該当する予約を特定します。
          </Hint>
        </>
        <>
          <h2>参加者1人分の表示を繰り返す</h2>
          <p>
            Rubyでは複数の値を順番に並べたものを配列と呼びます。<code>each</code>{' '}
            を使うと、先頭から1人ずつ名前を取り出して処理できます。
          </p>
          <CodeBlock
            lang="rb"
            title="配列の要素を順番に処理する"
            code={'["青木 葵", "伊藤"].each do |name|\n  puts name\nend'}
          />
          <p>
            <code>|name|</code> の <code>name</code> には、最初は「青木 葵」、次は「伊藤」が入ります。
            <code>puts name</code> で名前を1行ずつ出力します。
          </p>
          <p>
            <code>@reservations</code> はActive
            Recordの検索結果を表すオブジェクトで、配列と同じように繰り返し処理ができます。名簿では参加者1人分の表示を別のファイルに分けました。このように画面の一部を分けたファイルを部分テンプレート（パーシャル）と呼びます。
            <code>collection</code> に <code>@reservations</code>{' '}
            を渡すと、予約の件数だけ部分テンプレートが繰り返し表示されます。
          </p>
          <Sample path="views/desk/reservations/index.html.erb" caption="名簿の画面を作るビューです。" />
          <Sample
            path="views/desk/reservations/_reservation.html.erb"
            caption="参加者1人分を表示する部分テンプレートです。"
          />
          <p>
            部分テンプレートのファイル名は先頭に <code>_</code>{' '}
            を付けます。ファイルの中では、ファイル名から <code>_</code> と拡張子を除いた{' '}
            <code>reservation</code> という変数で、表示する1人分の予約を参照できます。この名簿にメモは表示しません。
          </p>
        </>
        <>
          <h2>別のイベントの予約が含まれないことを確認する</h2>
          <p>
            上の実習とは別に、RailsとMySQLで実行した記録です。前のテストでも予約を作成したため、予約番号は
            {records.roster.rows[0][0]}から始まります。<code>event_id</code>{' '}
            が7の行と、下のHTMLにある予約番号を見比べましょう。
          </p>
          <Rows
            label="reservationsテーブルにある3人の予約"
            columns={['id', 'event_id', 'name']}
            rows={records.roster.rows.map((r) => r.map(String))}
          />
          <CodeBlock lang="sql" title="MySQLで実行したSQL" code={records.roster.sql.join(';\n').replace(' ORDER', '\nORDER')} />
          <CodeBlock lang="txt" title="Railsが返したHTML" code={records.roster.body.trim()} />
          <p>
            名簿に表示されたのは予約番号{records.roster.rows[0][0]}と{records.roster.rows[2][0]}
            です。写真教室に申し込んだ森さんの予約番号{records.roster.rows[1][0]}は含まれていません。
          </p>
          <p>
            図書館で本の取り置き一覧を作るときも、同じ方法で確認できます。たとえば、同じ本を本館で受け取る人と分館で受け取る人を1人ずつ登録します。本館の一覧を開いて分館で受け取る人が表示されなければ、受け取り場所で絞り込めていることが分かります。
          </p>
          <h3>主催者への報告</h3>
          <blockquote>
            電話で受け付けた予約を1件登録し、予約番号を使って名簿で確認できました。名前が空欄のときは、メモを残したまま修正できます。別のイベントの参加者が名簿に混ざらないことも確認しました。
          </blockquote>
          <p>
            この時点ではURLを知っていれば誰でも名簿を開けてしまいます。実際に使い始める前に、誰がログインしているのか、そのユーザーがどのイベントの名簿を見てよいのかを確認する処理が必要です。
          </p>
        </>
      </Reading>
    </>
  )
}
