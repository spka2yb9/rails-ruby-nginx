import { useState } from 'react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { Panel, usePanel } from '../components/Lab'
import { drawingData, firstPage, type PageView, type TemplateView } from '../labs/drawing'
import { CastLab, PageLab, SearchLab, TemplateLab } from './DrawingLab'
import controller from '../../examples/drawing/roster_controller.rb?raw'
import partial from '../../examples/drawing/views/_reservation.html.erb?raw'

const closes = drawingData.columns.find((c) => c.name === 'closes_at')!

export function Drawing({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [page, setPage] = useState<PageView>(firstPage)
  const [input, setInput] = useState('"7"')
  const [template, setTemplate] = useState<TemplateView>({ own: true, parent: true, format: 'html' })
  const open = (label: string, view: Partial<PageView>) =>
    show(label, () => setPage({ ...firstPage, ...view }))
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <SearchLab />
        ) : tab === 2 ? (
          <CastLab input={input} select={setInput} />
        ) : tab === 3 ? (
          <TemplateLab view={template} select={setTemplate} />
        ) : (
          <PageLab view={page} select={setPage} />
        )}
      </Panel>
      <Reading id="32" tab={tab}>
        <>
          <h2>SQLが発行されるタイミング</h2>
          <p>
            名簿のコントローラーでは表示する予約を6行目で <code>@reservations</code> に代入しています。
          </p>
          <CodeBlock title="app/controllers/roster_controller.rb" lang="rb" code={controller.trim()} />
          <p>
            この行で予約をデータベースから読み込んでいるように見えます。ところが第28章では、検索条件に続けて{' '}
            <code>load</code> を呼び出し、予約を先に読み込む場合も試しました。<code>load</code>{' '}
            を呼び出さなければ、予約はいつ読み込まれるのでしょうか。
          </p>
          <p>
            <code>@reservations</code>{' '}
            に入るのは予約の配列ではなく、検索条件を保持するオブジェクトです。Active
            Recordではこのオブジェクトを <code>Relation</code>{' '}
            と呼びます。配列と同じように繰り返し処理ができることは、第11章で紹介しました。
          </p>
          <h3>検索条件を保持するクラス</h3>
          <p>
            実習の <code>Search</code> は <code>Relation</code> の動作を短いコードで再現したクラスです。
            <code>where</code> は条件を1つ追加した新しい <code>Search</code> を返し、<code>to_a</code>{' '}
            は検索を実行して名前の配列を返します。データベースには接続せず、15行目で組み立てたSQLを配列の{' '}
            <code>SENT</code> に記録します。
          </p>
          {show('to_a を呼び出さずに実行する')}
          <p>
            条件を2つ指定しても、記録されたSQLは0本です。「to_a を呼び出す回数」を1回にすると、2つの条件を{' '}
            <code>AND</code> でつないだSQLが1本記録されます。
          </p>
          <p>
            このように、結果が必要になるまで検索の実行を遅らせることを遅延読み込みと呼びます。途中でSQLを発行しないので、
            <code>confirmed</code> や <code>order</code>{' '}
            を後から続けて呼び出しても、最後に1本のSQLにまとまります。
          </p>
          <h3>取得した結果を保持する</h3>
          <p>
            次は <code>to_a</code>{' '}
            を2回呼び出してみましょう。同じSQLが2本記録されます。「取得した結果を保持する」を選ぶと、11行目が{' '}
            <code>@names ||= run</code> に変わり、SQLは1本になります。<code>||=</code> は、左の変数が{' '}
            <code>nil</code> か <code>false</code>{' '}
            のときだけ右の処理を実行し、その結果を変数に代入する書き方です。
          </p>
          <p>
            最初に計算した結果を保存しておき、2回目からは保存した値を返すことをメモ化と呼びます。結果が{' '}
            <code>nil</code> になる処理を <code>||=</code>{' '}
            でメモ化しても、保存した値がないと判定されるので、呼び出すたびに実行されます。
          </p>
          <p>
            Active Recordの <code>Relation</code>{' '}
            も、読み込んだ予約を保持します。同じオブジェクトをもう一度使っても、予約を取得するSQLは増えません。
          </p>
          <Hint>
            <code>where</code>{' '}
            を呼び出すたびに、別のオブジェクトが作られます。予約を読み込んだ後で条件を追加した場合も、新しい検索になるのでSQLが発行されます。
          </Hint>
          <h3>コンソールですぐにSQLが発行される理由</h3>
          <p>
            <code>bin/rails console</code>{' '}
            で検索条件だけを入力すると、その場でSQLが発行されます。入力した式の結果を画面に表示するために、予約を読み込むからです。表示用の文字列を返す{' '}
            <code>inspect</code> を呼び出したときも、次のSQLが発行されました。
          </p>
          <CodeBlock
            title="inspect が発行したSQL"
            lang="sql"
            code={drawingData.inspect[0].replace(/ (?=FROM|WHERE|ORDER|\/\*)/g, '\n')}
          />
          <p>
            <code>/* loading for inspect */</code>{' '}
            は表示のための検索だと分かるようにRailsが付けたコメントです。コンソールは結果を整形して表示する{' '}
            <code>pp</code> を使うので、このコメントが <code>/* loading for pp */</code>{' '}
            になります。表示のために読み込むのは最大11件で、11件目があれば <code>...</code>{' '}
            と省略します。コンソールですぐにSQLが発行された式でも、アプリで同じ行から発行されるとは限りません。SQLを発行せずに文だけを見たいときは{' '}
            <code>to_sql</code> を使います。
          </p>
        </>
        <>
          <h2>人数を表示するとSQLが2本になる原因</h2>
          <p>
            まず、人数を表示する前の名簿です。実習の「最初から」を押し、「次へ」で1行ずつ進めてください。行の右に表示される緑色の「SQL
            1本」は、その行の処理中に <code>reservations</code> テーブルに対して発行したSQLの本数を表します。
          </p>
          {open('人数を表示しない名簿の処理を見る', {})}
          <p>
            コントローラーの6行目を過ぎても、SQLは0本のままです。ビューの3行目で <code>render</code>{' '}
            が一覧を表示するときに予約が必要になり、ここで初めてSQLが1本発行されます。
          </p>
          <h3>人数を表示する行を追加する</h3>
          <p>主催者の依頼に合わせて、一覧の前に次の行を追加しました。</p>
          <CodeBlock
            title="app/views/roster/show.html.erb に追加した行"
            lang="erb"
            code={'<p>予約は<%= @reservations.count %>人です。</p>'}
          />
          {open('count を追加した名簿の処理を見る', { count: 'count' })}
          <p>
            <code>count</code> は件数だけを取得する <code>SELECT COUNT(*)</code>{' '}
            を発行します。予約のレコードは読み込まないので、その後の一覧でSQLがもう1本発行されます。
          </p>
          <h3>count、size、lengthの違い</h3>
          <p>
            Rubyの配列では <code>size</code> と <code>length</code> は同じ結果を返します。
            <code>Relation</code>{' '}
            でも返る人数は同じですが、発行するSQLが違います。「人数の表示方法」を切り替えて、SQLの本数を比べてください。
          </p>
          <Rows
            label="人数を取得するメソッドによるSQLの違い"
            columns={['メソッド', '予約を読み込む前', '予約を読み込んだ後']}
            rows={[
              ['count', '件数を取得するSQLを発行する', '件数を取得するSQLを発行する'],
              ['size', '件数を取得するSQLを発行する', '読み込み済みの予約を数える'],
              ['length', '予約をすべて読み込んで数える', '読み込み済みの予約を数える'],
            ]}
          />
          {open('size を一覧の後に置いた場合を見る', { count: 'size', place: 'after' })}
          <p>
            <code>size</code>{' '}
            を一覧の前に置くとSQLは2本、後に置くと1本です。同じメソッドでも、先に予約を読み込んだかどうかで本数が変わります。ビューの行の順番を入れ替えただけで、SQLの本数が変わることもあります。
          </p>
          <Decision
            label="人数を一覧の前に表示する方法を選ぶ"
            hint="この名簿には予約した人が全員表示されます。一覧の前に人数を表示するとき、SQLを1本で済ませるにはどう書きますか。"
            options={[
              [
                'ビューの size を count に変える',
                'count はいつも件数を取得するSQLを発行するので、2本のままです。実習で確認できます。',
                false,
              ],
              [
                'コントローラーで load を呼び出し、ビューで size を使う',
                '先に読み込むので、人数も一覧も読み込み済みの予約から表示できます。全員を表示する画面なので、読み込む量は増えません。',
                true,
              ],
            ]}
          />
          <h3>2本のSQLで人数がずれる場合</h3>
          <p>
            件数を取得してから予約を読み込むまでの間に、別の人の予約が保存されるかもしれません。すると「予約は2人です」の下に3人が表示されることがあります。1回で読み込んだ予約から人数も数えれば、一覧と人数は必ず一致します。
          </p>
        </>
        <>
          <h2>文字列の"7"でIDが7のイベントが見つかる理由</h2>
          <p>
            <code>params[:event_id]</code> の値は文字列でした。第27章では文字列の <code>"2"</code>{' '}
            と整数の2の違いが、ハッシュから名前を取り出すときの不具合の原因になりました。それなのに{' '}
            <code>find(params[:event_id])</code> は、変換するコードを書かなくても動作します。
          </p>
          {show('文字列の "7" を渡した結果を見る', () => setInput('"7"'))}
          <p>
            Active Recordは検索に使うカラムの型をデータベースから取得しています。<code>events.id</code>{' '}
            は整数のカラムなので、渡された文字列を整数の7に変換してからSQLを作ります。このように、カラムに合わせて値の型を変えることを型変換と呼びます。
          </p>
          <h3>数字以外の文字が混ざっている場合</h3>
          <p>文字列に数字以外の文字が混ざっていても、整数に変換されるのでしょうか。</p>
          {show('"7x" を渡した結果を見る', () => setInput('"7x"'))}
          <p>
            <code>"7x"</code>{' '}
            を渡してもエラーにはならず、IDが7のイベントが見つかります。数字で始まる文字列は第27章で試した{' '}
            <code>to_i</code>{' '}
            で整数に変換され、後ろの文字が無視されるからです。ユーザーが入力した番号を検索に使うなら、先に数字だけかどうかを調べ、違えば入力し直してもらいます。
          </p>
          <p>
            <code>"past"</code> も選んでみましょう。数字で始まらない文字列は整数に変換できないので、条件は{' '}
            <code>= NULL</code> になりました。SQLの <code>NULL</code> は値がないことを表し、<code>=</code>{' '}
            で比較しても一致しません。第31章で <code>/events/past</code>{' '}
            が404になったのは、この検索でイベントが見つからなかったからです。
          </p>
          <p>
            <code>nil</code> を渡したときだけ <code>IS NULL</code> になります。こちらは値が <code>NULL</code>{' '}
            のレコードを検索する条件です。
          </p>
          <h3>データベースから取得した値の型変換</h3>
          <p>
            検索条件に渡した値だけでなく、データベースから取得した値もカラムの型に合わせて変換されます。次の表で、保存された値とRubyで取得した値を見比べてください。
          </p>
          <Rows
            label="保存された値とRubyで取得した値"
            columns={['カラム', '保存された値', 'Rubyで取得した値', 'クラス']}
            rows={drawingData.columns.map((c) => [`${c.name}（${c.sql_type}）`, c.stored, c.value, c.klass])}
          />
          <p>
            締め切りの <code>closes_at</code> はUTCで保存されています。第15章と同じように{' '}
            <code>config.time_zone</code> を東京に設定しているので、取得するときに日本時間の
            {closes.value.slice(11, 16)}
            に変換されました。<code>ActiveSupport::TimeWithZone</code>{' '}
            は時刻と一緒にタイムゾーンも保持するRailsのクラスです。
          </p>
          <p>
            日時に変換できない文字列を渡しても、例外は発生しません。
            <code>Event.where(closes_at: "明日")</code> は次のSQLになり、結果は0件です。
          </p>
          <CodeBlock title="日時のカラムに「明日」を渡したSQL" lang="sql" code={drawingData.unknown} />
          <Hint>
            検索結果が同じ0件でも、条件に合うレコードがない場合と、入力を変換できなかった場合があります。画面に表示するメッセージを分けたいときは、検索する前に入力を調べます。
          </Hint>
          <Decision
            label="出荷番号の入力をチェックする"
            hint="通販サイトの倉庫の担当者が出荷番号に 105A と入力すると、105番の出荷が表示されました。出荷番号のカラムは整数です。どこを修正しますか。"
            options={[
              [
                '検索の前に、数字だけの入力かどうかを調べる',
                '型変換では後ろの文字が無視されるので、検索結果を見ても入力ミスに気づけません。リクエストを受け取った時点で調べ、入力し直してもらいます。',
                true,
              ],
              [
                '結果が0件だったら、入力エラーを表示する',
                '105番が見つかるので0件にはなりません。別の出荷を正しい結果だと思って作業を進めるおそれがあります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>ビューを指定しなくても画面が表示される仕組み</h2>
          <p>
            <code>show</code> には使うビューを書いていません。アクションの中で <code>render</code> や{' '}
            <code>head</code>{' '}
            などを呼び出してレスポンスを作らなければ、Railsはコントローラーとアクションの名前からビューを探します。
          </p>
          <p>
            <code>RosterController</code> の <code>show</code> なら、まず <code>app/views/roster</code> で{' '}
            <code>show</code> を探します。<code>show.html.erb</code> の <code>html</code>{' '}
            はレスポンスの形式を、<code>erb</code> は第4章で使ったERBで処理するファイルであることを表します。
          </p>
          {show('2つのビューがある場合を見る', () =>
            setTemplate({ own: true, parent: true, format: 'html' }),
          )}
          <h3>親クラスのビューを使う場合</h3>
          <p>
            実習で <code>app/views/roster/show.html.erb</code> の選択を外すと、使われるビューが{' '}
            <code>app/views/member/show.html.erb</code> に変わります。<code>RosterController</code>{' '}
            の親クラスが <code>MemberController</code>{' '}
            だからです。ビューを探す順番はコンソールで調べられます。
          </p>
          <CodeBlock
            title="ビューを探すディレクトリの順番"
            lang="rb"
            code={`RosterController._prefixes\n# => ${JSON.stringify(drawingData.prefixes).replace(',', ', ')}`}
          />
          <p>
            名簿のビューを削除したり、ファイル名を間違えたりすると、親クラスのビューがステータスコード200で表示されることもあります。「修正したのに画面が変わらない」ときは、どのファイルが使われたかを開発環境のログで確認します。
            <code>Rendered</code> の行にファイル名が出力されます。
          </p>
          <h3>リクエストの形式に合うビューがない場合</h3>
          <p>
            ビューを探すときは、リクエストされた形式も条件になります。名簿をJSONでリクエストしてみましょう。
          </p>
          {show('同じ名簿をJSONでリクエストした場合を見る', () =>
            setTemplate({ own: true, parent: true, format: 'json' }),
          )}
          <p>
            <code>/events/7/roster.json</code>{' '}
            は、同じ名簿をJSONで取得するURLです。HTMLのビューしかないので406になりました。406はリクエストされた形式では返せないことを表すステータスコードです。ルートもアクションも正しいので、JSONのビューを追加するか、HTMLだけに対応するかを決めます。
          </p>
          <h3>ビューが1つもない場合</h3>
          <p>
            2つの選択を外し、リクエストを切り替えてください。ブラウザで画面を開くリクエストは406ですが、JSONのリクエストは204になります。204は「成功したが、返すレスポンスボディはない」という意味です。
          </p>
          <p>
            ビューを作り忘れていても、204は成功として扱われます。APIのRSpecではステータスコードだけでなく、レスポンスボディに必要な値が入っているかもテストしましょう。
          </p>
          <Hint>
            この名簿の <code>render partial: "reservation"</code> も同じディレクトリの順番で{' '}
            <code>_reservation.html.erb</code> を探します。第11章の{' '}
            <code>"desk/reservations/reservation"</code>{' '}
            のようにディレクトリも指定すると、そのディレクトリだけを探します。
          </Hint>
        </>
        <>
          <h2>SQLを発行した行を開発環境のログで調べる</h2>
          <p>
            ここまでの実習に表示した行番号は、テストに追加した処理で調べました。ふだんのRailsアプリなら、開発環境のログから同じことが分かります。
          </p>
          <CodeBlock title="log/development.log の例" lang="txt" code={drawingData.source.join('\n').replace(/ (?=FROM|WHERE|AND|ORDER)/g, '\n    ')} />
          <p>
            矢印の行に出力されるのは、SQLを発行したアプリのファイル名と行番号です。コントローラーではなく{' '}
            <code>show.html.erb</code> の3行目を指しています。開発環境では{' '}
            <code>config.active_record.verbose_query_logs</code>{' '}
            が初めから有効です。呼び出し元を調べる処理に負荷がかかるので、Railsガイドは本番環境で有効にしないことを勧めています。
          </p>
          <h3>sizeとloadの実装を読む</h3>
          <p>
            <code>size</code>{' '}
            を置く位置でSQLの本数が変わったので、「読み込み済みかどうかで処理を分けているはずだ」と予想できます。第28章と同じように、Rails
            8.1.2の実装を読んで確認しましょう。
          </p>
          <CodeBlock
            title="active_record/relation.rb　size の定義"
            lang="rb"
            code={'def size\n  if loaded?\n    records.length\n  else\n    count(:all)\n  end\nend'}
          />
          <p>
            予想どおり、<code>loaded?</code>{' '}
            で処理が分かれています。読み込み済みなら保持している予約を数え、まだなら <code>count</code>{' '}
            を呼び出します。
          </p>
          <CodeBlock
            title="active_record/relation.rb　load の定義"
            lang="rb"
            code={
              'def load(&block)\n  if !loaded? || scheduled?\n    @records = exec_queries(&block)\n    @loaded = true\n  end\n\n  self\nend'
            }
          />
          <p>
            <code>exec_queries</code> でSQLを発行し、取得した予約を <code>@records</code>{' '}
            に代入します。次に呼び出されたときは <code>loaded?</code>{' '}
            が真なので、SQLを発行しません。最初の実習の <code>@names ||= run</code> と同じ役割です。
            <code>&amp;block</code> は <code>load</code> に渡されたブロック、<code>scheduled?</code>{' '}
            は結果が必要になる前に検索を始めておく <code>load_async</code>{' '}
            を使ったときの条件で、どちらもこの名簿には関係ありません。
          </p>
          <p>
            <code>length</code> を呼び出すと、<code>records</code> が返す予約の配列を数えます。
            <code>records</code> は先に <code>load</code>{' '}
            を呼び出すので、まだ読み込んでいなければここでSQLを発行します。
          </p>
          {open('load を呼び出してから count を使った場合を見る', { count: 'count', early: true })}
          <p>
            予約が読み込み済みでも、SQLが1本増えます。<code>count</code> の定義には <code>loaded?</code>{' '}
            による分岐がなく、件数を取得する処理に進むからです。
          </p>
          <h3>1人分の表示でSQLが増えていないか確認する</h3>
          <CodeBlock title="app/views/roster/_reservation.html.erb" lang="erb" code={partial.trim()} />
          <p>
            この部分テンプレートは人数分だけ繰り返し実行されますが、SQLは発行されていません。予約番号と名前は、読み込んだ予約に含まれているからです。もしここで別のテーブルの値を使えば、1人ごとにSQLが増えることがあります。ログの矢印が何度も同じ行を指していたら、その行を調べます。
          </p>
          <h3>表示する件数と全件数の違い</h3>
          <p>
            SQLの本数が少なければ正しいとは限りません。予約が多く、一覧をページに分けて表示する場合は、必要な数が2つあります。表示している人数と、条件に合う全員の人数です。2人の予約から1人だけを表示するように{' '}
            <code>limit</code> で件数を制限し、2つを比べました。
          </p>
          <Rows
            label="一覧を1人分に制限した場合"
            columns={['コード', '結果', '数えたもの']}
            rows={[
              ['query.limit(1).size', String(drawingData.limited.size), '制限した後の人数'],
              ['query.count', String(drawingData.limited.count), '条件に合う全員の人数'],
            ]}
          />
          <Decision
            label="出荷一覧の上に全件数を表示する"
            hint="通販サイトの出荷一覧は20件ずつ表示していて、今は条件に合う出荷が300件あります。一覧の上に「全300件」と表示するには、どうしますか。"
            options={[
              [
                '件数を制限する前の検索条件に count を使う',
                'SQLは1本増えますが、全件数を取得するために必要な1本です。280件を余分に読み込まずに済みます。',
                true,
              ],
              [
                '表示する20件に対して size を使う',
                'SQLは増えませんが、表示されるのは20です。読み込んだ20件からは、全件数は分かりません。',
                false,
              ],
            ]}
          />
          <h3>第5部で調べられるようになったこと</h3>
          <p>
            第5部では不具合を再現し、メソッドの定義を探し、アプリの起動、リクエストの処理、検索、ビューの表示までの記録を読みました。名簿の画面について「どの行がSQLを発行し、なぜその本数になるか」を、ログと実装の両方から説明できます。
          </p>
          <p>
            次の第6部では業務のルールを自分のRubyのコードで書きます。天体観測会の当日の受付を担当する人から、「参加者を3つの班に分け、双眼鏡を借りる人数も班ごとに出してほしい」と依頼されました。読み込んだ予約を、Rubyでどのように集計すればよいでしょうか。
          </p>
        </>
      </Reading>
    </>
  )
}
