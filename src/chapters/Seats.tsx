import { useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock, extractRegion } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { firstTickets, seatData, seatQueries, type Operator, type Ticket } from '../labs/seats'
import { CountLab, JudgeLab, SeatLab, type CountView, type SeatState } from './SeatsLab'
import seats from '../../examples/seats/seats.rb?raw'
import spec from '../../examples/seats/record_spec.rb?raw'

const sqlOf = (label: string) => seatQueries.find((q) => q.label === label)!.sql
const firstStates = (tickets: Ticket[]): SeatState[] =>
  [0, 1, 2].map((tab) => ({ tickets, code: seatQueries.find((q) => q.tab === tab)!.sql }))

export function Seats({ tab }: ChapterProps) {
  const lab = useRef<HTMLDivElement>(null)
  const [states, setStates] = useState(() => firstStates(firstTickets))
  const [count, setCount] = useState<CountView>({ way: 'each', total: 3 })
  const [operator, setOperator] = useState<Operator>('==')
  // ステータスの変更は3つの節で共有し、SQLは節ごとに保持する。
  const change = (next: Partial<SeatState>) =>
    setStates(
      states.map((s, i) => ({
        tickets: next.tickets ?? s.tickets,
        code: i === tab && next.code !== undefined ? next.code : s.code,
      })),
    )
  function show(label: string, action?: () => void) {
    return (
      <button
        onClick={() => {
          action?.()
          lab.current?.focus({ preventScroll: true })
          lab.current?.scrollIntoView({ block: 'start' })
        }}
      >
        {label}
        <ChevronRight size={16} />
      </button>
    )
  }
  const query = (label: string, name: string) => show(label, () => change({ code: sqlOf(name) }))
  return (
    <>
      <div className="server-panel" ref={lab} tabIndex={-1}>
        {tab === 3 ? (
          <CountLab view={count} select={setCount} />
        ) : tab === 4 ? (
          <JudgeLab operator={operator} select={setOperator} />
        ) : (
          <SeatLab key={tab} tab={tab} state={states[tab]} change={change} />
        )}
      </div>
      <Reading id="31" tab={tab}>
        <>
          <h2>名簿は2人なのに、募集ページは満席だった</h2>
          <p>
            夜の天体観測会の定員は3人です。募集ページを公開した日の夕方、主催者から「名簿には伊藤さんと青木さんの2人しかいないのに、募集ページは満席になっています」と連絡がありました。
          </p>
          <p>
            空席数（残席数）は「定員 − 予約した人数」で計算します。定員は <code>events</code>{' '}
            テーブルに、予約した人は <code>reservations</code>{' '}
            テーブルに保存しています。まず、2つのテーブルを結合してデータを取得する方法を確認しましょう。
          </p>
          <h3>予約とイベントを結合する</h3>
          <p>
            <code>reservations</code> テーブルには、どのイベントの予約かを表す <code>event_id</code>{' '}
            カラムがあります。この値と <code>events.id</code>{' '}
            が等しい行を結合すると、予約とイベント名を1行に並べて取得できます。
          </p>
          <CodeBlock title="予約とイベントを結合するSQL" lang="sql" code={sqlOf('2つのテーブルを結合する')} />
          <p>
            <code>JOIN</code> は2つのテーブルを結合する構文で、<code>ON</code>{' '}
            の後に結合条件を書きます。<code>id</code> カラムは両方のテーブルにあるので、
            <code>events.id</code> のようにテーブル名を付けて区別します。最後の <code>ORDER BY</code>{' '}
            には、行を並べる順番に使うカラムを指定します。
          </p>
          <p>
            次のボタンを押すと、上の画面の入力欄にこのSQLが入ります。続けて「SQLを実行」を押し、結果を確認してください。
          </p>
          {query('2つのテーブルを結合するSQLを試す', '2つのテーブルを結合する')}
          <p>
            予約が4件あるので、結果も4行です。夜の天体観測会には予約が3件あり、イベント名も3行に出ています。名簿に載っていない予約番号1の予約も含まれていることに注目してください。
          </p>
          <h3>予約のないイベントも残す</h3>
          <p>
            結果には「星図を読む会」がありません。まだ予約がなく、結合する行がないからです。募集ページには予約のないイベントも載せるので、
            <code>LEFT JOIN</code> を使います。
          </p>
          {query('LEFT JOINを使うSQLを試す', '予約のないイベントも残す')}
          <p>
            <code>LEFT JOIN</code> では <code>FROM</code>{' '}
            に指定したテーブルの行が必ず残ります。対応する予約がなければ、<code>reservations</code>{' '}
            のカラムは値がないことを表す <code>NULL</code> になります。
          </p>
          <h3>イベントごとに数える</h3>
          <p>
            次に、イベントごとの予約を数えます。<code>GROUP BY events.id</code>{' '}
            と書くと、同じイベントの行が1つのグループにまとまります。<code>COUNT</code>{' '}
            はグループごとに行を数える関数です。<code>AS booked</code>{' '}
            は、数えた結果に付けるカラム名を指定しています。
          </p>
          {query('イベントごとに行を数えるSQLを試す', 'イベントごとに行を数える')}
          <p>
            予約がないのに、星図を読む会が1件になりました。<code>COUNT(*)</code>{' '}
            は行数を数えるので、<code>reservations</code> のカラムが <code>NULL</code>{' '}
            になっている行も1件と数えます。予約がある行だけを数えるには、予約のIDを指定します。
          </p>
          {query('予約のIDを数えるSQLを試す', '予約のIDを数える')}
          <p>
            <code>COUNT(reservations.id)</code> は値が <code>NULL</code>{' '}
            ではない行だけを数えます。星図を読む会は0件になりました。
          </p>
          <p>
            夜の天体観測会は3件です。定員の3人から引くと残席数は0になり、募集ページの「満席」と一致します。名簿の2人と合わないのは、キャンセルした予約（予約番号1）も数えているからです。
          </p>
          <Decision
            label="注文のない商品も一覧に表示する"
            hint="商品一覧に、これまでの注文件数を表示します。まだ注文のない商品には0と表示したいとき、どう書きますか。"
            options={[
              [
                'productsにordersをJOINし、COUNT(*) で数える',
                '注文のない商品は結果に含まれないので、0と表示できません。',
              ],
              [
                'productsにordersをLEFT JOINし、COUNT(orders.id) で数える',
                '商品は必ず残り、注文がなければ0になります。COUNT(*) に変えると、注文のない商品も1件と数えてしまいます。',
              ],
            ]}
          />
        </>
        <>
          <h2>キャンセルした予約まで数えていた</h2>
          <p>
            第15章では、キャンセルした予約のレコードを削除せず、<code>status</code> を{' '}
            <code>cancelled</code> に更新しました。名簿に表示するのは <code>confirmed</code>{' '}
            の予約だけです。一方、募集ページは次のSQLで、すべての予約を数えていました。
          </p>
          <CodeBlock title="募集ページが発行していたSQL" lang="sql" code={sqlOf('すべての予約を引く')} />
          {query('募集ページと同じSQLを試す', 'すべての予約を引く')}
          <p>
            夜の天体観測会の残席数は、名簿から計算すると1ですが、SQLの結果は0です。上の画面で予約番号1の{' '}
            <code>status</code> を <code>confirmed</code>{' '}
            に変えて実行すると、予約中が3件になり、どちらも0で一致します。キャンセルした予約が1件もなければ、この不具合には気づけません。
          </p>
          <h3>WHEREに条件を書くと、イベントが結果から消えた</h3>
          <p>
            予約中だけを数えるために、<code>WHERE reservations.status = 'confirmed'</code>{' '}
            を追加してみます。予約番号1の <code>status</code> を <code>cancelled</code>{' '}
            に戻してから試してください。
          </p>
          {query('WHEREで予約中に絞り込むSQLを試す', 'WHEREで予約中に絞り込む')}
          <p>
            夜の天体観測会の残席数は1になりましたが、星図を読む会が結果から消えました。<code>WHERE</code>{' '}
            はテーブルを結合した後の行を絞り込む条件です。星図を読む会の <code>status</code> は{' '}
            <code>NULL</code> なので <code>confirmed</code> と一致せず、<code>LEFT JOIN</code>{' '}
            で残した行まで除外されます。
          </p>
          <p>
            予約番号4の <code>status</code> も <code>cancelled</code>{' '}
            に変えて、もう一度実行してみましょう。「はじめての写真教室」も結果から消えます。予約した人が全員キャンセルしたイベントでも、同じ不具合が起きます。
          </p>
          <h3>結合条件に追加する</h3>
          <p>
            同じ条件を <code>WHERE</code> から <code>ON</code> に移します。
          </p>
          {query('ONで予約中に絞り込むSQLを試す', 'ONで予約中に絞り込む')}
          <p>
            <code>ON</code>{' '}
            に書いた条件は行を結合するときに使われます。予約中の行がなくてもイベントの行は残るので、3つのイベントすべてで残席数が名簿と一致しました。
          </p>
          <h3>名簿と残席数が一致する条件</h3>
          <p>
            名簿と残席数は別々のSQLで調べます。次の4つを両方でそろえないと、結果は一致しません。
          </p>
          <Rows
            label="名簿と残席数を一致させる条件"
            columns={['そろえるもの', 'そろっていないと起きること']}
            rows={[
              ['対象のイベント', '別のイベントの予約まで引いてしまう'],
              ['数えるステータス', 'キャンセルした予約の席が空かない'],
              ['データを取得するタイミング', '名簿を開いた後に入った予約の分だけ数がずれる'],
              ['予約1件あたりの席数', '2人分の予約を1席と数えてしまう'],
            ]}
          />
          <p>
            このサービスでは、1件の予約で1人が参加します。どのステータスを数えるかは、主催者と相談して「予約中だけが席を使う」と決めました。今後ほかのステータスが増えたら、席を使うかどうかを改めて決めます。
          </p>
          <Decision
            label="支払い待ちの予約も席を使うか"
            hint="有料のイベントのために、支払い待ちを表す pending というステータスを追加します。今は confirmed の予約だけを数えて残席数を計算しています。何から始めますか。"
            options={[
              [
                "条件を status <> 'cancelled' に変えておく",
                'pending も席を使う扱いになりますが、それでよいかはまだ決まっていません。支払われない予約が席を確保し続けるかもしれません。',
              ],
              [
                '支払い待ちの間も席を確保するかどうか、主催者と決める',
                '確保するなら、何時間たったらキャンセルにするかも決める必要があります。決めた内容に合わせて、名簿と残席数の両方を修正します。',
              ],
            ]}
          />
        </>
        <>
          <h2>変更履歴も結合したら、また満席になった</h2>
          <p>
            修正から数日後、主催者から「予約した後に名前を変更した人も分かるようにしてほしい」と要望がありました。第15章で作成した変更履歴の{' '}
            <code>booking_changes</code>{' '}
            テーブルも結合したところ、夜の天体観測会がまた満席になりました。
          </p>
          {query('変更履歴も結合するSQLを試す', '変更履歴も結合する')}
          <p>
            残席数は最初の不具合と同じ0です。今度は <code>confirmed</code>{' '}
            だけを数えているので、原因は別にあります。集計結果だけを見ても分からないので、集計前の行を表示します。
          </p>
          {query('集計前の行を表示するSQLを試す', '集計前の行を表示する')}
          <p>
            伊藤さんの予約（予約番号2）が2行あります。申し込んだときの <code>booked</code>{' '}
            と、名前を変更したときの <code>renamed</code>{' '}
            です。1件の予約に変更履歴が2件あるので、結合すると2行になり、伊藤さんを2人と数えていました。
          </p>
          <h3>重複を除いて数える</h3>
          <p>
            <code>COUNT(DISTINCT reservations.id)</code>{' '}
            と書くと、同じIDが何度出てきても1件と数えます。
          </p>
          {query('重複を除いて数えるSQLを試す', '重複を除いて数える')}
          <p>
            これで残席数は1に戻りました。ただし、この画面に必要なのは残席数と変更履歴の2つです。残席数は予約だけから計算し、変更履歴は別のSQLで取得すれば、結合で行が増えることを心配せずに済みます。
          </p>
          <Hint>
            集計結果がおかしいときは、<code>GROUP BY</code> と <code>COUNT</code>{' '}
            を外し、集計前の行を表示します。足りない行や余分な行が見つかれば、どの <code>JOIN</code>{' '}
            や条件が原因かを絞り込めます。
          </Hint>
          <h3>同じ情報を2か所に保存しない</h3>
          <p>
            「結合が面倒なら、<code>reservations</code>{' '}
            テーブルにも定員を保存しておけばよい」と考えるかもしれません。定員を3人から2人に変えたときに、一部の行を更新し忘れた例を見てみましょう。
          </p>
          <Rows
            label="reservations テーブルに定員も保存した例"
            columns={['予約番号', '名前', 'イベント', '定員']}
            rows={[
              ['2', '伊藤', '夜の天体観測会', '3'],
              ['3', '青木 葵', '夜の天体観測会', '2'],
            ]}
          />
          <p>
            このテーブルだけでは、どちらの定員が正しいのか分かりません。定員はイベントの情報なので、
            <code>events</code> テーブルの1行にだけ保存し、予約からは <code>event_id</code>{' '}
            で参照します。このように、1つの情報を1か所にだけ保存するようにテーブルを分割することを正規化と呼びます。
          </p>
          <p>
            同じ値に見えても、別の情報なら両方を保存します。たとえば通販では、注文した時点の価格を注文に保存します。商品の価格が後から変わっても、注文したときの価格は変わらないからです。
          </p>
          <Decision
            label="出荷を結合したら、注文の合計金額が増えた"
            hint="注文のテーブルに出荷のテーブルを結合し、顧客ごとの注文金額を合計しました。すると、2回に分けて出荷した注文だけ、金額が2倍になりました。どう修正しますか。"
            options={[
              [
                'SUM(DISTINCT orders.amount) に変える',
                '同じ金額の注文が2件あると、片方が合計から漏れます。重複を除きたいのは注文で、金額ではありません。',
              ],
              [
                '注文だけで合計を計算し、出荷は別のSQLで取得する',
                '注文が1件1行のまま合計されるので、出荷を何回に分けても金額は変わりません。',
              ],
            ]}
          />
        </>
        <>
          <h2>Railsの書き方と発行されるSQLを比べる</h2>
          <p>
            イベントが3件ある一覧で、予約中の人数を数えます。Railsで4通りに書いて実行し、発行されたSQLと結果を記録しました。
          </p>
          {show('イベントごとに数える書き方を見る', () => setCount({ way: 'each', total: 3 }))}
          <p>
            一覧を取得するSQLが1本、人数を数えるSQLがイベントの件数分だけ発行されます。イベントが3件なら4本、30件なら31本です。このように、一覧の件数に応じてSQLが増える状態をN+1クエリ（N+1問題）と呼びます。
          </p>
          {show('30件のイベントをまとめて集計する書き方を見る', () => setCount({ way: 'group', total: 30 }))}
          <p>
            <code>group(:event_id).count</code>{' '}
            はイベントIDをキー、人数を値にしたハッシュを返します。イベントが30件でもSQLは2本です。予約のないイベントはハッシュに含まれないので、
            <code>fetch(event.id, 0)</code> と書き、キーがなければ0を返すようにします。
          </p>
          <h3>left_joins に追加した条件はどこに入るか</h3>
          <p>
            <code>left_joins</code> は <code>LEFT JOIN</code>{' '}
            でテーブルを結合するRailsのメソッドです。検索条件を後から追加すると、SQLのどこに入るでしょうか。
          </p>
          {show('mergeで条件を追加する書き方を見る', () => setCount({ way: 'where', total: 3 }))}
          <p>
            <code>merge(Reservation.confirmed)</code>{' '}
            と書くと、予約中に絞り込む条件が追加されます。発行されたSQLを見ると、条件は <code>WHERE</code>{' '}
            に入っています。<code>LEFT OUTER JOIN</code> は <code>LEFT JOIN</code> と同じ意味です。「キャンセルの除外」の節と同じ理由で、星図を読む会が結果から消えました。
          </p>
          <p>
            <code>ON</code> に条件を入れるには、予約中のレコードだけを対象にした関連付けをモデルに追加します。
          </p>
          <CodeBlock
            title="app/models/event.rb に追加する関連付け"
            lang="rb"
            code={extractRegion(seats, 'relation')}
          />
          <p>
            <code>-&gt; {'{ confirmed }'}</code> は関連付けで取得するレコードを絞り込む条件です。
            <code>confirmed_reservations</code>{' '}
            という名前からはモデル名を推測できないので、<code>class_name</code> で指定します。
          </p>
          {show('予約中だけの関連付けを結合する書き方を見る', () => setCount({ way: 'on', total: 3 }))}
          <p>
            一覧ページでは「まとめて集計する」か「ONで絞り込む」を使います。イベントを1件だけ表示するページなら、そのイベントの予約を数えるSQLが1本発行されるだけなので、「イベントごとに数える」の書き方で十分です。
          </p>
          <h3>集計した人数をカラムに保存する</h3>
          <p>
            一覧を表示するたびに集計するのが負担になったら、人数を <code>events</code>{' '}
            テーブルのカラムに保存する方法もあります。Railsには、関連するレコードの作成と削除に合わせてカラムの値を増減する{' '}
            <code>counter_cache</code> という機能があります。人数を保存するカラムを追加して試しました。
          </p>
          <Rows
            label="保存された人数と、予約中を数え直した人数"
            columns={['操作', 'カラムに保存された人数', '予約中を数え直した人数']}
            rows={seatData.counter.map((c) => [c.label, String(c.saved), String(c.confirmed)])}
          />
          <p>
            キャンセルしても、保存された人数は3のままです。レコードは残っていて <code>status</code>{' '}
            が変わっただけなので、<code>counter_cache</code> の値は増減しません。
          </p>
          <p>
            予約から計算できる人数を別のカラムにも保存しているので、2つの値がずれることがあります。<code>counter_cache</code>{' '}
            を使うなら、ステータスを変えるすべての処理でカラムも更新し、ずれを見つけて修正する手順も用意します。今の予約件数なら、必要なときに数えれば足ります。
          </p>
        </>
        <>
          <h2>満席なら申し込みを受け付けない</h2>
          <p>
            残席数を表示するだけでは定員を守れません。募集ページをしばらく開いたままにして、満席になってから送信する人もいるからです。申し込みのリクエストを受け取ったときにも人数を確認します。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'seats')} />
          <CodeBlock
            title="app/controllers/bookings_controller.rb"
            lang="rb"
            code={extractRegion(seats, 'create')}
          />
          <p>
            満席なら409を返し、予約を保存しません。409は第15章でも使ったステータスコードで、「今の状態では受け付けられない」ことを表します。残席数の計算にも申し込みの判定にも、名簿と同じ{' '}
            <code>confirmed</code> を使います。
          </p>
          <h3>予約人数が定員を超えている場合</h3>
          <p>
            <code>full?</code> の比較演算子を <code>==</code>{' '}
            に変えた場合と比べましょう。3人の定員が埋まった後、会場の都合で定員を2人に減らします。
          </p>
          {show('== で判定した結果を見る', () => setOperator('=='))}
          <p>
            予約は3人、定員は2人です。3と2は等しくないので「満席ではない」と判定され、佐藤さんの申し込みを受け付けて4人になりました。
            <code>&gt;=</code>{' '}
            なら、定員に達した場合も超えた場合も申し込みを受け付けません。
          </p>
          {show('>= で判定した結果を見る', () => setOperator('>='))}
          <p>
            定員を減らしたとき、残席数をそのまま計算すると <code>2 - 3</code>{' '}
            で−1になります。<code>[…, 0].max</code>{' '}
            は大きいほうの値を返すので、画面には0席と表示されます。予約済みの3人をどうするかはプログラムでは決められません。定員を予約人数より小さくできないようにするか、主催者が個別に連絡するかを決めます。
          </p>
          <h3>名簿と残席数の一致をRSpecでテストする</h3>
          <p>
            この節の実行記録に使ったRSpecでは、申し込みやキャンセルをするたびに、名簿の人数と残席数の合計が定員と一致するかを確認しています。
          </p>
          <CodeBlock title="examples/seats/record_spec.rb（一部）" lang="rb" code={extractRegion(spec, 'matches')} />
          <p>
            この式が成り立つのは、予約人数が定員以下のときだけです。定員を減らした後は、名簿が3人、残席数が0、定員が2人なので一致しません。テストには、常に成り立つ条件なのか、特定の場面に限った条件なのかも書いておきます。
          </p>
          <Decision
            label="残りの在庫数を計算する"
            hint="在庫が10個の商品に、注文が3件入っています。個数は2個、3個、1個です。残りの在庫数をどう計算しますか。"
            options={[
              [
                '10 − 注文の件数',
                '残り7個になり、実際の在庫より多く売ってしまいます。1件の注文で1個とは限りません。',
              ],
              [
                '10 − 注文された個数の合計',
                '合計は6個なので、残りは4個です。キャンセルされた注文を除くことと、入荷や返品の扱いも確認します。',
              ],
            ]}
          />
          <h3>この判定で防げること、防げないこと</h3>
          <p>
            1人ずつ申し込む場合は、この判定で定員を守れます。しかし、2人がほぼ同時に申し込むと、どちらの処理も「残り1席」と判定してから保存することがあります。その対策は第34章で扱います。
          </p>
          <p>
            次の章では、人数の数え方が正しくても名簿がおかしくなる例を調べます。同じ人が名簿に2回載っていました。
          </p>
        </>
      </Reading>
    </>
  )
}
