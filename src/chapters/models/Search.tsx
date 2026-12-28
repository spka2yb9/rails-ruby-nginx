import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import { mutationRows, reportQueries, searchData, sortRows, type Report } from '../../labs/models/search'
import {
  ConditionLab,
  GuidedLab,
  MissingLab,
  ReportLab,
  VacancyLab,
  type ConditionView,
  type GuidedView,
  type MissingView,
  type VacancyView,
} from './SearchLab'
import formView from '../../../examples/event_search/views/events/index.html.erb?raw'
import raw from '../../../examples/event_search/conditions/raw.rb?raw'
import present from '../../../examples/event_search/conditions/present.rb?raw'
import nextDay from '../../../examples/event_search/conditions/next_day.rb?raw'
import zoned from '../../../examples/event_search/conditions/zoned.rb?raw'
import escaped from '../../../examples/event_search/conditions/escaped.rb?raw'
import sorted from '../../../examples/event_search/conditions/sorted.rb?raw'
import joined from '../../../examples/event_search/guides/joined.rb?raw'
import incompatible from '../../../examples/event_search/guides/incompatible.rb?raw'
import everyone from '../../../examples/event_search/guides/everyone.rb?raw'
import own from '../../../examples/event_search/guides/own.rb?raw'
import models from '../../../examples/event_search/models.rb?raw'
import eventSearch from '../../../examples/event_search/search/event_search.rb?raw'
import controller from '../../../examples/event_search/search/events_controller.rb?raw'
import searchView from '../../../examples/event_search/search/views/events/index.html.erb?raw'
import matchesOnly from '../../../examples/event_search/search/matches_only_spec.rb?raw'
import searchSpec from '../../../examples/event_search/search/event_search_spec.rb?raw'
import reports from '../../../examples/event_search/reports/reports.rb?raw'
import latestReservation from '../../../examples/event_search/reports/event.rb?raw'

/** 検索フォームだけを取り出す。 */
const formOf = (view: string) => view.slice(0, view.indexOf('<% end %>') + '<% end %>'.length)
const lastLine = extractRegion(own, 'keyword').split('\n').at(-2)!.trim()

