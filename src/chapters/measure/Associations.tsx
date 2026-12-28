import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { CheckLab, NeedLab, PageLab, WayLab, type CheckView, type NeedView, type PageView, type WayView } from './AssociationsLab'
import { codeOf, needWays, readOf, relationData, sent, sum } from '../../labs/measure/associations'
import history from '../../../examples/associations/views/rosters/_history.html.erb?raw'
import self from '../../../examples/associations/views/rosters/_self.html.erb?raw'
import spec from '../../../examples/associations/roster_queries_spec.rb?raw'

const n = (v: number) => v.toLocaleString('ja-JP')
const [names, counts, any] = [needWays('names'), needWays('counts'), needWays('any')]
const [apart, joined] = [readOf('all', 'preload', 300), readOf('all', 'eager_load', 300)]
const actorPage = relationData.pages.actor['300']
const cached = actorPage.queries.reduce((n, q) => n + q.cached, 0)

export function Associations({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [page, setPage] = useState<PageView>({ show: 'history', early: 'each', count: 3 })
  const [way, setWay] = useState<WayView>({ scope: 'all', way: 'includes' })
  const [need, setNeed] = useState<NeedView>({ need: 'names', scale: 'bytes' })
  const [check, setCheck] = useState<CheckView>({ version: 'forgot', finder: 'none' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <PageLab view={page} select={setPage} />
        ) : tab === 1 ? (
          <WayLab view={way} select={setWay} />
        ) : tab === 2 ? (
          <NeedLab view={need} select={setNeed} />
        ) : (
          <CheckLab view={check} select={setCheck} />
        )}
      </Panel>
      <Reading id="79" tab={tab}>
        <>
          <h2>300人の名簿を開くと、SQLが{sent('actor', 'each', 300)}本実行された</h2>
          <p>
            主催者のもとに「いつ申し込んだか、いつ名前を変更したかを知りたい」という問い合わせが続いています。そこで、名簿に予約の変更履歴も表示することにしました。担当者が追加したのは、予約ごとに変更履歴を並べる次のコードです。
          </p>
          <CodeBlock title="app/views/rosters/_ticket.html.erb" lang="erb" code={history} />
          <p>
            3人のイベントで名簿を開くと、すぐに表示されました。実習の表はそのときに実行されたSQLの内訳です。予約の一覧を取得するSQLは1本ですが、変更履歴を取得するSQLは3本あります。人数が増えると、この本数はどう変わるでしょうか。
          </p>
          {show('300人の名簿を開く', () => setPage({ show: 'history', early: 'each', count: 300 }))}
          <p>
            変更履歴を取得するSQLが300本に増えました。<code>changes_log</code>{' '}
            は予約から変更履歴への関連付けです。その中身が初めて必要になったときに、Active RecordがSQLを発行します。名簿では予約ごとに1回ずつ使うので、人数と同じ本数になります。
          </p>
          <p>
            このように、一覧を取得する1本のSQLに加えて、一覧のN行それぞれに対してSQLが実行される問題をN+1クエリと呼びます。第37章で、イベントごとに予約数を数えたときにも起きていました。
          </p>
          <h3>変更した人のメールアドレスも表示する</h3>
          <p>
            誰が変更したのかも分かるように、<code>change.actor.email</code> を追加しました。
          </p>
          {show('操作した人も表示する', () => setPage({ show: 'actor', early: 'each', count: 300 }))}
          <p>
            変更履歴は全部で500行あり、その1行ごとに会員を検索しています。ただし、500回の検索のうち{cached}
            回はMySQLでSQLを実行していません。Railsは1つのリクエストを処理している間、SELECTの結果をメモリに保持し、同じSQLが発行されたときは保持した結果を返します。この仕組みをクエリキャッシュと呼びます。主催者が名前を変更した{cached}
            行では、毎回同じ会員を検索するので、クエリキャッシュの結果が使われました。表の「会員を1人ずつ検索」が301本なのは、残りの300本に、ログインしている主催者を取得する1本を足しているからです。
          </p>
          <p>
            ログには <code>{actorPage.log}</code> と出力されています。{cached + sent('actor', 'each', 300)}回のうち{cached}
            回はクエリキャッシュから返した分なので、MySQLで実行されたSQLは{sent('actor', 'each', 300)}本です。
          </p>
          <Hint>
            クエリキャッシュが保持する結果は、Rails 8.1のデフォルトの設定では100種類のSQLまでです。同じリクエストの中で <code>INSERT</code> や <code>UPDATE</code>{' '}
            を実行すると、保持していた結果は破棄されます。N+1クエリを解消する方法としては使えません。
          </Hint>
          <p>
            1本ずつは短い時間で終わるSQLでも、MySQLとの通信にかかる時間が本数の分だけ積み重なります。本番環境では、PumaとMySQLが別のサーバーで動いています。1往復に0.5ミリ秒かかると仮定すると、604本では通信だけで約0.3秒です。
          </p>
          <h3>必要な関連データをまとめて読み込む</h3>
          <p>
            名簿で変更履歴と操作した人を使うことは、予約を検索する時点で分かっています。そこで、使う関連付けを <code>includes</code>{' '}
            で指定します。
          </p>
          <CodeBlock title="app/controllers/rosters_controller.rb" lang="rb" code={codeOf('actor')} />
          {show('まとめて読み込むコードに切り替える', () => setPage({ show: 'actor', early: 'early', count: 300 }))}
          <p>
            300本あった変更履歴のSQLが1本になりました。<code>WHERE booking_changes.reservation_id IN (34, 35, …)</code>{' '}
            のように、300件の予約のIDをまとめて指定しているからです。操作した人も1本のSQLで取得しています。画面全体のSQLは3人でも300人でも6本です。このように、関連データを使う前にまとめて読み込むことをeager loadingと呼びます。必要になってから読み込む遅延読み込み（第32章）とは反対の動作です。
          </p>
          <p>
            <code>changes_log: :actor</code>{' '}
            は「変更履歴と、それぞれの変更をした人」という意味です。<code>changes_log</code>{' '}
            だけを指定すると、操作した人を取得するSQLは変更履歴の行ごとに実行されます。
          </p>
          <Decision
            label="担当医の名前を追加した予約一覧"
            hint="病院の受付システムで、当日の予約80件の一覧に担当医の名前を追加しました。開発環境には予約が3件しかありません。デプロイする前に何を確認しますか。"
            options={[
              [
                '予約を増やして一覧を開き直し、SQLの本数が増えるかを調べる',
                '3件のときと30件のときで本数が違えば、N+1クエリが起きています。担当医をまとめて読み込むように修正し、件数を変えても同じ本数になることを確認します。',
                true,
              ],
              [
                '開発環境で一覧を開き、遅くないことを確認する',
                '3件なら、担当医を検索するSQLが増えても3本だけです。80件のときに何本になるかが分からないまま、受付が混み合う朝を迎えることになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>includesに条件を追加すると、変更履歴の一部が消えた</h2>
          <p>
            eager loadingに使うメソッドには、<code>includes</code>、<code>preload</code>、<code>eager_load</code>{' '}
            の3つがあります。まず全員の名簿で、実行されるSQLの違いを比べます。
          </p>
          {show('eager_loadで全員の名簿を取得する', () => setWay({ scope: 'all', way: 'eager_load' }))}
          <p>
            <code>includes</code> と <code>preload</code> は予約と変更履歴を別々のSQLで取得します。<code>eager_load</code>{' '}
            は2つのテーブルを <code>LEFT OUTER JOIN</code> で結合し、1本のSQLで取得します。
          </p>
          <p>
            SQLが1本になっても、処理が軽くなるとは限りません。結合した結果には変更履歴の数だけ行があり、変更履歴が3件ある人の予約は、同じデータが3回送られてくるからです。300人のイベントでは、受信したデータが{n(apart.bytes!)}バイトから{n(joined.bytes!)}
            バイトに増えました。
          </p>
          <Rows
            label="関連付けを扱う4つのメソッド"
            columns={['メソッド', '発行するSQL', '関連データ']}
            rows={[
              ['preload', '関連付けごとに別のSQLを発行する', '読み込む'],
              ['eager_load', 'LEFT OUTER JOINを使った1本のSQLを発行する', '読み込む'],
              ['includes', 'preloadと同じ。whereのハッシュで関連先のカラムを指定すると、eager_loadと同じになる', '読み込む'],
              ['joins', 'INNER JOINで予約を絞り込む', '読み込まない'],
            ]}
          />
          <h3>名前を変更した人だけを表示する</h3>
          <p>
            問い合わせの多くは名前を変更した人に関するものでした。そこで、その人だけを表示する名簿も作ります。検索条件に、変更履歴の種類（<code>action</code>）を追加しました。
          </p>
          {show('includesに条件を追加する', () => setWay({ scope: 'renamed', way: 'includes' }))}
          <p>
            伊藤さんが表示されました。ところが、変更履歴に最初の「予約」がありません。<code>WHERE</code>{' '}
            は結合した後の行から、<code>renamed</code>{' '}
            の行だけを残します。申し込んだときの行は取得されず、名前を変更した2件だけが伊藤さんの変更履歴として読み込まれました。エラーも警告も出ません。
          </p>
          {show('joinsに変更する', () => setWay({ scope: 'renamed', way: 'joins' }))}
          <p>
            <code>joins</code>{' '}
            に変更すると変更履歴はそろいましたが、今度は伊藤さんが2回表示されました。名前を2回変更したので、結合した結果も2行になるからです。<code>joins</code>{' '}
            は変更履歴を読み込まないので、N+1クエリも残っています。
          </p>
          {show('preloadに変更する', () => setWay({ scope: 'renamed', way: 'preload' }))}
          <p>
            <code>preload</code>{' '}
            ではエラーになりました。予約を取得するSQLには変更履歴のテーブルが含まれていないので、そのカラムを条件に使えません。
          </p>
          <h3>予約を絞り込む条件をサブクエリに書く</h3>
          <p>
            表示したいのは「名前を変更したことがある人」の予約と、その予約のすべての変更履歴です。予約を絞り込む条件と、変更履歴の読み込みを分けて書きます。条件は第46章と同じサブクエリです。
          </p>
          {show('サブクエリで絞り込む', () => setWay({ scope: 'renamed', way: 'apart' }))}
          <p>
            名簿が正しく表示されました。名前を変更した予約のIDを <code>IN</code>{' '}
            の中のサブクエリで取得し、そのIDの予約だけに絞り込んでいます。予約のテーブルに変更履歴を結合しないので、名前を何回変更した人も1回だけ表示されます。変更履歴を取得するSQLには条件を付けていないので、絞り込んだ予約のすべての変更履歴を取得できました。
          </p>
          <h3>読み込み済みの変更履歴をもう一度検索しない</h3>
          <p>
            30人の名簿で変更履歴を <code>includes</code> で読み込み、ビューでの使い方だけを変えて、SQLの本数を数えました。
          </p>
          <Rows
            label="変更履歴の使い方と、実行されたSQLの本数"
            columns={['ビューのコード', '30人の名簿で実行されたSQL']}
            rows={relationData.after.map(([code, count]) => [String(code), `${count}本`])}
          />
          <p>
            どの書き方でも、予約の一覧と変更履歴を取得する2本のSQLは実行されます。<code>size</code>、ブロックを渡した <code>select</code>、<code>max_by</code>{' '}
            は読み込み済みの変更履歴をRubyで処理するので、SQLは2本のままです。<code>count</code>、<code>where</code>、<code>order</code>{' '}
            は新しい検索になるので、さらに予約ごとに1本ずつ実行されます。
          </p>
          <Decision
            label="延滞があるユーザーの一覧"
            hint="図書館の貸し出しシステムで、延滞している本があるユーザーの一覧を作ります。延滞していない本も含めて、そのユーザーが借りている本をすべて表示する仕様です。User.includes(:loans).where(loans: { overdue: true }) と書きました。どうしますか。"
            options={[
              [
                '延滞があるユーザーを正しく絞り込めているので、このまま使う',
                '一覧には延滞している本しか表示されません。窓口の担当者は、ほかに借りている本がないと判断して案内します。',
                false,
              ],
              [
                'ユーザーを絞り込む条件をサブクエリに移し、借りている本は条件を付けずに読み込む',
                '延滞があるユーザーが1回ずつ表示され、借りている本もすべて表示されます。本を3冊借りているユーザーのデータを用意し、冊数まで確認するテストも追加します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名札を作るだけなのに、予約の備考まで取得していた</h2>
          <p>
            当日の受付で渡す名札を印刷します。使うのは300人の名前だけです。最初のコードは予約を読み込み、<code>name</code>{' '}
            を順に取り出していました。実習のグラフではMySQLから受信したデータ量を書き方ごとに比べています。グラフの下のコードの <code>tickets</code> は、<code>event.reservations.confirmed</code>{' '}
            で取得した予約の一覧です。
          </p>
          <p>
            予約のすべてのカラムを取得すると、受信したデータは{n(names[0].value.bytes)}
            バイトでした。備考や申し込んだ日時など、名札に使わない値も含まれているからです。<code>select</code>{' '}
            でIDと名前だけを指定すると、{n(names[1].value.bytes)}バイトに減りました。
          </p>
          {show('作成したモデルの数を比べる', () => setNeed({ need: 'names', scale: 'models' }))}
          <p>
            <code>select</code> でカラムを減らしても、予約のモデルは300個作成されます。<code>pluck</code>{' '}
            は値の配列を返し、モデルを作成しません。モデルのメソッドを使わず、値を出力するだけの処理に向いています。
          </p>
          <p>
            <code>select</code>{' '}
            で取得した予約をほかの処理に渡すときは、カラムの不足に注意します。IDだけを取得した予約で <code>name</code>{' '}
            を呼び出すと、次の例外が発生しました。
          </p>
          <CodeBlock title="取得していないカラムを使ったときの例外" lang="txt" code={relationData.missing.replace(': ', ':\n  ')} />
          <h3>変更履歴の件数だけを取得する</h3>
          <p>変更履歴の中身は表示せず、1人ごとの件数だけを名簿に表示する場合も調べます。</p>
          {show('件数の取得方法を比べる', () => setNeed({ need: 'counts', scale: 'sent' }))}
          <p>
            1人ずつ <code>count</code> を呼び出すと、SQLは{counts[1].value.sent}本になりました。変更履歴を読み込んでから数えると{counts[0].value.sent}
            本で済みますが、数えるためだけに{counts[0].value.models}個のモデルを作成しています。<code>group</code>{' '}
            を使って予約ごとに集計すると、1本のSQLで件数だけを取得できます。「比べる値」を切り替えて、受信したデータ量も確認してください。
          </p>
          <p>
            <code>group</code>{' '}
            の結果には、変更履歴が1件もない予約のIDは含まれません。集計した結果を <code>counts</code>{' '}
            に代入し、表示するときは <code>counts.fetch(ticket.id, 0)</code> のように書いて、IDが見つからなければ0を返すようにします。
          </p>
          <h3>該当する行があるかどうかだけを調べる</h3>
          <p>名前を変更した人が1人でもいれば、名簿に主催者への案内を表示します。</p>
          {show('名前を変更した人がいるかを調べる', () => setNeed({ need: 'any', scale: 'rows' }))}
          <p>
            行を取得して調べると、{any[0].value.rows}行を受信しました。<code>count</code> と <code>exists?</code>{' '}
            では、どちらも1行です。ただし、MySQLの内部の処理は違います。<code>count</code>{' '}
            は該当する行をすべて数えますが、<code>exists?</code> はSQLに <code>LIMIT 1</code>{' '}
            を付けるので、1行見つかった時点で検索が終わります。この違いは取得した行数を見ても分かりません。MySQLが読み取った行数を調べる方法は、次の章で扱います。
          </p>
          <h3>表示する内容を見直してSQLを減らす</h3>
          <p>
            操作した人のメールアドレスを何に使うのか、主催者に確認しました。知りたいのは、参加者本人と主催者のどちらが変更したかだけでした。それなら、予約の <code>account_id</code>{' '}
            と変更履歴の <code>actor_id</code> を比べるだけで判定できます。
          </p>
          <CodeBlock title="app/views/rosters/_ticket.html.erb" lang="erb" code={self} />
          <p>
            操作した人を取得するSQLがなくなり、300人の名簿で実行されるSQLは{sum(relationData.fixed.self['300'].queries, 'count')}
            本になりました。メールアドレスも画面に出なくなるので、名簿を見る人に表示する個人情報も減ります。
          </p>
          <Decision
            label="10万件の注文をCSVに出力する"
            hint="通販サイトの注文10万件について、注文番号と金額だけをCSVに出力します。注文の明細は使いません。どう取得しますか。"
            options={[
              [
                '注文番号と金額の2つのカラムだけを取得する',
                '明細を取得しないので行数が減り、1行のデータ量も小さくなります。それでも10万件を1つの配列に入れるとメモリを多く使うので、第60章のfind_eachのように1,000件ずつ取得します。カラムを2つに絞って1,000件ずつ取得する書き方は、次の章で扱います。',
                true,
              ],
              [
                '注文と明細をincludesで読み込み、必要な値を取り出す',
                'SQLの本数は少なくて済みますが、使わない明細を何十万行も取得し、すべてモデルに変換します。その間、サーバーのメモリを大量に使います。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>表示する項目を1つ追加したら、N+1クエリが再発した</h2>
          <p>
            名簿のSQLを減らしても、その後の変更でまた増えることがあります。実習に表示しているのは、変更履歴だけを <code>includes</code>{' '}
            に指定した名簿に、別の担当者が「操作した人」の表示を追加したときの結果です。ステータスコードは200で、画面も正しく表示されています。
          </p>
          <p>
            違うのはログに出力されたSQLの本数だけです。30人の名簿では55回の検索を行い、そのうち20回はクエリキャッシュから返したので、MySQLで実行されたSQLは35本です。変更をレビューする人が毎回ログを確認するとは限りません。
          </p>
          <h3>strict_loadingで遅延読み込みを禁止する</h3>
          <p>
            名簿の予約を取得するコードに <code>strict_loading</code> を付けました。<code>includes</code>{' '}
            と同じように、検索条件に続けて書きます。これを付けると、読み込んでいない関連データを使ったときに例外が発生します。
          </p>
          {show('strict_loadingを付けて名簿を開く', () => setCheck({ version: 'forgot', finder: 'strict' }))}
          <p>
            ステータスコードが500になりました。例外のメッセージから、変更履歴の <code>actor</code>{' '}
            を遅延読み込みしようとしたことが分かります。<code>strict_loading</code> の設定は <code>includes</code>{' '}
            で読み込んだ変更履歴にも引き継がれます。
          </p>
          <p>
            1件だけを表示する画面なら、後から1本のSQLが実行されても困りません。このような画面のために、N+1クエリになる遅延読み込みだけを禁止する設定もあります。イベントを1件取得した後に <code>strict_loading!(mode: :n_plus_one_only)</code>{' '}
            を呼び出すと、主催者と予約の一覧は取得でき、予約ごとに変更履歴を取得しようとしたところで例外が発生しました。
          </p>
          <p>
            <code>includes</code>{' '}
            の指定が1つ足りないだけで、本番環境の名簿が開けなくなるのは困ります。本番環境では{' '}
            <code>config.active_record.action_on_strict_loading_violation</code> を <code>:log</code>{' '}
            に設定し、例外を発生させずにログへ出力する方法があります。
          </p>
          <h3>人数を変えてもSQLの本数が同じかをテストする</h3>
          <p>SQLの本数をRSpecでテストする方法もあります。3人の名簿と30人の名簿を開き、本数を比べます。</p>
          <CodeBlock title="spec/requests/roster_queries_spec.rb" lang="rb" code={extractRegion(spec, 'spec')} />
          <p>
            <code>queries_for</code> は名簿を1回開き、発行されたSQLの本数を返すメソッドです。<code>roster_path(people)</code>{' '}
            は、指定した人数のイベントの名簿のURLを返すように、このテストの中で定義しています。<code>subscribed</code>{' '}
            に引数が1つのラムダを渡すと、計測イベントが1つ終わるたびに呼び出されます。
          </p>
          {show('本数を比べるRSpecを実行する', () => setCheck({ version: 'forgot', finder: 'rspec' }))}
          <p>
            クエリキャッシュから返した分も含めて、3人では10本、30人では55本になり、テストが失敗しました。「includesも修正」に切り替えると、どちらも6本になって成功します。<code>SCHEMA</code>{' '}
            は、Railsがカラムの定義などを調べるSQLに付ける名前です。最初の1回だけ実行されるので、数えないようにしました。
          </p>
          <p>
            「6本以下」のように上限を決めるテストでは、N+1クエリと関係のないSQLを1本追加しただけでも失敗し、そのたびに数字を書き直すことになります。人数を変えて比べれば、行ごとに増えるSQLだけを検知できます。
          </p>
          <p>
            N+1クエリを自動で見つけるgemもあります。Bulletは、<code>includes</code>{' '}
            の不足と、使われていない <code>includes</code>{' '}
            の両方を知らせます。Prosopiteは、コードの同じ場所から同じ形のSQLが繰り返し実行されたことを調べるので、ループの中に書いた{' '}
            <code>find</code> も見つかります。どちらも、開発中に開いた画面と、テストで実行した処理しか調べられません。
          </p>
          <Hint>
            SQLの本数を比べるテストでは、名簿の内容が正しいかどうかは確認できません。同じ人が2回表示されても、変更履歴の一部が抜けても、本数が同じならテストは成功します。表示する人と変更履歴を確認するテストも用意しておきます。
          </Hint>
          <Decision
            label="会議室の一覧で再発したN+1クエリ"
            hint="会議室の予約システムで、一覧画面のN+1クエリを修正しました。半年後、設備の欄を追加した変更で同じ問題が再発しました。今後はどう防ぎますか。"
            options={[
              [
                '会議室が3室の場合と30室の場合で、SQLの本数が同じになるテストを追加する',
                '共通の部分テンプレートが変更されたときも、一覧画面のSQLが増えればテストが失敗します。失敗したときの本数から、1行ごとに何本増えたかも計算できます。',
                true,
              ],
              [
                'レビューのチェックリストに「includesの指定が足りているか」を追加する',
                'コントローラーの変更なら気づきやすくなります。一方、ほかの画面と共通で使っている部分テンプレート（パーシャル）に関連データの表示が追加された場合は、差分だけを見ても、一覧画面への影響は分かりません。',
                false,
              ],
            ]}
          />
          <p>
            人数が増えても、名簿のSQLは同じ本数になりました。ところが、SQLが1本しか実行されないのに遅い画面もあります。次の章では1本のSQLを実行するためにMySQLが読み取る行数を減らします。
          </p>
        </>
      </Reading>
    </>
  )
}
