import { Panel, usePanel } from '../../components/Lab'
import { useRef, useState } from 'react'
import { ArrowRight, Database, FileText, Users, Check, ChevronRight, Plus, Minus } from 'lucide-react'
import { Reading, Hint, Sample } from '../../components/Lesson'
import { CodeBlock, Shell } from '../../components/code'
import { Choice } from '../../components/controls'
import { Decision, Workshop, Execute, Rows } from '../../components/Workshop'
import { saveGuest, type ChapterProps } from '../../desk'
import { useRunner } from '../../labs/useRunner'
import records from '../../../examples/records.json'
import { changed, guarded, irreversible, missing, schema, status, type Repair } from '../../labs/start'
import { ConsoleLab, RepairLab } from './CommandLabs'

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
  const { panel, show } = usePanel()
  const [way, repair] = useState<Repair>('edit')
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
      <Panel ref={panel} shared={tab < 2}>
        {tab === 2 ? (
          <RepairLab way={way} select={repair} />
        ) : (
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
                        ? '同じIDのイベントがすでに登録されています。eventsテーブルにある行を確認しましょう。'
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
        )}
      </Panel>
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
            実習のテーブルの名前は <code>events</code> です。<code>title</code> カラムにイベント名、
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
            を付けると、値がない状態を表す <code>NULL</code> を保存できなくなります。イベント名を渡さずに保存しようとすると、
            <code>{missing}</code> というエラーになります。古いバージョンのRailsから更新してきたアプリでは、同じ原因で{' '}
            <code>Field 'title' doesn't have a default value</code>{' '}
            と出ることもあります。空の文字列は <code>NULL</code>{' '}
            とは別の値なので、これだけでは空欄での登録を防げません。
          </p>
          <p>
            主キーの <code>id</code>{' '}
            は書かなくてもRailsが追加します。実習では実行記録とIDをそろえるために7と8を指定しました。通常はデータベースが自動で番号を割り当てます。
          </p>
          <Hint>
            ここでは日時を画面に表示する文字列のまま保存しました。「開始前のイベントだけを一覧にしたい」という依頼が来たら、日時を比較できるカラムを追加し、どの地域の時刻を基準にするか（タイムゾーン）も決める必要があります。
          </Hint>
        </>
        <>
          <h2>適用したマイグレーションの間違いを直す</h2>
          <p>
            開発者が <code>events</code> テーブルのマイグレーションを書いたとき、定員のカラム名{' '}
            <code>capacity</code> を <code>capasity</code> と打ち間違え、そのまま <code>bin/rails db:migrate</code>{' '}
            を実行しました。同じチームの1人もこのファイルを受け取って実行した後です。ファイルの打ち間違いを直せば、テーブルのカラム名も変わるでしょうか。
          </p>
          <p>
            実習の「ファイルだけを書き換える」はこのときの記録です。適用済みの2台では、もう一度{' '}
            <code>bin/rails db:migrate</code> を実行しても何も出力されず、カラム名は <code>capasity</code> のままです。
          </p>
          <p>
            Railsは適用したマイグレーションの番号を <code>schema_migrations</code>{' '}
            というテーブルに保存します。番号はファイル名の先頭にあり、ファイルを作成した日時を表します。
            <code>bin/rails db:migrate</code>{' '}
            が実行するのは、番号がまだ保存されていないファイルだけです。適用済みのファイルは書き換えても実行されません。
          </p>
          <h3>自分のPCだけで適用したなら、取り消して直す</h3>
          <p>
            <code>bin/rails db:rollback</code>{' '}
            は最後に適用したマイグレーションを1つ取り消します。<code>create_table</code>{' '}
            を取り消すとテーブルが削除されるので、保存したデータも消えます。取り消した後でファイルを直し、もう一度適用します。
          </p>
          {show('取り消してから適用し直す', () => repair('rollback'))}
          <p>
            この方法で直るのは、取り消しを実行したデータベースだけです。同僚が適用した後なら、同僚にも取り消しを頼む必要があり、1人でも漏れると、その人のPCだけテーブルの構造が違ったままになります。
          </p>
          <h3>共有した後は、新しいマイグレーションを追加する</h3>
          <p>
            ほかの人が適用したかもしれないファイルは書き換えず、カラム名を変更するマイグレーションを追加します。
            <code>bin/rails generate migration RenameCapasityToCapacity</code>{' '}
            を実行すると、作成した日時の番号が付いたファイルができます。その中に、次の処理を書きます。
          </p>
          <CodeBlock
            title="db/migrate/20270402090000_rename_capasity_to_capacity.rb"
            lang="rb"
            code={`class RenameCapasityToCapacity < ActiveRecord::Migration[8.1]
  def change
    rename_column :events, :capasity, :capacity
  end
end`}
          />
          <p>
            適用の状況は <code>bin/rails db:migrate:status</code> で確認できます。<code>up</code> は適用済み、
            <code>down</code> は未適用です。
          </p>
          <Shell title="bin/rails db:migrate:status の出力" lang="txt" code={status} />
          <p>
            この後は、全員が <code>bin/rails db:migrate</code>{' '}
            を実行するだけで同じ構造になります。まだ適用していない同僚のPCでは、2つのファイルが番号の小さい順に実行され、間違えた名前で作成したテーブルが正しい名前に変わります。実行を忘れて開発環境でページを開いたときのエラーは{' '}
            <code>ActiveRecord::PendingMigrationError</code> です。実行するコマンドも画面に表示されます。
          </p>
          {show('新しいマイグレーションを追加する', () => repair('add'))}
          <p>
            運用中の本番環境では、カラム名を変えたとたんに、元の名前を使って動いているコードがエラーになります。受付を止めずに変更する手順は第70章で扱います。
          </p>
          <h3>schema.rb の差分を確認する</h3>
          <p>
            マイグレーションを適用すると、すべてのテーブルの現在の定義が <code>db/schema.rb</code> に書き出されます。
          </p>
          <CodeBlock title="db/schema.rb（コメントと文字コードの指定を省略）" lang="rb" code={schema} />
          <p>
            <code>version</code> は適用した中で最も新しい番号です。数字の間の <code>_</code> は読みやすくするための区切りで、値は変わりません。空のデータベースで{' '}
            <code>bin/rails db:prepare</code>{' '}
            を実行すると、過去のマイグレーションを順番に実行する代わりに、このファイルからテーブルが作られます。Rails 8.0からは{' '}
            <code>bin/rails db:migrate</code> も同じように動作します。実習の「別の同僚のPC」は{' '}
            <code>schema.rb</code> がない状態で実行したので、2つのファイルが順番に実行されています。
          </p>
          <p>
            テストは、開発中に使うものとは別のデータベースで実行されます。そのテーブルも <code>db/schema.rb</code>{' '}
            から作られます。
          </p>
          <p>
            新しい環境のテーブルはこのファイルで決まるので、マイグレーションと一緒にチームへ共有します。共有する前に差分を見て、自分が変更していないカラムが含まれていないかを確認しましょう。別の作業で適用したマイグレーションが残っていると、その変更も書き出されます。
          </p>
          <h3>開発環境のDBを作り直す</h3>
          <p>
            別のブランチのマイグレーションを何度も適用していると、どれを取り消せばよいかが分からなくなることがあります。開発環境なら、DBを削除して作り直すほうが早く済みます。
          </p>
          <Rows
            label="開発環境のDBを準備するコマンド"
            columns={['コマンド', '実行する処理', '今のデータ']}
            rows={[
              ['bin/rails db:seed', 'db/seeds.rb に書いた、開発用のデータを登録する処理を実行する', '残る'],
              ['bin/rails db:reset', 'DBを削除して db/schema.rb から作り直し、db/seeds.rb も実行する', '消える'],
              ['bin/rails db:migrate:reset', 'DBを削除し、すべてのマイグレーションを最初から実行する', '消える'],
            ]}
          />
          <p>
            <code>db:reset</code>{' '}
            は確認の質問をせずに削除を始めます。画面を確かめるために登録したイベントも消えるので、また使うデータは <code>db/seeds.rb</code>{' '}
            に書いておきます。<code>db/schema.rb</code>{' '}
            に別のブランチの変更が残っていると、作り直したDBにも入ります。先に差分を見て、残っていれば元に戻してください。
          </p>
          <p>本番環境のDBに対して実行したときは、削除する前に次のエラーで止まりました。</p>
          <Shell title="本番環境のDBに bin/rails db:reset を実行した結果（途中で改行した）" lang="txt" code={guarded} />
          <p>
            Railsはマイグレーションを実行した環境の名前をDBに保存していて、<code>production</code>{' '}
            なら削除しません。最後の行の環境変数を付けると削除されてしまうので、本番環境では付けないでください。ステージング環境のDBはこの確認の対象に入っていません。同じコマンドを実行すると、データがすべて消えました。
          </p>
          <h3>取り消せない変更もある</h3>
          <p>
            取り消すときは <code>change</code>{' '}
            に書いた処理の逆を実行します。次の記録はカラムを削除する{' '}
            <code>remove_column :events, :schedule</code> を取り消そうとして失敗した例です。
          </p>
          <Shell title="bin/rails db:rollback の出力（抜粋）" lang="txt" code={irreversible} />
          <p>
            元に戻すにはカラムを作り直しますが、型が書かれていないので、何型のカラムを作るのかが決まりません。
            <code>remove_column :events, :schedule, :string, null: false</code>{' '}
            のように型と条件も書いておけば取り消せます。その場合も削除したカラムに入っていた日時は戻りません。
          </p>
          <Decision
            label="カラムの型の直し方"
            hint="病院の予約アプリで、診察券番号のカラムを文字列で作るはずが、整数で作ったマイグレーションを昨日共有しました。同僚3人が適用し、00427のように0で始まる番号も登録しています。どのように直しますか。"
            options={[
              [
                '昨日のファイルの integer を string に書き換える',
                '適用済みのファイルは実行されないので、3人のPCでは整数のままです。これから適用する人だけが文字列になり、PCによってテーブルの構造が違ってしまいます。',
                false,
              ],
              [
                '型を変更するマイグレーションを追加する',
                '全員が同じコマンドで文字列のカラムに変更できます。ただし、整数で保存したときに先頭の0は失われています。00427は427になっているので、登録済みの番号は元の資料を見て直します。',
                true,
              ],
              [
                '3人がそれぞれSQLで型を変更する',
                '3人のデータベースは直りますが、変更の内容がファイルに残りません。新しく参加した人の環境や、テスト用のデータベースでは整数のままです。',
                false,
              ],
            ]}
          />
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
      <Panel shared={tab < 2}>
        {tab === 2 ? (
          <ConsoleLab />
        ) : (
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
        )}
      </Panel>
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
            ID 7の記録では、パスから取り出した値は文字列の <code>"7"</code> です。Active
            Recordが主キーの型に合わせて変換するため、SQLでは整数の <code>7</code>{' '}
            になっています。両方の表記を実習の記録で探してみましょう。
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
            を書いたのは、404のときに表示する文を決めるためです。書かなくても、この例外が発生するとRailsは404を返します。その仕組みは第31章で調べます。
          </p>
          <Hint>
            一致するルートがなかった第3章では、SQLを実行するところまで進みませんでした。404の原因を調べるときは、ステータスコードと一緒に、最後に実行された処理も記録しておきましょう。
          </Hint>
        </>
        <>
          <h2>Railsコンソールで検索の結果を調べる</h2>
          <p>
            コントローラーに検索のコードを書く前に、発行されるSQLと結果を調べたいことがあります。
            <code>bin/rails console</code>{' '}
            を実行すると、アプリのコードを読み込んだRailsコンソールが起動し、Rubyの式を1行ずつ実行できます。
          </p>
          <p>
            <code>night-sky(dev)&gt;</code>{' '}
            は入力を待っているときに表示されるプロンプトです。アプリの名前と、開発環境で動いていることを表します。式を入力すると、発行されたSQLが表示され、最後の{' '}
            <code>=&gt;</code> の後に戻り値が表示されます。戻り値とは、メソッドが呼び出し元に返す値のことです。
          </p>
          <h3>見つからないときの結果を比べる</h3>
          <p>
            <code>find</code> は主キーで1件を検索します。主キー以外のカラムで1件を検索するときは <code>find_by</code>{' '}
            を使い、<code>title: "星空写真教室"</code>{' '}
            のようにカラム名と値を渡します。条件に合うレコードをすべて取得するのが <code>where</code>{' '}
            です。実習の「例を実行」を続けて押し、見つからないときの結果を比べてください。
          </p>
          <Rows
            label="検索のメソッドと結果"
            columns={['メソッド', '見つかったとき', '見つからないとき']}
            rows={[
              ['find', '1件のイベント', '例外 ActiveRecord::RecordNotFound が発生する'],
              ['find_by', '条件に合う1件のイベント', 'nil'],
              ['where', 'イベントの集まり（1件でも集まり）', '空の集まり'],
            ]}
          />
          <p>
            <code>nil</code> は、値がないことを表すRubyのオブジェクトです。<code>find_by</code> が{' '}
            <code>nil</code> を返したのに、続けて <code>title</code> を呼び出すと、
            <code>undefined method 'title' for nil</code>{' '}
            というエラーになります。止まるのは <code>title</code>{' '}
            を呼び出した行ですが、原因はその前の検索で見つからなかったことです。このエラーが出たら、<code>nil</code>{' '}
            になった変数に値を代入した行を探します。
          </p>
          <p>
            <code>where</code> の戻り値に対して <code>title</code>{' '}
            を呼び出したときもエラーになります。イベントが1件しか見つからなくても、返ってくるのは集まりだからです。
            <code>first</code> で1件を取り出すか、第11章で使う <code>each</code> で1件ずつ処理します。
          </p>
          <h3>更新のコードを試すと、データも変わる</h3>
          <p>
            コンソールからは検索だけでなく更新もできます。次の記録ではID 8のイベントを <code>event</code>{' '}
            に代入してから、定員を6人から8人に変更しました。<code>update</code>{' '}
            はカラムの値を変更して保存するメソッドで、戻り値の <code>true</code> は保存できたことを表します。
          </p>
          <Shell
            title="bin/rails console で実行した更新"
            lang="txt"
            code={
              'night-sky(dev)> event.update(capacity: 8)\n  ' +
              changed.console.results['event.update(capacity: 8)'].replace(' WHERE', '\n    WHERE')
            }
          />
          <p>
            <code>COMMIT</code>{' '}
            で変更が確定したので、コンソールを終了しても定員は{changed.console.after}
            人のままです。試すだけなら、<code>bin/rails console --sandbox</code>{' '}
            で起動します。終了するときに、コンソールで行ったデータベースの変更がすべて取り消されます。同じ更新を試した記録でも、終了した後の定員は{changed.sandbox.after}
            人に戻っていました。
          </p>
          <p>
            サンドボックスでも、更新した行は終了するまでほかの処理から更新できません。また、送信したメールは取り消せません。運用中の本番環境で更新を試すのは避け、開発環境のデータで試しましょう。
          </p>
          <Hint>
            コンソールを開いたままアプリのコードを直したときは、<code>reload!</code>{' '}
            を実行すると、変更したコードが読み込まれます。変数に代入してあったオブジェクトは古いコードで動くので、検索からやり直します。
          </Hint>
          <Decision
            label="会員を検索するメソッド"
            hint="図書館のアプリで、入力された会員番号から会員を検索します。会員番号は主キーとは別のカラムです。見つからなければ「会員番号を確認してください」と表示します。どのメソッドを使いますか。"
            options={[
              [
                'find に会員番号を渡す',
                'find は主キーで検索するので、会員番号が1024の人ではなく、主キーが1024の別の会員が見つかることがあります。ほかの会員の情報を表示してしまうので使えません。',
                false,
              ],
              [
                'find_by に会員番号を渡す',
                '1件の会員か nil が返ります。nil のときに案内を表示すれば、どちらの場合も処理できます。同じ会員番号が2件登録されないように、登録するときの対策も必要です。',
                true,
              ],
              [
                'where に会員番号を渡す',
                '見つからなくても nil ではなく空の集まりが返るので、案内を表示するには空かどうかを調べる必要があります。1件だけを検索する場合は find_by のほうが簡単です。',
                false,
              ],
            ]}
          />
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
      <Panel shared>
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
      </Panel>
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
            からも同じようにキーを使って値を取り出せます。次のコードでキーに使っている <code>:event_id</code> や{' '}
            <code>:name</code> は、第6章のテーブルの定義でも使ったシンボルです。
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
            入力欄の名前を間違えて <code>reservation</code> が届かなければ、どちらの書き方でも{' '}
            <code>ActionController::ParameterMissing</code> という例外が発生し、Railsは400を返します。
          </p>
          <p>
            この教材のコードはRails 8.1で動かしています。古いバージョンで書き方や動作が違うものは、画面の右上の「使い方」にまとめました。業務のアプリで試す前に確認してください。
          </p>
          <p>
            「送信データにイベントID 8も加える」を選んで送信しても、対象はID 7のイベントです。ただし、URLのIDもユーザーが変更できます。対象のイベントを特定した後に、そのユーザーが操作してよいかを別に確認する必要があります。
          </p>
          <Decision
            label="受け取るパラメータの見直し"
            hint="会員が自分の住所を変更するフォームがあります。コードを読むと、params.expect(member: [:address, :admin]) と書かれていました。admin は管理者かどうかを保存するカラムです。フォームに admin の入力欄はありません。どうしますか。"
            options={[
              [
                '入力欄がないので、このままにする',
                '送信するデータは入力欄がなくても追加できます。実習でイベントID 8を加えたのと同じです。会員が自分を管理者に変えられるおそれがあります。',
                false,
              ],
              [
                'expect の一覧から admin を外す',
                'admin が送られてきても受け取らないので、住所だけが変わります。管理者を変更する機能は、操作できる人を確認する別の処理として作ります。',
                true,
              ],
              [
                '画面に表示しない admin の入力欄をフォームに加える',
                '表示しない入力欄の値も送信する前に書き換えられます。会員に変更させない項目は受け取らないようにします。',
                false,
              ],
            ]}
          />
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
      <Panel shared>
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
      </Panel>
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
          <p>
            名前とメモのカラムに保存できるのは255文字までです。それより長い文字列を送信すると、<code>save</code> は{' '}
            <code>false</code> を返さずに <code>ActiveRecord::ValueTooLong</code>{' '}
            という例外を発生させ、500エラーになります。入力した内容も残らないので、実際のアプリでは <code>{'validates :name, :note, length: {maximum: 255}'}</code>{' '}
            も書きます。下のビューの文は名前が空欄のときのものなので、第12章で使う{' '}
            <code>errors.full_messages</code> でエラーの理由を表示します。
          </p>
          <h3>キーボードだけで修正できるようにする</h3>
          <p>
            エラーメッセージの <code>id</code> を入力欄の <code>aria-describedby</code>{' '}
            に指定すると、スクリーンリーダーが入力欄と一緒にエラーメッセージも読み上げます。実習の画面ではエラーになると名前の入力欄にカーソルを移しています。空白だけの名前を送信し、マウスを使わずに修正してみましょう。入力欄でEnterキーを押すと送信できます。
          </p>
          <p>
            画面を読み上げて使う人やマウスを使わない人も、同じ内容を読み、同じ操作ができることをアクセシビリティと呼びます。確認する項目はW3Cの「WCAG」というガイドラインにまとめられています。入力欄に <code>label</code>{' '}
            を付ける、エラーを色だけで示さない、キーボードだけで操作できるようにする、という3つは、フォームを作るたびに確認してください。
          </p>
          <Sample
            path="views/desk/reservations/new.html.erb"
            caption="入力画面のビューです。入力欄にカーソルを移す処理は実習だけに入れています。"
          />
          <p>
            <code>form_with</code> は第8章で見たフォームのHTMLを作るメソッドです。<code>url:</code>{' '}
            には送信先のパスを書きます。ブロックの変数 <code>form</code> から <code>label</code>、<code>text_field</code>、
            <code>submit</code> を呼び出すと、ラベル、入力欄、送信ボタンが作られます。
          </p>
          <p>
            <code>scope: :reservation</code> を指定すると、入力欄の <code>name</code> 属性が{' '}
            <code>reservation[name]</code> の形になります。<code>value</code> には <code>@reservation</code>{' '}
            に残っている値を渡しています。<code>local: true</code>{' '}
            は通常のフォームとして送信する指定です。Rails 6.1からの標準の設定では、書かなくても同じ動作になります。
          </p>
          <p>
            <code>{'<% if ... %>'}</code> のように <code>=</code>{' '}
            を付けずに書くと、Rubyのコードは実行されますが、結果は出力されません。
            <code>@reservation.errors[:name]</code> は、名前についての入力エラーの一覧です。<code>any?</code>{' '}
            は一覧に1件でもあれば <code>true</code>{' '}
            を返すので、名前が原因で保存できなかったときだけ、<code>{'<% end %>'}</code> までのエラーメッセージが表示されます。
          </p>
          <p>
            <code>aria:</code> に書いた2つの値は <code>aria-describedby</code> と <code>aria-invalid</code>{' '}
            の属性になります。<code>aria-invalid</code> は入力に誤りがあることを伝える属性です。
          </p>
          <Decision
            label="入力エラーの返し方"
            hint="スポーツ教室の入会フォームには、入力欄が8項目あります。電話番号の桁数が足りなかったとき、どの画面を返しますか。"
            options={[
              [
                '入力画面にリダイレクトし、エラーメッセージを表示する',
                'リダイレクトすると新しいリクエストになるので、入力した値は引き継がれません。8項目をすべて入力し直すことになります。',
                false,
              ],
              [
                '入力した値を残した入力画面に、電話番号のエラーを表示する',
                '直す項目が分かり、電話番号だけを直して再送信できます。ほかの7項目を入力し直す必要もありません。',
                true,
              ],
              [
                'エラーの画面を表示し、ブラウザの「戻る」で入力画面に戻ってもらう',
                '戻ったときに入力した値が残るかどうかは、ブラウザや画面の作り方によって変わります。戻った画面ではどの項目を直すのかも分かりません。',
                false,
              ],
            ]}
          />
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
      <Panel shared>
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
      </Panel>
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
            を続けると、予約番号の小さい順に並びます。実習に表示される <code>order(id: :asc)</code>{' '}
            も同じ意味です。「古い順」を押すと <code>order(id: :desc)</code> に変わり、予約番号の大きい順に並びます。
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
            <code>reservation</code> という変数で、表示する1人分の予約を参照できます。<code>render partial:</code> には{' '}
            <code>app/views</code> からのパスを書きます。このときも <code>_</code>{' '}
            と拡張子は付けません。この名簿にメモは表示しません。
          </p>
        </>
        <>
          <h2>別のイベントの予約が含まれないことを確認する</h2>
          <p>
            実習とは別に、RailsとMySQLで実行した記録です。前のテストでも予約を作成したため、予約番号は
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
          <Decision
            label="テストに使うデータ"
            hint="学習塾のアプリに、クラスごとの生徒の一覧を作りました。別のクラスの生徒が表示されないことをテストします。どのデータを用意しますか。"
            options={[
              [
                '一覧を開くクラスに1人、別のクラスに100人',
                '間違いは見つけられますが、別のクラスの生徒が1人いれば同じことを確認できます。データを増やすと、テストに時間がかかります。',
                false,
              ],
              [
                '一覧を開くクラスに生徒を2人',
                'クラスで絞り込むのを忘れても、2人が表示されてテストは成功します。表示されてはいけない生徒がいないと、間違いを見つけられません。',
                false,
              ],
              [
                '一覧を開くクラスに1人、別のクラスに1人',
                '表示される生徒と表示されない生徒の両方を確認できます。絞り込みを忘れると、別のクラスの生徒が表示されてテストが失敗します。',
                true,
              ],
            ]}
          />
          <h3>主催者への報告</h3>
          <blockquote>
            電話で受け付けた予約を1件登録し、予約番号を使って名簿で確認できました。名前が空欄のときは、メモを残したまま修正できます。別のイベントの参加者が名簿に混ざらないことも確認しました。
          </blockquote>
          <p>
            報告を読んだ主催者から「募集ページの終了時刻が間違っています。自分で直せるようにしてほしい」と返信が来ました。イベントを編集する画面はまだありません。次の章で、主催者がイベントを作成し、編集する画面を作ります。
          </p>
        </>
      </Reading>
    </>
  )
}
