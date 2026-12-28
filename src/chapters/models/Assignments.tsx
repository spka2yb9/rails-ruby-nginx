import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, Shell, extractRegion } from '../../components/code'
import { ErDiagram } from '../../components/ErDiagram'
import { Decision, Rows } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import { assignmentData } from '../../labs/models/assignments'
import { mismatch, orphan } from '../../labs/idLimit'
import {
  DesignLab,
  EditLab,
  KeepingLab,
  OverlapLab,
  RemovalLab,
  type DesignView,
  type EditView,
  type KeepingView,
  type OverlapView,
  type RemovalView,
} from './AssignmentsLab'
import migration from '../../../examples/guide_assignments/create_guides.rb?raw'
import designs from '../../../examples/guide_assignments/designs.rb?raw'
import models from '../../../examples/guide_assignments/models.rb?raw'
import dependents from '../../../examples/guide_assignments/dependents.rb?raw'
import overlap from '../../../examples/guide_assignments/overlap_check.rb?raw'
import retiring from '../../../examples/guide_assignments/retiring.rb?raw'
import mermaid from '../../../examples/guide_assignments/tables.md?raw'

const { counts, guides_sql, schema } = assignmentData
const lines = (sql: string) => sql.replace(/ (?=FROM|INNER|WHERE|ORDER)/g, '\n')

