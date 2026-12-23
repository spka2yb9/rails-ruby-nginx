import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import type { ChapterProps } from '../desk'
import { full, sampleFor, type View } from '../labs/declarations'
import { DeclarationsLab, RubyMethodLab } from './DeclarationLab'
import methods from '../../examples/runtime/methods.rb?raw'

const recorded = sampleFor(full)
const concern = methods.slice(methods.indexOf('module ForRoster'), methods.indexOf('class Event')).trim()
const scope = 'scope :confirmed, -> { where(status: "confirmed") }'
const declaration = 'class Reservation < ActiveRecord::Base\n  ' + scope + '\nend'

export function Declarations({ tab }: ChapterProps) {
  const lab = useRef<HTMLDivElement>(null)
  const [view, select] = useState<View>({ ...full, call: 'roster' })
  function tryIt(label: string, preset?: Partial<View>) {
    return (
      <button
        onClick={() => {
          if (preset) select({ ...full, call: 'roster', ...preset })
          lab.current?.focus({ preventScroll: true })
          lab.current?.scrollIntoView({ block: 'start' })
        }}
      >
        {label}
        <ChevronRight size={16} />
      </button>
    )
  }
  return (
    <>
      <div className="server-panel" ref={lab} tabIndex={-1}>
        {tab < 2 ? (
          <RubyMethodLab key={tab} closure={tab === 1} />
        ) : (
          <DeclarationsLab view={view} select={select} />
        )}
      </div>
      <Reading id="27" tab={tab}>
        <>
          <h2>クラスのEventとインスタンスのevent</h2>
          <p>
            第26章では名簿を作る式の最後にある <code>pluck</code>{' '}
            を調べました。今度はその前の部分を見てみましょう。
          </p>
          <CodeBlock
            title="イベント7の名簿を作る式"
            lang="rb"
            code={'event = Event.find(7)\nevent.reservations.confirmed.order(:id).pluck(:id, :name)'}
          />
          <p>
            <code>event.reservations</code>{' '}
            でイベントの予約を取得できます。ところが、モデルのファイルに書いてあるのは{' '}
            <code>has_many :reservations</code> の1行だけです。<code>reservations</code>{' '}
            というメソッドは、いつ、どこで定義されたのでしょうか。
          </p>
          <p>
            まずRailsを使わずに、定義の書き方によってメソッドを呼び出せる対象がどう変わるかを調べましょう。上の実習の{' '}
            <code>Event</code> はRailsの機能を持たない普通のRubyのクラスです。
          </p>
          {tryIt('headingメソッドの実習を開く')}
          <h3>クラスもオブジェクト</h3>
          <p>
            最初は <code>def heading</code> のまま実行します。次に <code>def self.heading</code>{' '}
            を選び、もう一度「Rubyを実行」を押してください。どちらのオブジェクトに対して <code>heading</code>{' '}
            を呼び出せるかが入れ替わります。
          </p>
          <p>
            <code>event.class</code> は <code>Event</code> です。では、クラスの <code>Event</code> に対しても{' '}
            <code>class</code> を呼び出せるでしょうか。実行結果では <code>Event.class</code> が{' '}
            <code>Class</code>{' '}
            になっています。Rubyではクラスもオブジェクトなので、クラスに対してもメソッドを呼び出せます。
          </p>
          <CodeBlock
            title="headingを呼び出せるかを、呼び出す前に調べる"
            lang="rb"
            code={'Event.respond_to?(:heading)\nevent.respond_to?(:heading)'}
          />
          <p>
            <code>:heading</code> は名前を表すシンボルです。<code>respond_to?</code>{' '}
            にメソッド名を渡すと、そのオブジェクトに対して呼び出せるときに <code>true</code> が返ります。
          </p>
          <h3>インスタンスメソッドとクラスメソッド</h3>
          <p>
            <code>def heading</code> で定義したのはインスタンスメソッドです。<code>Event.new</code>{' '}
            で作ったそれぞれのインスタンスに対して <code>heading</code> を呼び出せます。
          </p>
          <p>
            クラス定義の中で、メソッド定義の外に書いた <code>self</code> はクラス自身を指します。そのため{' '}
            <code>def self.heading</code>{' '}
            と書くと、Eventというオブジェクトに直接メソッドを定義できます。このように特定のオブジェクトだけに定義したメソッドを特異メソッドと呼びます。クラスに定義した特異メソッドはクラスメソッドと呼びます。
          </p>
          <p>
            第26章で使った <code>owner</code> で定義元を調べると、<code>def heading</code> では{' '}
            <code>Event</code>、<code>def self.heading</code> では <code>{'#<Class:Event>'}</code>{' '}
            になります。後者はEventの特異メソッドが定義される場所で、特異クラスと呼びます。
          </p>
          <Hint>
            コードを読むときは、レシーバーが大文字で始まるクラスか、小文字の変数に入ったインスタンスかを見分けます。
            <code>Event.find(7)</code> はクラスに対する検索、<code>event.reservations</code>{' '}
            は見つかった1件のイベントに対する予約の取得です。
          </Hint>
        </>
        <>
          <h2>処理を変数に入れて後から呼び出す</h2>
          <p>
            名簿は受付と本部で使います。見出しは「受付名簿」「本部名簿」のように、先頭の言葉だけを変えたいとします。
          </p>
          <CodeBlock
            lang="rb"
            title="mapにブロックを渡す"
            code={'["受付", "本部"].map { |place| place + "名簿" }\n# => ["受付名簿", "本部名簿"]'}
          />
          <p>
            <code>map</code>{' '}
            は配列の要素を1つずつ取り出して処理し、その結果を新しい配列にまとめます。波かっこで囲んでメソッドに渡しているひとまとまりの処理がブロックです。取り出した要素は{' '}
            <code>|place|</code> で受け取ります。ブロックは <code>do</code> と <code>end</code>{' '}
            で囲むこともできます。
          </p>
          <h3>Procとラムダ</h3>
          <p>
            <code>{'-> { prefix + "名簿" }'}</code>{' '}
            と書くと、処理をオブジェクトにして変数に代入できます。このオブジェクトのクラスは{' '}
            <code>Proc</code> で、ここで作ったのはラムダと呼ばれる種類のProcです。実習の5行目では変数の <code>label</code>{' '}
            に代入しています。中の処理は <code>label.call</code> を呼び出したときに実行されます。
          </p>
          {tryIt('7行目を書き換えて、2回の結果を比べる')}
          <p>
            一度実行したら、7行目の <code>"本部"</code> を <code>"案内所"</code>{' '}
            に書き換えて、もう一度実行しましょう。1回目の呼び出しは「受付名簿」を返します。2回目は何を返すでしょうか。
          </p>
          <p>
            処理の外側にある変数を、後から呼び出したときにも使える仕組みをクロージャと呼びます。このラムダが参照しているのは{' '}
            <code>prefix</code>{' '}
            という変数なので、別の値を代入すると、次に呼び出したときの結果も変わります。次に「prefixを使わない」を選び、7行目の値は変えずに実行して、結果を比べてください。
          </p>
          <h3>define_methodでメソッドを定義する</h3>
          <CodeBlock
            lang="rb"
            title="ラムダをEventのheadingメソッドにする"
            code={'Event.define_method(:heading, &label)\nevent = Event.new\nevent.heading'}
          />
          <p>
            <code>define_method</code> の最初の引数には定義したいインスタンスメソッドの名前を渡します。
            <code>&amp;label</code> は <code>label</code> に入れた処理をブロックとして渡す書き方です。
            <code>def heading</code> と書いた行がなくても、<code>event.heading</code>{' '}
            を呼び出せるようになります。
          </p>
          <Hint>次の節ではメソッドの名前と、後で実行する処理を並べて渡しているRailsのコードを読みます。</Hint>
        </>
        <>
          <h2>scopeで検索条件に名前を付ける</h2>
          <p>
            ここからはRailsのActive
            RecordとMySQLで実行した結果を使います。予約のデータは、第15章で青木さんが申し込み直した後と同じ状態です。
          </p>
          <Rows
            label="reservationsテーブルの4件"
            columns={['予約番号', 'イベント', 'ステータス']}
            rows={[
              ['1', '7（天体観測会）', 'cancelled（キャンセル済み）'],
              ['2', '7（天体観測会）', 'confirmed（予約中）'],
              ['3', '7（天体観測会）', 'confirmed（予約中）'],
              ['4', '8（写真教室）', 'confirmed（予約中）'],
            ]}
          />
          <p>
            まず、すべてのイベントから予約中の予約番号を検索します。下のボタンで「confirmedの定義」を「なし」にしてから、「モデルに書く」に切り替えてください。右の{' '}
            <code>Reservation.confirmed</code> に、どの予約番号が表示されるでしょうか。
          </p>
          {tryIt('confirmed がない状態から試す', { scope: 'none', call: 'all' })}
          <CodeBlock title="Reservationにconfirmedスコープを定義する" lang="rb" code={declaration} />
          <p>
            Active Recordでは名前を付けて再利用できる検索条件をスコープと呼びます。ここでは{' '}
            <code>scope</code> というメソッドに、<code>:confirmed</code>{' '}
            という名前と、検索条件を書いたラムダを渡しました。
          </p>
          <p>
            クラスの中に書いた <code>scope</code>{' '}
            の行は、Rubyがクラス定義を読み込むときに実行されます。レシーバーを省略すると <code>self</code>{' '}
            がレシーバーになるので、ここではReservationに対して呼び出しています。このようにクラスの機能を指定する行を、この章では宣言と呼びます。
          </p>
          <h3>scopeが定義するメソッド</h3>
          <p>
            <code>scope</code> と <code>confirmed</code> の定義元を <code>source_location</code>{' '}
            で調べると、どちらもActive Recordの同じファイルです。
          </p>
          <Rows
            label="scopeとconfirmedの定義元"
            columns={['式', 'ファイルと行番号']}
            rows={[
              ['Reservation.method(:scope)', recorded.scope_method.file + ':' + recorded.scope_method.line],
              ['Reservation.method(:confirmed)', recorded.all.method!.file + ':' + recorded.all.method!.line],
            ]}
          />
          <CodeBlock
            title="Rails 8.1.2の scope がメソッドを定義する行"
            lang="rb"
            code={recorded.all.method!.source}
          />
          <p>
            <code>singleton_class</code> は、最初の節で説明した特異クラスを返すメソッドです。そこに <code>define_method</code>{' '}
            でメソッドを定義するので、<code>Reservation.confirmed</code>{' '}
            のようにクラスに対して呼び出せます。ここでの <code>name</code> は <code>:confirmed</code> です。
            <code>*args</code> は呼び出すときに渡された引数をまとめて受け取ります。
          </p>
          <p>
            <code>scope</code> を実行した時点では予約を検索しません。<code>confirmed</code>{' '}
            を呼び出すと検索条件が作られ、続けて <code>order(:id).ids</code>{' '}
            でIDを取得するときにSQLが発行されます。結果は2番、3番、4番です。イベント7だけに絞り込む条件はまだ付いていません。
          </p>
        </>
        <>
          <h2>Concernに移したscopeを読む</h2>
          <p>
            同僚から「予約中の条件は変えていない」と聞いて変更後のモデルを開くと、<code>scope</code>{' '}
            の行がなくなり、代わりに <code>include ForRoster</code> と書かれています。
          </p>
          <CodeBlock
            title="scopeを別のファイルに移したモデル"
            lang="rb"
            code={concern + '\n\nclass Reservation < ActiveRecord::Base\n  include ForRoster\nend'}
          />
          <p>
            第26章では <code>include</code>{' '}
            でモジュールのメソッドをクラスに組み込みました。ForRosterに書かれているのはメソッドではなく、クラスに組み込まれたときに実行する処理です。
          </p>
          <h3>includedブロックが実行されるとき</h3>
          <p>
            Active SupportはRailsのさまざまな場所で使う機能を集めたライブラリです。その1つに{' '}
            <code>ActiveSupport::Concern</code> があります。<code>extend</code>{' '}
            は、モジュールのメソッドを特定のオブジェクトに追加するメソッドです。ここではForRoster自身に追加するので、ForRosterの中で{' '}
            <code>included</code> にブロックを渡せるようになります。<code>included do</code>{' '}
            から始まるブロックは、この時点では登録されるだけで、実行されません。
          </p>
          <p>
            ReservationがForRosterを <code>include</code> すると、登録したブロックがReservationを{' '}
            <code>self</code> にして実行されます。その中で <code>scope</code>{' '}
            を呼び出すので、モデルに直接書いたときと同じ <code>confirmed</code> を使えます。
          </p>
          {tryIt('モジュールに書いたときの結果と定義元を見る', { scope: 'concern', call: 'all' })}
          <p>
            「モデルに書く」と「モジュールに書く」を切り替えましょう。予約番号もSQLも{' '}
            <code>confirmed</code> の定義元も同じです。<code>source_location</code>{' '}
            で分かるのは、Railsがメソッドを定義した行です。検索条件がどのファイルに書かれているかは、その行だけでは分かりません。
          </p>
          <CodeBlock
            title="モジュールが組み込まれているかを調べる"
            lang="rb"
            code={'Reservation.ancestors.include?(ForRoster)\n# モジュールに書いた場合は true'}
          />
          <p>
            自分のアプリでスコープの定義を探すときは、<code>scope :confirmed</code>{' '}
            のような行だけでなく、モデルが <code>include</code> しているモジュールも調べます。この節のForRosterは説明のために作った例で、予約アプリではReservationに直接書いています。
          </p>
        </>
        <>
          <h2>has_manyとbelongs_toが定義するメソッド</h2>
          <p>
            最初の節の疑問に戻り、<code>reservations</code>{' '}
            メソッドがどこで定義されたのかを調べます。まず、イベントから予約を取得するときと、予約からイベントを取得するときに、それぞれどちらのモデルに宣言が必要かを試しましょう。
          </p>
          {tryIt('両方の関連付けを外してから試す', { many: false, one: false, call: 'access' })}
          <p>
            最初に <code>reservations</code> を呼び出すと <code>NoMethodError</code>{' '}
            が発生します。指定した名前のメソッドを呼び出せなかったときの例外です。まずEventの{' '}
            <code>has_many :reservations</code> にだけチェックを入れてください。
          </p>
          <CodeBlock
            title="has_manyと、has_manyが定義したメソッドを調べる"
            lang="rb"
            code={
              'Event.method(:has_many).source_location\nevent.method(:reservations).owner\nevent.method(:reservations).source_location'
            }
          />
          <p>
            <code>has_many</code> はEventに対して呼び出すクラスメソッドです。イベントのインスタンスで使える{' '}
            <code>reservations</code> や <code>reservation_ids</code> などのメソッドを定義します。実習で{' '}
            <code>event.reservations</code> を選び、定義元を見てください。
          </p>
          <p>
            <code>{recorded.access.method!.owner}</code>{' '}
            は、Railsが生成したメソッドの定義先になるモジュールです。Railsは定義元の{' '}
            <code>{recorded.access.method!.source}</code> の <code>{'#{name}'}</code> を{' '}
            <code>reservations</code> に置き換え、Rubyのコードとして実行します。
          </p>
          <h3>関連付けに使う外部キー</h3>
          <CodeBlock
            title="関連付けの設定を調べる"
            lang="rb"
            code={
              'link = Event.reflect_on_association(:reservations)\nlink.macro        # => :has_many\nlink.class_name   # => "Reservation"\nlink.foreign_key  # => "event_id"'
            }
          />
          <p>
            関連付けの設定をコードから調べるこの仕組みをリフレクションと呼びます。今回は{' '}
            <code>reservations</code> テーブルの <code>event_id</code>{' '}
            カラムの値で、予約とイベントを関連付けています。第9章で使った外部キーがこのカラムです。
          </p>
          <p>
            次は <code>belongs_to :event</code> も加え、<code>reservation.event</code>{' '}
            を選んでください。2番の予約からイベント7を取得できます。モデルの宣言を変えても、テーブルにある4件のデータは変わりません。
          </p>
          <h3>関連付けとスコープを組み合わせる</h3>
          <p>イベントの関連付けだけで予約番号を取得すると、キャンセル済みの1番も含まれます。</p>
          {tryIt('イベント7の予約番号をすべて調べる', { call: 'ids' })}
          <p>
            <code>event.reservations</code> が返すのは、イベント7の予約を扱うための{' '}
            <code>CollectionProxy</code> というオブジェクトです。続けて <code>confirmed</code>{' '}
            を呼び出すと、イベントの条件を残したまま予約中のレコードに絞り込めます。実習の一番下の式を選び、SQLにある2つの条件を確認しましょう。
          </p>
          <Hint>
            実習に表示しているのは、選んだ式を実行したときのSQLです。最初にイベント7と2番の予約を取得するSQLは省きました。
            <code>reservation_ids.sort</code> は取得した予約番号をRubyで並べ替えます。
          </Hint>
          <Decision
            label="出荷予定の注文を調べる"
            hint="倉庫ごとの出荷予定表に、別の倉庫の注文が混ざりました。Order.ready で出荷待ちの注文には絞り込めています。次に調べるのはどれでしょう。"
            options={[
              [
                'ready スコープに書いた、出荷状態の条件を見直す',
                'ready は出荷待ちの注文だけを返しています。出荷状態の条件を見直しても、倉庫で絞り込む条件がなければ、別の倉庫の注文は残ります。',
              ],
              [
                '倉庫の関連付けから注文を取得し、SQLに倉庫IDと出荷状態の条件が両方あるかを見る',
                '関連付けが加える条件と、ready が加える条件を分けて調べられます。実際のSQLと、別の倉庫の注文を含めたテストで確認しましょう。',
              ],
            ]}
          />
          <p>
            モデルの宣言が実行されるのは、Rubyがそのクラスを読み込むときです。次の章ではクラスがいつ読み込まれるのか、ファイルを修正するといつ読み込み直されるのかを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