export function Search({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [condition, setCondition] = useState<ConditionView>({ writing: 'raw', input: 'kind' })
  const [guided, setGuided] = useState<GuidedView>({ joining: 'joined', word: '天体' })
  const [missing, setMissing] = useState<MissingView>({ target: 'guides', rest: 'left' })
  const [vacancy, setVacancy] = useState<VacancyView>({ way: 'ruby', use: 'count' })
  const [sql, setSql] = useState<string>(reportQueries[0].sql)
  const open = (report: Report) => setSql(reportQueries.find((q) => q.value === report)!.sql)
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <ConditionLab view={condition} select={setCondition} />
        ) : tab === 1 ? (
          <GuidedLab view={guided} select={setGuided} />
        ) : tab === 2 ? (
          <MissingLab view={missing} select={setMissing} />
        ) : tab === 3 ? (
          <VacancyLab view={vacancy} select={setVacancy} />
        ) : (
          <ReportLab code={sql} change={setSql} />
        )}
      </Panel>
      <Reading id="46" tab={tab}>
        <>
          <h2>種類を選ばずに検索すると0件になる</h2>
          <p>
            主催者から「イベントを名前、種類、期間で絞り込みたい」と依頼がありました。最初に作ったのは、次の検索フォームです。
          </p>
          <CodeBlock title="app/views/events/index.html.erb（検索フォーム。ラベルは省略）" lang="erb" code={formOf(formView)} />
          <p>
            <code>method: :get</code> を付けたフォームは、入力した値をURLの後ろに{' '}
            <code>/events?q=星&amp;kind=&amp;from=&amp;to=</code>{' '}
            のように付けて送信します。検索はデータを変更しないので、GETを使います。検索結果のURLをブックマークに登録したり、チャットで共有したりすることもできます。
          </p>
          <p>
            <code>search_field</code> と <code>date_field</code> は、検索用と日付用の入力欄を作ります。<code>form.select</code>{' '}
            は選択肢から1つを選ぶ欄です。<code>include_blank: "すべて"</code>{' '}
            を付けると、値が空の「すべて」という選択肢が先頭に加わります。送信ボタンの <code>name: nil</code>{' '}
            は、ボタンの名前と値をURLに付けないための指定です。
          </p>
          <p>コントローラーでは、4つの入力をそのまま検索条件に渡しました。</p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(raw, 'index')} />
          <p>
            <code>LIKE</code> は文字列の一部が一致するかを調べるSQLの演算子です。<code>%</code>{' '}
            は長さを問わない任意の文字列を表し、<code>%星%</code> は「星」を含むすべての名前に一致します。
          </p>
          <p>
            条件の中の <code>?</code> には、続けて渡した値が入ります。この <code>?</code>{' '}
            をプレースホルダーと呼びます。入力に引用符が含まれていても1つの文字列として扱われるので、第17章で扱ったSQLインジェクションを防げます。
          </p>
          {show('そのまま渡して、「星」で検索する', () => setCondition({ writing: 'raw', input: 'kind' }))}
          <p>
            名前に「星」を含むイベントは6件ありますが、1件も表示されません。種類は「すべて」のままで、期間も入力していませんでした。それでもSQLには{' '}
            <code>kind = ''</code> と <code>starts_at = NULL</code>{' '}
            が付いています。種類が空文字のイベントはなく、第32章で見たように <code>= NULL</code>{' '}
            はどの行にも一致しないので、結果は0件です。
          </p>
          <p>
            SQLの1行目の <code>organizer_id = 4</code> は、<code>@account.hosted_events</code>{' '}
            が付けた条件です。ログインしている主催者のイベントだけに絞っています。
          </p>
          <h3>入力された条件だけを追加する</h3>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(present, 'index')} />
          <p>
            <code>present?</code> は値が <code>nil</code>、空の文字列、空白だけの文字列のときに <code>false</code>{' '}
            を返すRailsのメソッドです。<code>where</code>{' '}
            は条件を追加した新しい Relation を返すので、変数に代入し直しながら条件を1つずつ増やせます。
          </p>
          <p>
            <code>params[:from]..</code> は終わりのない範囲で、「この日時以降」という条件になります。<code>..params[:to]</code>{' '}
            は始まりのない範囲で、「この日時まで」という条件です。
          </p>
          {show('入力された条件だけを追加し、「星」で検索する', () => setCondition({ writing: 'present', input: 'kind' }))}
          <p>「星」を含む6件が表示されました。</p>
          <h3>最終日のイベントが表示されない</h3>
          <p>次に、主催者は8月1日から22日までのイベントを探しました。</p>
          {show('8月1日〜22日で検索する', () => setCondition({ writing: 'present', input: 'to' }))}
          <p>
            22日の18時に始まる星図を読む会が表示されません。終わりの条件は <code>starts_at &lt;= '2027-08-22 09:00'</code>{' '}
            になっていました。<code>2027-08-22</code>{' '}
            のような日付だけの文字列は0時として扱われますが、それは日本時間ではなくUTCの0時です。日本時間では朝の9時になり、その後に始まるイベントは条件に合いません。
          </p>
          <p>最終日を1日分含めるために、終わりを「翌日より前」に直しました。</p>
          <CodeBlock title="app/controllers/events_controller.rb（期間の終わり）" lang="rb" code={extractRegion(nextDay, 'to')} />
          <p>
            <code>to_date</code> は文字列を日付に変換し、<code>next_day</code> は翌日の日付を返します。
          </p>
          {show('終わりを翌日にして、8月1日〜22日で検索する', () => setCondition({ writing: 'next_day', input: 'to' }))}
          <p>
            星図を読む会は表示されました。しかし今度は、23日の4時に始まる夜明け前の木星を見る会が混ざっています。翌日の0時もUTCの0時として扱われ、日本時間では23日の9時より前という条件になったからです。
          </p>
          <p>日付を日本時間の日時に変換してから渡します。</p>
          <CodeBlock title="app/controllers/events_controller.rb（期間）" lang="rb" code={extractRegion(zoned, 'dates')} />
          <p>
            <code>in_time_zone</code>{' '}
            は文字列や日付をアプリのタイムゾーンの日時に変換するRailsのメソッドです。このアプリでは東京に設定しているので、
            <code>"2027-08-22".in_time_zone</code> は日本時間の22日0時になります。
          </p>
          {show('日本時間に直して、8月1日〜22日で検索する', () => setCondition({ writing: 'zoned', input: 'to' }))}
          <p>
            期待どおりの3件になりました。期間の検索を作ったら、最終日の夜に始まるデータと、翌日の早朝に始まるデータの両方で確かめます。最終日の夜だけを調べていたら、翌日の早朝のイベントが混ざることには気づけませんでした。
          </p>
          <h3>「90%」で検索すると「90分」も表示される</h3>
          <p>「晴天率90%の高原で星を見る」を探すために、主催者は「90%」と入力しました。</p>
          {show('日本時間に直した後、「90%」で検索する', () => setCondition({ writing: 'zoned', input: 'percent' }))}
          <p>
            「90分で学ぶ秋の星座」も表示されました。入力した <code>%</code>{' '}
            まで「任意の文字列」という意味で使われ、90の後に何が続く名前にも一致したからです。<code>_</code>{' '}
            にも、任意の1文字という意味があります。プレースホルダーに渡した値がSQLの命令として実行されることはありませんが、
            <code>LIKE</code> の中での記号の意味は変わりません。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb（名前）" lang="rb" code={extractRegion(escaped, 'q')} />
          <p>
            <code>sanitize_sql_like</code> は <code>%</code> と <code>_</code> の前に <code>\</code>{' '}
            を付け、ただの文字として検索できるようにします。第4章のHTMLと同じように、この処理もエスケープと呼びます。実習のSQLで{' '}
            <code>\</code> が2つ並ぶのは、MySQLでは文字列の中の <code>\</code> を2つ重ねて書くためです。
          </p>
          {show('記号をエスケープし、「90%」で検索する', () => setCondition({ writing: 'escaped', input: 'percent' }))}
          <p>「晴天率90%の高原で星を見る」だけが表示されました。</p>
          <Hint>
            <code>LIKE</code> の条件が <code>%</code> で始まるときは、<code>title</code>{' '}
            にインデックスがあっても使われません。この画面では主催者1人の数十件に絞ってから名前を調べるので、このままで足ります。商品が何十万件もある通販の検索では、全文検索用のインデックスや検索専用のサーバーを検討します。
          </Hint>
          <h3>選べる並び順を決めておく</h3>
          <p>
            並び順もURLの <code>sort</code> で選べるようにします。入力を <code>order(params[:sort])</code>{' '}
            と渡すのではなく、選べる値と並び順の組み合わせを決めておきます。
          </p>
          <CodeBlock
            title="app/controllers/events_controller.rb（並び順）"
            lang="rb"
            code={`${extractRegion(sorted, 'sorts')}\n\n# index アクションの中\n${extractRegion(sorted, 'order')}`}
          />
          <p>
            <code>fetch</code> の2つ目の引数は、キーがないときに使う値です。最後の <code>:id</code>{' '}
            は、開始日時が同じイベントの順番を毎回そろえるために付けました。URLの <code>sort</code>{' '}
            を書き換えて、2つの書き方の結果を比べます。
          </p>
          <Rows
            label="sort の値と並び順"
            columns={['sort の値', 'order(params[:sort]) の結果', 'SORTS から選んだ結果']}
            rows={sortRows()}
          />
          <p>
            Railsは <code>order</code>{' '}
            に渡された文字列を調べ、カラム名か、引数が1つまでの関数の呼び出しに見えなければ例外を発生させます。それでも、テーブルにないカラム名はSQLのエラーになり、
            <code>SLEEP(0.1)</code>{' '}
            は1行ごとに0.1秒待つ処理として実行されました。URLを書き換えるだけで、データベースを長い時間使わせることができます。
            <code>SORTS</code> から選ぶ書き方では、知らない値はすべて「開始が早い順」になります。
          </p>
          <Decision
            label="何も選ばずに検索した場合"
            hint="図書館の蔵書検索で、受け取る館を選ばずに検索した人がいます。どの本を表示しますか。"
            depends="いつも同じ館を使う人が多いか、本があれば遠い館へも行く人が多いかで決めます。検索の記録から、館を選び直した人の割合を調べると判断できます。"
            options={[
              [
                'すべての館の本を表示する',
                '探している本があることは分かりますが、遠い館の本も並びます。一覧に館名を表示し、館で絞り込む欄を結果の近くに置きます。',
                true,
              ],
              [
                '前回選んだ館の本だけを表示する',
                'いつもの館を選び直す手間は省けます。ただし、ほかの館にしかない本は「見つかりませんでした」と表示されます。どの館で絞り込んだかと、すべての館で探すリンクを画面に表示します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>解説員の名前で探すと同じイベントが3回並ぶ</h2>
          <p>
            検索欄を使い始めた主催者から「三浦さんが担当するイベントも、同じ欄で探したい」と頼まれました。イベント名か解説員の名前のどちらかに、入力した言葉が含まれていれば表示します。
          </p>
          <p>
            検索条件を追加する処理をメソッドに分けて、書き方を比べます。最初は解説員を結合し、2つの条件を <code>OR</code>{' '}
            でつなぎました。
          </p>
          <CodeBlock title="イベント名か解説員の名前で探す" lang="rb" code={extractRegion(joined, 'keyword')} />
          <p>
            <code>events</code> には主催者自身のイベントである <code>@account.hosted_events</code> を渡します。同じ値を2か所で使うときは、
            <code>?</code> の代わりに <code>:p</code> のような名前を書き、<code>p: pattern</code> と渡します。
          </p>
          {show('結合して、「天体」で探す', () => setGuided({ joining: 'joined', word: '天体' }))}
          <p>
            夜の天体観測会が3回表示され、昨年の天体観測会は表示されません。結合すると、解説員が3人いるイベントは3行に増えます。
            <code>joins</code> は <code>INNER JOIN</code>{' '}
            なので、解説員のいないイベントは名前が一致していても結果に入りません。
          </p>
          <p>
            <code>left_joins</code> に変えて <code>distinct</code>{' '}
            で重複を除くと、この検索では正しい2件になりました。ところが、続けて解説員の名前の順に並べようとすると、MySQLがエラーを返します。重複を除いた後では、どの解説員の名前で並べるかが決まらないからです。増やした行を後から減らす書き方では、並び順などの指定を足すたびに、組み合わせても動くかを調べることになります。
          </p>
          <h3>or でつなぐ2つの Relation</h3>
          <p>
            <code>or</code> は2つの Relation のどちらかに一致する行を探すメソッドです。解説員の名前を調べる右側にだけ{' '}
            <code>joins</code> を付けました。
          </p>
          <CodeBlock title="イベント名か解説員の名前で探す（or）" lang="rb" code={extractRegion(incompatible, 'keyword')} />
          {show('or の右側にだけ joins を付ける', () => setGuided({ joining: 'incompatible', word: '天体' }))}
          <p>
            <code>ArgumentError</code> が発生しました。<code>or</code> の右側には、左側にない <code>joins</code> や{' '}
            <code>limit</code> などを付けられません。違ってよいのは <code>where</code> の条件です。
          </p>
          <h3>関連先の条件をサブクエリで渡す</h3>
          <p>
            そこで、名前が一致する解説員の割り当てからイベントIDを選び、そのIDを条件に使います。解説員の名前で探す条件はモデルのスコープにしました。
          </p>
          <CodeBlock title="app/models/guide.rb" lang="rb" code={extractRegion(models, 'named')} />
          <CodeBlock title="イベント名か解説員の名前で探す（サブクエリ）" lang="rb" code={extractRegion(everyone, 'keyword')} />
          <p>
            <code>merge(Guide.named(word))</code>{' '}
            は結合した解説員に名前の条件を付けます。<code>select(:event_id)</code> が返すのは、割り当ての <code>event_id</code>{' '}
            だけを選ぶ Relation です。
          </p>
          <p>
            この Relation を <code>where(id: guided)</code> に渡すと、SQLは1つのままで、条件が <code>id IN (SELECT …)</code>{' '}
            の形になります。このように、SQLの中に書いた別の <code>SELECT</code>{' '}
            をサブクエリと呼びます。結合しないので、解説員が何人いてもイベントの行は増えません。
          </p>
          {show('or の右側を Event から始め、「三浦」で探す', () => setGuided({ joining: 'everyone', word: '三浦' }))}
          <p>
            夜の天体観測会のほかに、別の主催者が担当する写真教室も表示されました。SQLを見ると、<code>organizer_id = 4</code> は{' '}
            <code>OR</code> の左側の条件とだけ組み合わされています。右側を <code>Event</code>{' '}
            から始めたので、右側には主催者の条件が付いていません。公開前のイベントでも、名前がほかの主催者に見えてしまいます。
          </p>
          <p>
            右側も <code>events</code> から始めます。
          </p>
          <CodeBlock title="メソッドの最後の行" lang="rb" code={lastLine} />
          {show('左右とも events から始め、「三浦」で探す', () => setGuided({ joining: 'own', word: '三浦' }))}
          <p>
            <code>organizer_id = 4</code> が <code>OR</code>{' '}
            のかっこの外に移り、どちらの条件で見つかったイベントにも使われるようになりました。
          </p>
          <p>
            <code>or</code> を使うPRをレビューするときは、右側が何から始まっているかを確認します。<code>Event.where</code>{' '}
            のようにモデルから始まっていれば、左側にある主催者の条件が右側にも必要です。コンソールで Relation の <code>to_sql</code>{' '}
            を表示すると、<code>OR</code>{' '}
            がどのかっこの中にあるかを確かめられます。テストには、別の主催者が担当していて、検索する言葉に一致するイベントを1件入れます。
          </p>
          <Decision
            label="会議名か参加者の名前で探す"
            hint="会議室の予約一覧で、会議名か参加者の名前から予約を探せるようにします。1件の予約には平均8人の参加者がいます。どのように検索しますか。"
            options={[
              [
                '参加者の名前に一致する予約のIDを、サブクエリで渡す',
                '予約の行は増えないので、件数や並び順の指定をそのまま足せます。一覧に参加者の名前も表示するなら、検索とは別に includes で読み込みます。',
                true,
              ],
              [
                '参加者を結合し、distinct で重複を除く',
                '予約は正しく表示されます。ただし、1件の予約を平均8行に増やしてから1行に戻します。並び順などの指定を足すたびに、distinct と組み合わせても動くかを調べます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>担当のない解説員を探すと0件になる</h2>
          <p>
            天体観測会の準備が進み、進行表の行ごとに担当する解説員を決めることになりました。<code>schedule_items</code> に{' '}
            <code>guide_id</code> を追加し、担当が決まっていない行は <code>NULL</code>{' '}
            にします。主催者は片付けを頼むために、まだ何も担当していない解説員を探しています。
          </p>
          <CodeBlock title="担当のない解説員を探す" lang="rb" code="Guide.where.not(id: ScheduleItem.select(:guide_id))" />
          <p>進行表で担当になっている人のIDをサブクエリで選び、それ以外の解説員を探す書き方です。</p>
          {show('受付の担当が未定のときに探す', () => setMissing({ target: 'guides', rest: 'left' }))}
          <p>
            三浦さんと藤田さんは何も担当していないのに、1人も見つかりません。実習の表にあるほかの2つの書き方では、2人とも見つかりました。
          </p>
          <p>
            サブクエリの結果には、受付の行の <code>NULL</code>{' '}
            が含まれています。三浦さんのIDの3がこの中にあるかを、MySQLに計算させました。
          </p>
          <Rows
            label="NULLを含む比較の結果"
            columns={['式', 'MySQLの結果']}
            rows={Object.entries(searchData.nulls).map(([code, value]) => [code, value === null ? 'NULL' : String(value)])}
          />
          <p>
            1が真、0が偽です。<code>NULL</code> は値が分からないことを表すので、3と <code>NULL</code>{' '}
            が同じかどうかも決められず、比較の結果は <code>NULL</code> になります。<code>NOT IN</code>{' '}
            が真になるのは、かっこの中のどの値とも違うときだけです。結果が決まらない比較が1つ残ると、真とは言えないので{' '}
            <code>NULL</code> を返します。<code>WHERE</code> は条件が真の行だけを選ぶため、三浦さんも藤田さんも見つかりません。
          </p>
          <h3>where.missing と NOT EXISTS</h3>
          <p>
            <code>where.missing(:schedule_items)</code> は関連する行がないレコードを探すメソッドです。発行されたSQLは{' '}
            <code>LEFT JOIN</code> で <code>schedule_items</code> を結合し、相手の行がない解説員だけを選んでいます。第37章では同じ結合を使って、予約のないイベントを0件と数えました。
          </p>
          <p>
            <code>NOT EXISTS</code> はかっこの中の <code>SELECT</code>{' '}
            が1行も返さないときに真になります。行があるかどうかだけを調べるので、<code>SELECT</code>{' '}
            の後には何を書いても結果は同じです。1と書くのが慣習になっています。
          </p>
          <p>
            かっこの中の <code>guides.id</code>{' '}
            は外側のSQLで調べている解説員のIDです。「この解説員が担当する行があるか」を1人ずつ調べることになります。外側の行の値を使うサブクエリを、相関サブクエリと呼びます。
          </p>
          {show('三浦さんが受付の担当に決まった後に探す', () => setMissing({ target: 'guides', rest: 'none' }))}
          <p>
            受付の担当が決まると、3つの書き方の結果が同じになりました。開発用のデータに担当が未定の行がなければ、
            <code>NOT IN</code> の間違いには気づけません。
          </p>
          <Hint>
            <code>where.not(id: ScheduleItem.pluck(:guide_id))</code> と書くと、正しい結果になります。<code>pluck</code>{' '}
            はIDの配列を返し、配列に <code>nil</code> があれば、Railsが <code>IS NULL</code>{' '}
            の条件に分けて書くからです。ただし、SQLは2本に増え、IDの数だけ条件も長くなります。<code>NOT IN</code>{' '}
            を使うのは、サブクエリで選ぶカラムに <code>null: false</code> が付いているときだけにします。
          </Hint>
          <h3>予約中の人がいないイベント</h3>
          <p>主催者は予約中の人が1人もいないイベントも探しています。もう一度案内を送るためです。</p>
          {show('キャンセル済みの予約があるときに探す', () => setMissing({ target: 'events', rest: 'left' }))}
          <p>
            <code>where.missing(:reservations)</code>{' '}
            では、星図を読む会が見つかりません。森さんは予約をキャンセルしましたが、キャンセル済みの行はテーブルに残っています。
            <code>where.missing</code> が調べるのは行があるかどうかだけで、<code>status</code> の値は見ていません。
          </p>
          <p>第37章で定義した、予約中の行だけを取得する関連付けを渡します。</p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(models, 'confirmed')} />
          <p>
            <code>where.missing(:confirmed_reservations)</code> のSQLでは、予約中という条件が <code>LEFT JOIN</code> の{' '}
            <code>ON</code> に入り、星図を読む会も見つかりました。このような関連付けがなく、ほかで使う予定もなければ、
            <code>NOT EXISTS</code> のかっこの中に条件を書きます。
          </p>
          <h3>関連する行があるものを探す</h3>
          <p>
            反対に、解説員が決まっているイベントは <code>where.associated(:guide_assignments)</code> で探せます。このメソッドは{' '}
            <code>INNER JOIN</code>{' '}
            を使うので、解説員が3人いる夜の天体観測会は3回返ってきました。1回ずつ表示するときは、前の節と同じようにサブクエリで{' '}
            <code>where(id: GuideAssignment.select(:event_id))</code> と書きます。
          </p>
          <Decision
            label="貸し出されていない本"
            hint="図書館で、貸し出されたことのない本を処分の候補にします。貸し出しの記録は5年で削除しています。where.missing(:loans) で見つかった本を、どのような一覧として職員に渡しますか。"
            options={[
              [
                'この5年間に貸し出されていない本の一覧',
                '検索で調べた内容と一覧の説明が一致します。一度も貸し出されていない本を調べたいなら、記録を削除する前に、貸し出した回数を本の行に残しておきます。',
                true,
              ],
              [
                '一度も貸し出されていない本の一覧',
                '6年前によく借りられていた本も、記録が削除されているので一覧に入ります。関連する行がないことだけでは、記録がなくなったのか、貸し出されなかったのかを区別できません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>残席の条件を追加すると件数の表示でエラーになる</h2>
          <p>
            検索には「残席あり」も必要になりました。画面には見つかった件数と、最初の20件を表示します。60件のイベントと90件の予約を登録し、残席の調べ方を3つ試しました。残席があるのは45件です。
          </p>
          <p>
            1つ目はRubyの <code>select</code> で残席のあるイベントを選ぶ方法です。
          </p>
          {show('Rubyの select で、件数を表示する', () => setVacancy({ way: 'ruby', use: 'count' }))}
          <p>
            45件と正しく数えられました。ただし、数字を1つ表示するために、イベント60行と予約90行をすべて受け取っています。
          </p>
          {show('Rubyの select で、20件だけ表示する', () => setVacancy({ way: 'ruby', use: 'limit(20)' }))}
          <p>
            ブロックを渡した <code>select</code> は配列を返します。配列に <code>limit</code>{' '}
            はないので、例外が発生しました。検索条件や並び順の指定も続けられなくなります。
          </p>
          <p>
            2つ目は予約を結合してイベントごとに数え、<code>having</code> で絞り込む方法です。<code>having</code> は第38章で使った{' '}
            <code>HAVING</code> に条件を渡します。
          </p>
          {show('group と having で、件数を表示する', () => setVacancy({ way: 'having', use: 'count' }))}
          <p>
            20件の一覧は表示できますが、件数を数えるとエラーになりました。<code>count</code> は <code>SELECT</code>{' '}
            で選ぶ内容を件数に変えるため、<code>HAVING</code> から定員のカラムを参照できなくなったからです。
          </p>
          <p>
            「予約が3人未満」のように定員を使わない条件なら、エラーにはなりません。それでも返ってくるのは{' '}
            <code>{'{101=>1, 102=>2, 104=>1, …}'}</code>{' '}
            のように、結合した行をイベントIDごとに数えたハッシュです。画面の「○件」に使うと、数字の代わりにハッシュが表示されます。
          </p>
          <p>
            3つ目は予約中の人数を数えるサブクエリを <code>where</code> に書く方法です。スコープとしてモデルに定義しました。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(models, 'vacant')} />
          <p>
            <code>{'<<~SQL'}</code> から次の <code>SQL</code>{' '}
            までは改行を含む1つの文字列で、この書き方をヒアドキュメントと呼びます。前の節と同じ相関サブクエリで、イベントごとに予約中の人数を数えています。
          </p>
          {show('where とサブクエリで、件数を表示する', () => setVacancy({ way: 'subquery', use: 'count' }))}
          <p>
            件数も20件の一覧も取得できました。件数を数えるときに受け取ったのは1行だけです。
            <code>where</code>{' '}
            に条件を1つ追加しただけなので、ほかの検索条件、並び順、件数を自由に続けられます。検索に条件を足すときは、行を増やしたりまとめたりする前に、
            <code>where</code> だけで書けないかを考えます。
          </p>
          <h3>検索条件を1つのクラスにまとめる</h3>
          <p>
            コントローラーには5つの条件と並び順が並びました。さらに、検索結果をCSVで出力する機能でも同じ条件を使うことになります。条件をコピーせずに済むように、クラスに分けます。
          </p>
          <CodeBlock title="app/queries/event_search.rb（前半）" lang="rb" code={extractRegion(eventSearch, 'fields')} />
          <CodeBlock title="app/queries/event_search.rb（後半）" lang="rb" code={extractRegion(eventSearch, 'results')} />
          <p>
            項目の名前と型は、第45章のフォームオブジェクトと同じ書き方で決めました。保存はせず、<code>results</code>{' '}
            が条件を追加した Relation を返します。検索条件を組み立てて Relation を返すこのようなクラスを、クエリオブジェクトと呼びます。
          </p>
          <p>
            どのイベントから探すかは <code>results</code>{' '}
            の引数で受け取ります。ログインしている人が見てよい範囲はコントローラーで決め、検索のクラスには入力された条件だけを書きます。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(controller, 'index')} />
          <p>
            検索画面を最初に開いたときは、パラメータが1つもありません。<code>params.expect</code>{' '}
            は指定した項目がないと400を返すので、許可した項目だけを取り出す <code>permit</code> を使います。
          </p>
          <CodeBlock title="app/views/events/index.html.erb（検索フォーム。ラベルは省略）" lang="erb" code={formOf(searchView)} />
          <p>
            <code>form_with</code> に <code>@search</code> を渡すと、検索した後も入力した値が各欄に残ります。
            <code>scope: ""</code> は、URLに付く名前を <code>event_search[q]</code> から <code>q</code> に短くする指定です。
          </p>
          <p>
            日付の扱いも変わりました。URLを <code>to=2027-02-30</code> や <code>to=あした</code>{' '}
            に書き換えても、<code>:date</code> 型の項目は <code>nil</code> になり、終わりの条件を付けずに検索します。最初の節のように文字列に{' '}
            <code>in_time_zone</code> を呼び出すと、前者は3月2日になり、後者は <code>nil</code>{' '}
            が返って <code>NoMethodError</code> が発生しました。
          </p>
          <h3>スコープとクラスの使い分け</h3>
          <p>検索条件を書く場所は、使う画面の数と、業務での呼び名があるかどうかで決めます。</p>
          <Rows
            label="検索条件を書く場所"
            columns={['検索条件', '書く場所', '理由']}
            rows={[
              ['残席がある', 'モデルのスコープ', '業務で使う呼び名があり、募集ページや通知でも同じ意味で使う'],
              ['検索画面の名前、期間、並び順', '検索のクラス', '画面の入力に合わせた条件で、まとめて変更することが多い'],
              ['1か所でしか使わない短い条件', 'コントローラー', '別のファイルを開かずに読める'],
            ]}
          />
          <p>
            画面の入力まですべてスコープにすると、<code>Event</code> に <code>title_like</code> や <code>starts_until</code>{' '}
            のようなメソッドが増えていきます。どの画面で使っているかを調べないと、変更も削除もできなくなります。
          </p>
          <Hint>
            既存のアプリでは、検索画面にRansackというgemを使っていることもあります。<code>title_cont</code>{' '}
            のように、カラムの名前と条件をつなげたパラメータの名前から検索条件を作るgemです。検索してよいカラムは、モデルの{' '}
            <code>ransackable_attributes</code>{' '}
            に書きます。ここに書いたカラムは、画面に入力欄がなくても、URLを書き換えれば条件に使えます。知られては困る値のカラムは書きません。
          </Hint>
          <h3>条件に合わないデータでテストする</h3>
          <p>次の2つのテストはどちらも期間の終わりを調べています。</p>
          <CodeBlock title="spec/queries/event_search_spec.rb（合うイベントだけ）" lang="rb" code={extractRegion(matchesOnly, 'to')} />
          <CodeBlock title="spec/queries/event_search_spec.rb（合わないイベントも作る）" lang="rb" code={extractRegion(searchSpec, 'to')} />
          <p>
            <code>create_event</code> はイベントを保存し、<code>search</code>{' '}
            は検索結果を返すメソッドです。種類と残席のテストも同じように2通り書きました。検索のクラスから条件を1行ずつ削除して、失敗したテストを数えます。
          </p>
          <Rows
            label="検索条件を削除したときに失敗したテスト"
            columns={['削除した条件', '合うイベントだけを作る3件', '合わないイベントも作る5件']}
            rows={mutationRows()}
          />
          <p>
            合うイベントだけを作ったテストは、条件を削除しても1件も失敗しませんでした。検索条件を追加するときは、次のデータを用意してから書き始めます。
          </p>
          <Rows
            label="検索条件ごとに用意するデータ"
            columns={['追加する条件', '用意するデータ', '見つけられる間違い']}
            rows={[
              ['選択肢', '「すべて」のまま送信した入力', '空の値が条件になる'],
              ['期間', '最終日の夜と、翌日の早朝に始まるもの', '最終日が抜ける、翌日の分が混ざる'],
              ['名前', '% を含む言葉と、よく似た別の名前', '記号が任意の文字列として扱われる'],
              ['関連先の条件', '関連する行が0件、1件、3件のもの', '結果から抜ける、何回も表示される'],
              ['or でつないだ条件', '別の主催者のデータ', '見てはいけない行が表示される'],
            ]}
          />
          <Hint>
            <code>Event.arel_table[:title].matches("%星%")</code>{' '}
            のように、Rubyの式でSQLを組み立てる例を見かけることがあります。これはActive Recordの内部で使われているArelというライブラリです。Railsの公式の資料に載っているのは{' '}
            <code>Arel.sql</code> だけで、ほかのメソッドはバージョンを上げたときに変わる可能性があります。<code>where</code>{' '}
            に渡す文字列で書ける条件には使いません。
          </Hint>
          <Decision
            label="注文一覧の期間の条件"
            hint="通販サイトの管理画面で、注文の一覧に「注文日の期間」という条件を1つ追加します。検索のクラスを作りますか。"
            options={[
              [
                '検索のクラスを作る',
                '2つの日付のためにクラスとテストが増え、一覧のコードを読む人は2つのファイルを開くことになります。条件が増えるか、別の画面でも使うことが決まっているなら、先に分けておく方法もあります。',
                false,
              ],
              [
                'コントローラーに書く',
                '一覧のコードを読むだけで、どの注文が表示されるかが分かります。支払い方法や配送状況の条件も増えてきたら、テストを書いてからクラスに移します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>日ごとの申し込みを数える</h2>
          <p>
            主催者はチラシを配った後に申し込みが増えたかを調べるため、日ごとの件数を知りたいそうです。実習では8件の予約をSQLで集計します。ブラウザの中のSQLiteで実行し、同じ集計をRailsとMySQLで実行した記録と結果を比べます。
          </p>
          {show('日ごとの件数のSQLを開く', () => open('daily'))}
          <p>
            「SQLを実行」を押すと、7月5日が2件、6日が3件、8日が3件になります。<code>created_at</code>{' '}
            はUTCで保存されているので、SQLiteの <code>date(created_at, '+9 hours')</code>{' '}
            で9時間を足し、日本時間の日付にしてから数えています。
          </p>
          <p>
            <code>date(created_at)</code>{' '}
            に書き換えて、もう一度実行してください。5日が3件、6日が2件に変わります。予約番号3の青木 葵さんが申し込んだのは7月6日の8時20分ですが、UTCではまだ5日だからです。
          </p>
          <p>Railsでは次のように書きます。</p>
          <CodeBlock title="日ごとの件数" lang="rb" code={extractRegion(reports, 'daily')} />
          <p>
            MySQLでは <code>CONVERT_TZ</code> で日本時間に直します。この式を <code>order</code>{' '}
            に渡すと最初の節の表にある <code>UnknownAttributeReference</code> が発生するので、<code>Arel.sql</code>{' '}
            で包みました。安全なSQLだと開発者が確認したことを示すメソッドなので、ユーザーの入力を入れてはいけません。
          </p>
          <p>
            申し込みがなかった7月7日は、数える行がないので結果にも出ません。グラフに0件の日も表示するなら、Rubyで補います。
          </p>
          <CodeBlock title="0件の日も含める" lang="rb" code={extractRegion(reports, 'filled')} />
          <h3>行を減らさずに累計を計算する</h3>
          <p>主催者はその日までの合計も並べて表示したいと考えています。</p>
          {show('累計のSQLを開く', () => open('running'))}
          <p>
            先頭の <code>WITH daily AS (…)</code>{' '}
            は日ごとの件数を数えるSQLに <code>daily</code> という名前を付けています。後の <code>SELECT</code>{' '}
            ではこの名前をテーブルと同じように使えます。この書き方を共通テーブル式（CTE）と呼びます。
          </p>
          <p>
            <code>SUM(total) OVER (ORDER BY day)</code> は日付の順に、その行までの <code>total</code>{' '}
            を合計します。実行すると、累計は2、5、8になります。<code>GROUP BY</code>{' '}
            は複数の行を1行にまとめますが、<code>OVER</code>{' '}
            を付けた関数は行を減らさず、ほかの行も使って計算した値を各行に付けます。これをウィンドウ関数と呼びます。
          </p>
          <h3>イベントごとに最新の1件を選ぶ</h3>
          <p>イベントの一覧には最後に申し込んだ人の名前も表示することになりました。</p>
          {show('イベントごとに番号を付けるSQLを開く', () => open('numbered'))}
          <p>
            <code>ROW_NUMBER()</code> は行に1から順番に番号を付けるウィンドウ関数です。<code>PARTITION BY event_id</code>{' '}
            を付けると、イベントごとに1から数え直します。<code>created_at</code> の新しい順に並べたので、実行すると、どのイベントも最新の予約が1番になります。
          </p>
          <p>
            星図を読む会（イベントID 9）では、青木 葵さんと森さんが同じ時刻に申し込みました。<code>id DESC</code>{' '}
            も書いておかないと、どちらが1番になるかは決まりません。
          </p>
          {show('最新の1件だけを選ぶSQLを開く', () => open('latest'))}
          <p>
            番号を付けた結果に <code>ranked</code> という名前を付け、<code>position = 1</code>{' '}
            の行だけを選んでいます。実行して3件になることを確かめたら、<code>position &lt;= 2</code>{' '}
            に変えてください。イベントごとに2件ずつ、6件が表示されます。
          </p>
          <p>
            <code>WHERE</code> に <code>ROW_NUMBER()</code>{' '}
            を直接書くと、MySQLはエラーを返します。ウィンドウ関数を計算するのは、<code>WHERE</code>{' '}
            で行を選んだ後だからです。そのため、番号を付けるSQLと、番号で選ぶSQLを分けています。
          </p>
          <p>
            <code>GROUP BY event_id</code> と <code>MAX(created_at)</code>{' '}
            でも、最新の日時は分かります。しかし、同じ <code>SELECT</code> に <code>name</code>{' '}
            を書くとMySQLはエラーを返しました。まとめた行のうち、どの行の名前を返すかが決まらないからです。エラーの文は{' '}
            <code>{searchData.reports.grouped.message.match(/Expression .*? GROUP BY clause/)![0]}</code>{' '}
            で始まります。<code>sql_mode</code> から <code>ONLY_FULL_GROUP_BY</code>{' '}
            を外すとエラーは出なくなりますが、天体観測会には{searchData.reports.latest[0][1]}さんの申し込みの日時と、
            {searchData.reports.loose[0][1]}さんの名前が一緒に返ってきました。設定は変えずに、SQLを直します。
          </p>
          <CodeBlock title="Railsで最新の1件を選ぶ" lang="rb" code={extractRegion(reports, 'latest')} />
          <p>
            <code>with</code> は Relation に名前を付けて <code>WITH</code> に渡すメソッドです。<code>from</code> で、
            <code>ranked</code> の結果を <code>reservations</code>{' '}
            という名前で読み込んでいます。返ってくるのは予約のオブジェクトなので、<code>reservation.name</code>{' '}
            のようにふだんと同じメソッドを使えます。共通テーブル式とウィンドウ関数はMySQL 8.0から、<code>with</code>{' '}
            はRails 7.1から使えます。
          </p>
          <h3>has_one はすべての予約を受け取る</h3>
          <p>後輩はSQLを書かずに関連付けで最新の1件を取得するPRを出しました。</p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(latestReservation, 'has_one')} />
          <p>
            <code>Event.includes(:latest_reservation)</code>{' '}
            で読み込むと、画面には正しい名前が表示されます。予約を{searchData.preload.reservations}
            件に増やし、3つのイベントの最新の予約を取得したときに、MySQLから受け取った行数を調べました。
          </p>
          <Rows
            label="受け取った予約の行数"
            columns={['書き方', '受け取った予約の行数']}
            rows={[
              ['includes(:latest_reservation)', `${searchData.preload.sql[1].rows}行`],
              ['ROW_NUMBER で選ぶ', `${searchData.preload.latest.rows}行`],
            ]}
          />
          <p>
            <code>includes</code>{' '}
            は3つのイベントの予約をすべて受け取り、その後でイベントごとに1件を選んでいます。画面の表示は同じなので、予約が少ない開発環境では違いに気づきにくい書き方です。
          </p>
          <p>
            計算をSQLに書くかRubyに書くかは、受け取る行数で判断します。最新の1件のように、多くの行から少しだけを使う計算はSQLに書きます。日ごとの件数は1年分でも365行なので、累計をRubyで足しても構いません。0件の日もRubyで補うなら、続けて足すほうが処理を追いやすくなります。
          </p>
          <Decision
            label="商品ごとの最新の入荷日"
            hint="倉庫の商品一覧に、商品ごとの最新の入荷日を表示します。入荷の記録は1商品あたり数千件あります。どのように取得しますか。"
            options={[
              [
                'GROUP BY と MAX で日付を求める',
                '商品ごとの最新の日付は1つに決まるので、短いSQLで足ります。担当者の名前も表示することになったら、どの行の名前かを決めるために ROW_NUMBER に変えます。',
                true,
              ],
              [
                'ROW_NUMBER で最新の1行を選ぶ',
                '数量や担当者も表示するなら、同じ行の値をまとめて取得できます。必要なのが日付だけなら、読む人は番号の付け方まで確認することになります。',
                false,
              ],
            ]}
          />
          <p>
            主催者は残席のあるイベントを探し、申し込みの増え方も確かめられるようになりました。ところが市民センターから、8月21日は工事で使えないかもしれないと連絡があり、天体観測会の新しい申し込みの受付を停止することになります。停止したはずなのに予約が1件増えた理由を、次の章で調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