export function Assignments({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [design, setDesign] = useState<DesignView>({ design: 'one', request: 'three' })
  const [edit, setEdit] = useState<EditView>({ edit: 'blank', writing: 'ids' })
  const [removal, setRemoval] = useState<RemovalView>({ dependent: 'none', key: 'restrict', method: 'destroy' })
  const [overlap_, setOverlap] = useState<OverlapView>({ association: 'key', operation: 'move' })
  const [keeping, setKeeping] = useState<KeepingView>({ keeping: 'removed', screen: 'past' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <DesignLab view={design} select={setDesign} />
        ) : tab === 1 ? (
          <EditLab view={edit} select={setEdit} />
        ) : tab === 2 ? (
          <RemovalLab view={removal} select={setRemoval} />
        ) : tab === 3 ? (
          <OverlapLab view={overlap_} select={setOverlap} />
        ) : (
          <KeepingLab view={keeping} select={setKeeping} />
        )}
      </Panel>
      <Reading id="43" tab={tab}>
        <>
          <h2>イベントの担当者を、どのテーブルに保存するか</h2>
          <p>
            夜の天体観測会（イベントID 7）には、3人の解説員が来ることになりました。主催者からは「募集ページに解説員の名前を載せたい。三浦さんには、写真教室（イベントID
            8）もお願いしています」と連絡がありました。
          </p>
          <p>
            解説員は当日に星の説明や望遠鏡の操作を担当する人で、このアプリにはログインしません。名前、専門、メールアドレスを保存する{' '}
            <code>guides</code>{' '}
            テーブルを追加しました。残っているのは「どのイベントを誰が担当するか」を保存する場所です。
          </p>
          {show('events に guide_id を追加する', () => setDesign({ design: 'one', request: 'three' }))}
          <p>
            変更が一番少ないのは、<code>events</code> に <code>guide_id</code>{' '}
            を1つ追加する方法です。ところが、1つのカラムに保存できるIDは1つだけです。2人目、3人目と保存するたびに前の人のIDが上書きされ、残ったのは三浦さんだけでした。
          </p>
          <h3>人数分のカラムを用意する</h3>
          <p>
            <code>guide1_id</code> から <code>guide3_id</code> までの3つに増やすと、3人を保存できます。次に、4人目を加えます。
          </p>
          {show('3つのカラムで、4人目を加える', () => setDesign({ design: 'three', request: 'fourth' }))}
          <p>
            保存するカラムがないので、例外が発生しました。人数が増えるたびに、マイグレーションと画面の両方を変更することになります。三浦さんが担当するイベントを探すときも、3つのカラムを1つずつ調べます。
          </p>
          <CodeBlock
            title="三浦さん（guide_id が3）の担当を探すSQL"
            lang="sql"
            code={'SELECT * FROM events\nWHERE guide1_id = 3 OR guide2_id = 3 OR guide3_id = 3;'}
          />
          <h3>予約と同じように event_id を持たせる</h3>
          <p>
            予約では <code>reservations</code> の <code>event_id</code> にイベントIDを保存し、<code>has_many :reservations</code>{' '}
            で何件でも関連付けられました。<code>guides</code> に <code>event_id</code> を追加しても、人数の上限はなくなります。
          </p>
          {show('guides に event_id を追加し、写真教室にも割り当てる', () => setDesign({ design: 'back', request: 'both' }))}
          <p>
            三浦さんを写真教室に割り当てると、天体観測会の募集ページから名前が消えました。三浦さんの行にある <code>event_id</code>{' '}
            が7から8に変わったからです。1件の予約が属するイベントは1つですが、1人の解説員は複数のイベントを担当します。
          </p>
          <h3>組み合わせを1行ずつ保存する</h3>
          <p>
            イベントに複数の解説員がいて、解説員にも複数の担当イベントがあります。どちらのテーブルに <code>_id</code>{' '}
            のカラムを足しても、もう一方の「複数」を保存できません。そこで、イベントと解説員の組み合わせを、別のテーブルに1行ずつ保存します。
          </p>
          {show('guide_assignments に組み合わせを保存する', () => setDesign({ design: 'join', request: 'both' }))}
          <p>
            天体観測会の3行に、写真教室の1行が加わりました。前からある行は変わりません。このように、2つのテーブルの行の組み合わせを保存するテーブルを中間テーブルと呼びます。イベントと解説員のように、どちらから見ても相手が複数いる関係は多対多です。
          </p>
          <CodeBlock
            title="db/migrate/20270412090000_create_guide_assignments.rb"
            lang="rb"
            code={extractRegion(migration, 'migration')}
          />
          <p>
            <code>role</code> には進行役（<code>lead</code>）か補助（<code>assistant</code>）を、<code>position</code>{' '}
            には募集ページに表示する順番を保存します。同じ解説員でも、天体観測会では補助、写真教室では進行役ということがあります。組み合わせごとに値が違うので、
            <code>events</code> や <code>guides</code> には保存できません。
          </p>
          <p>
            <code>event_id</code>{' '}
            の検索には、最後の行で作る2つのカラムのユニークインデックスを使えます（第38章）。そのため <code>index: false</code>{' '}
            を付け、<code>event_id</code> だけのインデックスは作りません。モデルは次のように書きます。
          </p>
          <CodeBlock title="app/models/ の3つのモデル" lang="rb" code={extractRegion(designs, 'join')} />
          <p>
            <code>has_many :guides, through: :guide_assignments</code>{' '}
            は中間テーブルを経由して解説員を取得する関連付けです。<code>event.guides</code> を読み込むと、2つのテーブルを結合する次のSQLが発行されます。
          </p>
          <CodeBlock title="event.guides が発行するSQL" lang="sql" code={lines(guides_sql)} />
          <Hint>
            Railsには中間テーブルのモデルを書かない <code>has_and_belongs_to_many</code>{' '}
            もあり、保存するのが2つのIDだけなら使えます。役割や順番のカラム、バリデーション、コールバックが必要になったら、
            <code>has_many :through</code>{' '}
            に書き換えることになります。中間テーブルには後からカラムが増えやすいので、ふだんは最初からモデルを作ります。
          </Hint>
          <h3>両方の側から件数を数える</h3>
          <p>
            保存する場所に迷ったら、「1つのイベントに何人か」と「1人につきイベントはいくつか」の両方を主催者に確認します。
          </p>
          <Rows
            label="関係と、IDを保存する場所"
            columns={['関係', '両方の側から見た数', 'IDを保存する場所']}
            rows={[
              ['イベントと主催者', 'イベントに主催者は1人。主催者のイベントは複数', 'events.organizer_id'],
              ['イベントと予約', 'イベントの予約は複数。予約のイベントは1つ', 'reservations.event_id'],
              ['イベントと解説員', 'イベントの解説員は複数。解説員のイベントも複数', '中間テーブル'],
            ]}
          />
          <h3>テーブルの関係をER図にする</h3>
          <p>
            増えたテーブルとほかのテーブルの関係を図にして、プルリクエストの説明に載せました。この図をER図（Entity
            Relationship Diagram）と呼びます。カラムは関係の説明に使うものだけを書いています。
          </p>
          <ErDiagram
            label="accountsの1行に、eventsとreservationsが0行以上対応する。eventsの1行に、reservationsとguide_assignmentsが0行以上対応する。guidesの1行に、guide_assignmentsが0行以上対応する。"
            height={335}
            tables={[
              { name: 'accounts', columns: ['id PK', 'name'], x: 0, y: 0, width: 190 },
              { name: 'events', columns: ['id PK', 'organizer_id FK', 'title'], x: 267, y: 0, width: 190 },
              { name: 'guides', columns: ['id PK', 'name'], x: 534, y: 0, width: 190 },
              { name: 'reservations', columns: ['id PK', 'account_id FK', 'event_id FK', 'status'], x: 60, y: 190, width: 270 },
              {
                name: 'guide_assignments',
                columns: ['id PK', 'event_id FK', 'guide_id FK', 'role', 'position'],
                x: 394,
                y: 190,
                width: 270,
              },
            ]}
            relations={[
              [190, 40, 267, 40],
              [95, 82, 95, 190],
              [300, 103, 300, 190],
              [424, 103, 424, 190],
              [629, 82, 629, 190],
            ]}
          />
          <p>
            四角がテーブルで、<code>PK</code> は主キー、<code>FK</code>{' '}
            は外部キーのカラムです。線の端の記号はもう一方の1行に対応する行の数を表します。線を横切る2本の短い線は必ず1行、丸と3本に分かれた線は0行以上です。
            <code>events</code> と <code>reservations</code>{' '}
            の線からは、予約のイベントは必ず1つで、イベントの予約は0件のことも複数のこともあると分かります。
          </p>
          <p>
            多対多の関係は中間テーブルに向かう2本の線になります。<code>events</code> と <code>guides</code>{' '}
            を直接つなぐ線はありません。
          </p>
          <p>
            GitHubではプルリクエストの説明やREADMEに次のように書くと図として表示されます。この書き方をMermaidと呼びます。
          </p>
          <CodeBlock title="プルリクエストの説明に書いたER図" lang="txt" code={mermaid.trimEnd()} />
          <p>
            <code>erDiagram</code>{' '}
            はER図を書くという指定です。続く行に、2つのテーブルの名前と線の両端の記号を、線1本につき1行で書きます。
            <code>||</code> が2本の短い線、<code>{'o{'}</code> が丸と3本に分かれた線です。<code>:</code>{' '}
            の後は線に付ける説明で、省略できません。カラムも表示するときは、<code>{'guides { }'}</code> の括弧の中に{' '}
            <code>bigint id PK</code> のように型、名前、キーの種類を書きます。
          </p>
          <p>文字で書いてあるので、テーブルを変えたPRで図も直し、差分をレビューできます。</p>
          <Decision
            label="荷物の集荷元と届け先"
            hint="運送会社の荷物には集荷する倉庫と届ける倉庫が必ず1つずつあります。荷物と倉庫の関係を、どのように保存しますか。"
            options={[
              [
                '荷物と倉庫の中間テーブルを作る',
                '倉庫が1つもない荷物や、届け先が2つある荷物も保存できてしまいます。途中で何か所も経由するようになったら、順番のカラムを持つ中間テーブルにします。',
                false,
              ],
              [
                'shipments に origin_id と destination_id を追加する',
                '数と役割が決まっているので、2つのカラムで表せます。どちらも NOT NULL にすれば、届け先のない荷物は保存できません。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>入力エラーになったのに、解説員が替わった</h2>
          <p>
            主催者がイベントの編集画面で、三浦さんのチェックを外して藤田さんを選びました。イベント名も直すつもりで、空欄にしたまま「保存」を押しています。画面には入力エラーが出ました。ところが募集ページを見ると、解説員だけが替わっています。
          </p>
          <p>
            <code>guide_ids</code> は <code>has_many :guides</code>{' '}
            を書くと使えるようになるメソッドで、割り当てた解説員のIDを配列で読み書きします。編集画面の処理では <code>assign_attributes</code>{' '}
            でイベント名と <code>guide_ids</code> を代入し、その後に <code>save</code> を呼んでいました。
          </p>
          {show('イベント名を空にして、代入してから save する', () => setEdit({ edit: 'blank', writing: 'ids' }))}
          <p>
            「最初から」を押して、SQLを1つずつ進めてください。三浦さんの行の <code>DELETE</code> と藤田さんの行の <code>INSERT</code>{' '}
            が、最初の <code>COMMIT</code> で保存されています。<code>save</code>{' '}
            が始めた2つ目のトランザクションは、イベント名のバリデーションに失敗して <code>ROLLBACK</code>{' '}
            になりました。コミットした解説員の変更はもう戻りません。
          </p>
          <h3>関連付けへの代入は save を待たない</h3>
          <p>
            イベント名のようなカラムに代入しても、<code>save</code>{' '}
            するまでテーブルは変わりません。保存済みのイベントに対する <code>guide_ids=</code>、<code>guides=</code>、
            <code>{'guides <<'}</code> は違います。呼び出した時点で、中間テーブルの行を追加したり削除したりします。
          </p>
          {show('同じ値を update に渡す', () => setEdit({ edit: 'blank', writing: 'update' }))}
          <p>
            <code>update</code> は代入と保存を1つのトランザクションで実行します。<code>DELETE</code> と <code>INSERT</code>{' '}
            が先に実行されるのは同じですが、イベント名のバリデーションに失敗して <code>ROLLBACK</code> になり、3人の行が元に戻りました。
          </p>
          <p>
            コントローラーでは <code>{'params.expect(event: [:title, guide_ids: []])'}</code> で受け取った値を、そのまま{' '}
            <code>update</code> に渡します。<code>guide_ids: []</code> はIDの配列を受け取るための書き方です。
          </p>
          <h3>役割と順番は、中間テーブルのモデルで保存する</h3>
          <p>募集ページでは進行役から順に名前を並べます。並び順はイベントのモデルに書いてあります。</p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(models, 'event')} />
          <p>
            <code>{'-> { order(:position) }'}</code>{' '}
            は関連付けで取得する行に条件や並び順を付ける書き方です。中間テーブルを経由する <code>event.guides</code>{' '}
            にも同じ並び順が使われます。イベント名を正しく入力し、藤田さんを4人目に加えます。
          </p>
          {show('update で藤田さんを追加する', () => setEdit({ edit: 'add', writing: 'update' }))}
          <p>
            保存はできましたが、藤田さんが募集ページの先頭に表示されました。<code>guide_ids</code>{' '}
            で渡せるのは解説員のIDだけです。<code>role</code> と <code>position</code>{' '}
            にはデフォルト値が入り、順番は0になっています。前からいる3人の行は変わりません。
          </p>
          {show('guide_assignments に、役割と順番を付けて追加する', () => setEdit({ edit: 'add', writing: 'rows' }))}
          <p>
            <code>event.guide_assignments.create!</code>{' '}
            には役割と順番も渡せます。イベントの更新と合わせて、すべて成功したときだけ保存するように <code>transaction</code>{' '}
            でまとめました。人を替えるときは「三浦さんを藤田さんに替える」のコードのように、外す人の行を削除してから追加します。
          </p>
          <Hint>
            選んだIDを保存するだけなら <code>update</code> に <code>guide_ids</code>{' '}
            を渡します。役割や順番も画面で決めるなら、中間テーブルのモデルを操作します。
          </Hint>
          <h3>同じ人を2回割り当てない</h3>
          <p>
            2人の担当者が同時に西川さんを追加すると、同じ組み合わせの行が2つできることがあります。ユニークインデックスを外して試すと、募集ページには「
            {assignmentData.twice.none.join('、')}」と表示されました。
          </p>
          <p>
            マイグレーションの <code>t.index [:event_id, :guide_id], unique: true</code>{' '}
            はこれを防ぐためのユニークインデックスです。もう一度追加しようとすると、第38章と同じ{' '}
            <code>ActiveRecord::RecordNotUnique</code> が発生します。
          </p>
          <Decision
            label="確認画面を開いただけでカテゴリーが変わった"
            hint="通販の商品編集で、確認画面を開いただけなのに、公開中の商品のカテゴリーが変わりました。確認画面のアクションで、何を探しますか。"
            options={[
              [
                'save や update を呼んでいる行',
                'この行がなくても、カテゴリーは変わることがあります。関連付けへの代入は save を呼ばなくても保存されるからです。',
                false,
              ],
              [
                'category_ids や categories に代入している行',
                '代入した時点で中間テーブルの行が変わり、公開中のページにも反映されます。確認画面では代入せず、選ばれたIDのカテゴリーを検索して表示します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>下書きのイベントを削除できない</h2>
          <p>
            担当者が「秋の星を見る会」の下書きを間違えて2つ作り、片方（イベントID 10）を削除しようとしました。予約はまだ1件もないのに、
            <code>event.destroy</code> で例外が発生します。
          </p>
          {show('dependent を書かずに削除する', () =>
            setRemoval({ dependent: 'none', key: 'restrict', method: 'destroy' }),
          )}
          <p>
            <code>ActiveRecord::InvalidForeignKey</code>{' '}
            は外部キー制約に反する変更をMySQLが拒否したときの例外です。下書きには解説員を3人割り当てていたので、
            <code>guide_assignments</code> にイベントID 10の行が3つあります。
          </p>
          <p>
            イベントがなくなれば、担当の行にも意味がありません。イベントと一緒に削除するように、<code>has_many</code> に{' '}
            <code>dependent</code> を指定します。
          </p>
          {show('dependent: :destroy を指定する', () =>
            setRemoval({ dependent: 'destroy', key: 'restrict', method: 'destroy' }),
          )}
          <p>
            担当の行を読み込み、1件ずつ削除してから、最後にイベントを削除しています。<code>guide_notices</code>{' '}
            に3件の行が追加されたのは、担当のモデルに次のコールバックを書いてあるからです。
          </p>
          <CodeBlock title="app/models/guide_assignment.rb（一部）" lang="rb" code={extractRegion(dependents, 'notice')} />
          <p>
            <code>after_destroy</code>{' '}
            は行を削除した後に実行されるコールバックです。担当がなくなった解説員に連絡するための行を作ります。
          </p>
          <h3>まとめて削除すると、コールバックは実行されない</h3>
          <p>担当の行が多いときは、1つのSQLでまとめて削除する設定も使えます。</p>
          {show('dependent: :delete_all に変える', () =>
            setRemoval({ dependent: 'delete_all', key: 'restrict', method: 'destroy' }),
          )}
          <p>
            <code>:delete_all</code> は3行を1つの <code>DELETE</code> で削除します。第41章の <code>update_all</code>{' '}
            と同じようにモデルのオブジェクトを作らないので、コールバックは実行されません。3人への連絡は作られず、解説員はその日の予定を空けたままになります。
          </p>
          <p>外部キー制約の設定を変えて、MySQLに削除させる方法もあります。</p>
          {show('on_delete: :cascade にして、event.delete で削除する', () =>
            setRemoval({ dependent: 'none', key: 'cascade', method: 'delete' }),
          )}
          <p>
            <code>on_delete: :cascade</code>{' '}
            を付けた外部キー制約では、イベントの行を削除すると、MySQLが担当の行も削除します。Railsが発行したSQLはイベントの{' '}
            <code>DELETE</code> だけで、担当の行を削除したことはRailsのログに残りません。<code>event.delete</code> は{' '}
            <code>dependent</code> とコールバックを実行せずに行を削除するメソッドです。
          </p>
          <p>担当の行の数を変えて、イベントを1件削除したときに発行された <code>DELETE</code> の数を比べました。</p>
          <Rows
            label="発行された DELETE の数"
            columns={['設定', '担当が3人', '担当が300人', 'コールバック']}
            rows={[
              ['dependent: :destroy', `${counts.destroy['3']}回`, `${counts.destroy['300']}回`, '実行される'],
              ['dependent: :delete_all', `${counts.delete_all['3']}回`, `${counts.delete_all['300']}回`, '実行されない'],
              ['on_delete: :cascade', `${counts.none['3']}回`, `${counts.none['300']}回`, '実行されない'],
            ]}
          />
          <p>
            <code>:destroy</code> はすべての <code>DELETE</code>{' '}
            を1つのトランザクションで実行します。件数が多いほど時間がかかり、削除した行のロックも長く続きます。
          </p>
          <Hint>
            子の行を第55章のバックグラウンドジョブで削除する <code>dependent: :destroy_async</code>{' '}
            もあります。親の行のほうが先に削除されるので、外部キー制約のあるテーブルでは使えません。
          </Hint>
          <h3>外部キー制約がないと、行だけが残る</h3>
          <p>
            古いアプリには外部キー制約のないテーブルもあります。同じ下書きを <code>event.delete</code> で削除してみます。
          </p>
          {show('外部キー制約をなくし、event.delete で削除する', () =>
            setRemoval({ dependent: 'none', key: 'none', method: 'delete' }),
          )}
          <p>
            エラーにはなりませんが、存在しないイベントID 10を指す行が3つ残りました。西川さんの担当を一覧にする画面では、
            <code>assignment.event</code> が <code>nil</code> になり、<code>undefined method 'title' for nil</code>{' '}
            という例外が発生します。外部キー制約があれば、イベントの削除がエラーになるか、担当の行も一緒に削除されるので、この状態にはなりません。
          </p>
          <h3>古いテーブルに外部キー制約を追加する</h3>
          <p>
            外部キー制約は後からでも追加できます。別の古いアプリで、写真のテーブル <code>photos</code> に{' '}
            <code>add_foreign_key :photos, :events</code> を実行すると、最初はエラーになりました。
          </p>
          <Shell lang="txt" title="外部キー制約を追加したときのエラー（途中で改行した）" code={orphan} />
          <p>
            削除したイベントを指す写真が残っていたからです。関連する行がないレコードは <code>Photo.where.missing(:event)</code>{' '}
            で探せます。使っていない写真だと確かめて削除すると、外部キー制約を追加できました。追加が終わるまで、<code>photos</code>{' '}
            への書き込みは待たされます。行の多いテーブルを本番環境で変更する方法は第70章と第83章で扱います。
          </p>
          <p>古いテーブルを参照する新しいテーブルを作るときにも、エラーになることがあります。</p>
          <Shell lang="txt" title="割り当てのテーブルを作ったときのエラー（途中で改行した）" code={mismatch} />
          <p>
            Rails 5.0までのマイグレーションで作った <code>id</code> は4バイトの <code>int</code>、今の <code>t.references</code>{' '}
            が作るカラムは8バイトの <code>bigint</code>{' '}
            です。外部キーと参照先は同じ型でなければならないので、次のように型を指定します。
          </p>
          <CodeBlock title="参照先と同じ型にする" lang="rb" code="t.references :event, type: :integer, null: false, foreign_key: true" />
          <Hint>
            すでにあるテーブルに <code>add_reference :photos, :guide, foreign_key: true</code>{' '}
            のようにカラムを追加し、外部キー制約だけがエラーになった場合は、追加したカラムとインデックスが残っています。まだ値の入っていないカラムなので、Railsコンソールで{' '}
            <code>ActiveRecord::Base.connection.remove_reference(:photos, :guide)</code>{' '}
            を実行して削除してから、もう一度マイグレーションを実行します。
          </Hint>
          <h3>行の意味で選ぶ</h3>
          <p>外部キー制約は付けたままにし、親を削除したときに子の行をどうするかを、行の意味で決めます。</p>
          <Rows
            label="dependent の選び方"
            columns={['子の行', '設定', '例']}
            rows={[
              ['親がなければ意味がない', ':destroy。件数が多く、コールバックもないなら :delete_all', '解説員の割り当て'],
              ['残しておく記録', ':restrict_with_error。残っていれば destroy が false を返す', '予約'],
              ['親がなくても意味がある', ':nullify。外部キーのカラムを NULL に変える', '担当者がいなくなった作業'],
            ]}
          />
          <p>
            実習で <code>:nullify</code> を選び、<code>event.destroy</code> で削除すると例外になります。<code>event_id</code> は{' '}
            <code>NULL</code> を許可していないからです。イベントのない割り当てには意味がないので、このテーブルでは使いません。
          </p>
          <h3>削除する前に、残る行を調べる</h3>
          <p>
            既存のアプリで親の行を削除するときは、先に外部キー制約の設定を調べます。<code>db/schema.rb</code>{' '}
            にはすべてのテーブルの外部キー制約が書かれています。
          </p>
          <Shell title="外部キー制約を調べる" code={'grep "guide_assignments" db/schema.rb\nbin/rails console --sandbox'} />
          <Shell title="db/schema.rb の該当する行（cascade を付けた場合）" lang="txt" code={schema[0]} />
          <p>
            次に、開発環境のコンソールで <code>Event.find(10).destroy</code>{' '}
            を実行し、発行されたSQLを読みます。<code>--sandbox</code>{' '}
            を付けると、コンソールを終了したときに変更がロールバックされます。
          </p>
          <Decision
            label="図書館の会員を削除する"
            hint="図書館のシステムに、退会した会員を削除する機能を作ります。会員には返却済みの記録と貸し出し中の記録があります。has_many :loans に何を指定しますか。"
            options={[
              [
                'dependent: :restrict_with_error',
                '貸し出しの記録がある会員は削除できず、理由を画面に表示できます。返却済みの記録だけが残っている会員は、記録を残す期間を決めてから別の処理で扱います。',
                true,
              ],
              [
                'dependent: :destroy',
                '貸し出し中の記録も消え、誰が本を持っているか分からなくなります。過去の貸し出しの統計も変わります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>日程を変えたら、三浦さんの担当が重なった</h2>
          <p>
            天気が崩れそうなので、主催者は天体観測会を翌日の8月22日19時に延期しました。保存はできましたが、三浦さんは同じ日の18時から20時まで「星図を読む会」（イベントID
            9）を担当しています。担当が重なる日程は、バリデーションでエラーにするはずでした。
          </p>
          <CodeBlock title="app/models/event.rb（一部）" lang="rb" code={extractRegion(overlap, 'event')} />
          <CodeBlock title="app/models/guide_assignment.rb（一部）" lang="rb" code={extractRegion(overlap, 'assignment')} />
          <p>
            <code>validate</code> にブロックを渡すと、自分で決めた条件を保存の前に確認できます。<code>errors.add</code>{' '}
            でエラーを追加すると保存されません。<code>:base</code>{' '}
            は特定のカラムではなくイベント全体のエラーという意味です。<code>overlapping?</code>{' '}
            は、その解説員の別のイベントに、時間が重なるものがあるかを調べます。第34章の期間と同じように、相手が自分の終了より前に始まり、自分の開始より後に終わるなら、2つの時間は重なっています。
          </p>
          {show('foreign_key を付けた has_many で、日程を変更する', () =>
            setOverlap({ association: 'key', operation: 'move' }),
          )}
          <p>
            原因は、担当者が <code>has_many</code> に書き足した <code>foreign_key: :event_id</code> です。<code>event</code>{' '}
            の開始時刻は8月22日に変わりましたが、<code>overlapping?</code>{' '}
            が調べたイベントはテーブルから読み直した別のオブジェクトでした。開始時刻は変更前の21日のままなので、担当は重なっていないと判定されました。
          </p>
          <h3>Railsは逆向きの関連付けを探す</h3>
          <p>
            書き足した指定を外して、同じ日程に変更します。
          </p>
          {show('foreign_key の指定を外す', () => setOverlap({ association: 'plain', operation: 'move' }))}
          <p>
            <code>has_many :guide_assignments</code> とだけ書くと、Railsは <code>GuideAssignment</code> の{' '}
            <code>belongs_to :event</code> を、逆向きの関連付けとして自動で見つけます。<code>event.guide_assignments</code>{' '}
            で読み込んだ割り当ての <code>event</code> には、元のオブジェクトがそのまま入ります。変更した日程で調べたので、保存する前にエラーになりました。
          </p>
          <p>
            <code>foreign_key</code> を書くと、Railsは逆向きの関連付けを自動では探しません。<code>event_id</code>{' '}
            は関連付けの名前から決まるデフォルトの名前なので、この指定は不要です。別の名前のカラムを使うときは、<code>inverse_of</code>{' '}
            で逆向きの関連付けの名前も書きます。
          </p>
          {show('inverse_of も指定する', () => setOverlap({ association: 'inverse', operation: 'move' }))}
          <h3>一覧と新規作成の結果も変わる</h3>
          <p>別のオブジェクトになると、ほかの画面でも困ることが起きます。まず、担当ごとにイベント名を表示する一覧です。</p>
          {show('foreign_key を付けたまま、担当の一覧を表示する', () =>
            setOverlap({ association: 'key', operation: 'list' }),
          )}
          <p>
            割り当ての行ごとに、同じイベントを読み直しています。3人の一覧に、SQLを4回発行しました。指定を外せば1回で済みます。
          </p>
          {show('foreign_key を付けたまま、新しいイベントを作成する', () =>
            setOverlap({ association: 'key', operation: 'create' }),
          )}
          <p>
            <code>build</code>{' '}
            で割り当てを作った時点では、イベントの行がまだテーブルにありません。読み直すこともできないので、<code>assignment.event</code>{' '}
            は <code>nil</code> になりました。親と子をまとめて保存する画面は、第45章で作ります。
          </p>
          <h3>逆向きの関連付けをコンソールで調べる</h3>
          <p>
            第29章で使ったリフレクションから、Railsが見つけた逆向きの関連付けを調べられます。<code>nil</code>{' '}
            が返ったら、見つかっていません。
          </p>
          <CodeBlock
            title="Event の逆向きの関連付けを調べる"
            lang="rb"
            code={'Event.reflect_on_association(:guide_assignments).inverse_of&.name\n# 指定なし => :event\n# foreign_key を付けたとき => nil'}
          />
          <p>
            <code>belongs_to</code> の側に <code>{'-> { … }'}</code>{' '}
            で条件を付けた場合も、自動では見つかりません。変更したはずの値が関連付けの先から読めないときや、子の行ごとに親を読み直しているときに調べます。
          </p>
        </>
        <>
          <h2>活動を終えた解説員を削除してよいか</h2>
          <p>
            <code>guide_assignments</code>{' '}
            には昨年の天体観測会（イベントID 3）を担当した石川さんと岡田さんも登録してあります。その石川さんから「4月いっぱいで活動を終えます」と連絡がありました。解説員を選ぶ画面にはもう石川さんを表示しません。一方、昨年の天体観測会の画面では、担当した人として名前を残しておきます。
          </p>
          {show('解説員の行を削除する', () => setKeeping({ keeping: 'removed', screen: 'past' }))}
          <p>
            <code>dependent: :destroy</code>{' '}
            を指定して石川さんを削除すると、昨年の割り当ても消えました。昨年の画面に表示されるのは岡田さんだけです。過去の記録が参照している行を削除すると、記録の内容まで変わります。
          </p>
          <h3>deleted_at に日時を入れ、検索から除く</h3>
          <p>
            行を残し、削除したことをカラムに記録する方法を論理削除と呼びます。<code>DELETE</code>{' '}
            で行を消すことは、区別するときに物理削除と呼びます。よく見かけるのは、次の書き方です。
          </p>
          <CodeBlock title="app/models/guide.rb" lang="rb" code={extractRegion(retiring, 'hidden') + '\nend'} />
          <p>
            <code>default_scope</code> はこのモデルのすべての検索に同じ条件を付けます。
          </p>
          {show('deleted_at と default_scope で残す', () => setKeeping({ keeping: 'hidden', screen: 'past' }))}
          <p>
            行は残っているのに、昨年の画面は物理削除と同じ結果になりました。<code>event.guides</code> のSQLにも{' '}
            <code>guides.deleted_at IS NULL</code>{' '}
            が付いたからです。割り当ての行から解説員を取得する画面では <code>assignment.guide</code> が <code>nil</code>{' '}
            になり、名前を表示するところで例外が発生しました。
          </p>
          {show('同じメールアドレスで、もう一度登録する', () => setKeeping({ keeping: 'hidden', screen: 'again' }))}
          <p>
            石川さんが活動を再開することになり、担当者が登録し直すと「登録済み」のエラーになります。<code>uniqueness</code>{' '}
            のバリデーションは <code>default_scope</code>{' '}
            の条件を付けずに検索し、ユニークインデックスも論理削除した行を区別しません。検索しても石川さんは見つからないので、担当者にはエラーの理由が分かりません。
          </p>
          <h3>状態として記録し、必要な画面だけで絞り込む</h3>
          <p>
            記録したいのは「削除した」ことではなく「活動を終えた」ことです。最後の日を <code>retired_on</code>{' '}
            に保存し、名前を付けたスコープを用意します。
          </p>
          <CodeBlock
            title="app/models/guide.rb"
            lang="rb"
            code={'class Guide < ApplicationRecord\n  ' + extractRegion(retiring, 'retired') + '\nend'}
          />
          {show('retired_on とスコープで残す', () => setKeeping({ keeping: 'retired', screen: 'past' }))}
          <p>
            <code>Guide.active</code>{' '}
            を使うのは、解説員を選ぶ画面だけです。昨年の画面や検索には条件を付けないので、石川さんも表示されます。登録済みのエラーになっても、検索して{' '}
            <code>retired_on</code> を <code>NULL</code> に戻せば、同じ行で活動を再開できます。
          </p>
          <p>
            この方法でも、<code>active</code>{' '}
            を書き忘れた画面には活動を終えた人が表示されます。ただ、条件はその画面のコードに書くので抜けている場所を見つけやすく、過去の記録の表示は変わりません。
          </p>
          <h3>何のために残すかで選ぶ</h3>
          <p>「念のため論理削除にする」と決める前に、残す目的を確認します。</p>
          <Rows
            label="残す目的と方法"
            columns={['目的', '方法']}
            rows={[
              ['過去の記録に名前を表示する', '状態のカラムを追加し、選ぶ画面だけで絞り込む'],
              ['間違えた削除を元に戻す', 'deleted_at を記録し、復元する画面を作る。期限を決めて物理削除する'],
              ['誰がいつ変えたかを調べる', '変更の履歴を別のテーブルに保存する（第17章の監査ログ）'],
              ['個人情報を残さない', '行を物理削除するか、名前と連絡先を消す（第17章）'],
            ]}
          />
          <p>
            中間テーブルの行は、担当を外した記録が必要なければ物理削除します。論理削除で残すと、<code>[:event_id, :guide_id]</code>{' '}
            のユニークインデックスのために、同じ人をもう一度割り当てられなくなります。
          </p>
          <Decision
            label="改装中の会議室"
            hint="会議室の予約アプリで、改装のため会議室Aが半年間使えなくなります。「deleted_at を付けて論理削除しよう」という案が出ました。どのように保存しますか。"
            options={[
              [
                '会議室Aの deleted_at に日時を入れる',
                'default_scope で除くと、過去の予約の画面から会議室の名前が消えます。いつまで使えないのかも記録に残りません。',
                false,
              ],
              [
                '使えない期間を、別のテーブルに保存する',
                '予約の画面では、期間が重なる日だけ受け付けないようにします。過去の予約はそのまま表示でき、次の点検も同じ方法で登録できます。',
                true,
              ],
            ]}
          />
          <p>
            これで、1つのイベントに何人でも解説員を割り当てられます。次の章ではオンライン開催を始めます。会場の開催とは必要な項目が違うので、どのテーブルに保存するかを、仕様の変更を加えながら比べます。
          </p>
        </>
      </Reading>
    </>
  )
}
