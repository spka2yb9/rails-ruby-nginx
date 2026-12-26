import { CodeBlock } from '../../components/code'
import { Reading } from '../../components/Lesson'
import { Clue, RubyPractice, WritePractice } from '../../components/Task'
import type { ChapterProps } from '../../desk'
import { filter, logs, maintenance, title } from './e5.task'

export function Practice({ tab }: ChapterProps) {
  return (
    <Reading id="e5" tab={tab}>
      <>
        <h2>3人から「一覧が開けない」と連絡があった</h2>
        <p>
          欠席連絡アプリでは、保護者が欠席を連絡し、先生が「今日の欠席」の一覧で確認します。朝8時すぎに3人の先生から、一覧が開けないと連絡がありました。画面に表示されたステータスコードは、1年の担任が404、2年の担任が500、保健室の先生が403です。
        </p>
        <p>連絡を受けた時刻の前後から、次のログが見つかりました。</p>
        <CodeBlock title="404を返したリクエスト" lang="txt" code={logs.first} />
        <CodeBlock title="500を返したリクエスト" lang="txt" code={logs.second} />
        <CodeBlock title="同じ時刻に出力された行" lang="txt" code={logs.third} />
        <p>3件のそれぞれについて、ログから分かる事実、原因の仮説、仮説を確かめる方法を分けて書いてください。</p>
        <Clue>
          <p>
            第31章では <code>Started</code> と <code>Processing by</code>{' '}
            の行があるかどうかで、処理がどこまで進んだかを調べました。3つのログを、この2行に注目して比べてください。
          </p>
        </Clue>
        <Clue>
          <p>
            404のログでは、開いたURLと実行されたアクションの名前を見比べてください。500のログでは、ビューの3行目から、どの値が{' '}
            <code>nil</code> になっているかを読み取れます。
          </p>
        </Clue>
        <WritePractice
          id="e5/0"
          title="調査のメモ"
          label="事実、仮説、確かめる方法"
          rows={14}
          starter={`1年の担任（404）
事実:
仮説:
確かめる方法:

2年の担任（500）
事実:
仮説:
確かめる方法:

保健室の先生（403）
事実:
仮説:
確かめる方法:`}
          points={[
            '404のリクエストで、一覧ではなく show が実行されたことを事実として書いた',
            '500は、一部の行の値が空のときだけ発生すると考えた',
            '403のログからは、誰がどのURLを開いたかまでは分からないと書いた',
            '仮説が間違っていたら分かるような確かめ方を書いた',
          ]}
        >
          <h3>1年の担任（404）</h3>
          <p>
            <code>/absences/today</code> を開いたのに、一覧ではなく <code>show</code> が実行され、<code>id</code> には{' '}
            <code>"today"</code> が入っていました。<code>/absences/:id</code> のルートが <code>/absences/today</code>{' '}
            より上に書かれている可能性があります。<code>bin/rails routes -g absences</code> を実行し、2つの行の順番を調べます。
          </p>
          <h3>2年の担任（500）</h3>
          <p>
            一覧のアクションは実行され、1行分を表示する部分テンプレートの3行目で例外が発生しました。<code>absence.read_at</code>{' '}
            が <code>nil</code>{' '}
            です。先生が連絡を読んだ時刻なので、まだ誰も読んでいない連絡があるときだけ開けなくなるのだと考えられます。2年生の今日の連絡に{' '}
            <code>read_at</code> が <code>NULL</code> の行があるかを調べ、すべて読み終えた学年の一覧なら開けることも確かめます。
          </p>
          <h3>保健室の先生（403）</h3>
          <p>
            <code>old-school.example.com</code>{' '}
            へのリクエストが、アプリの処理が始まる前に拒否されています。以前のURLをブックマークから開いた可能性があります。ただし、この行からは、誰がどのパスを開いたかまでは分かりません。保健室のパソコンのアドレス欄に表示されているURLを聞き、Nginxのアクセスログで同じ時刻の403も探します。
          </p>
          <p>
            3人の連絡は同じ「一覧が開けない」ですが、直す場所はルート、ビュー、URLの案内に分かれました。まとめて1つの不具合として扱うと、1つを直した時点で「解決しました」と返事をして、残りの2人がまだ開けないことを見落とします。
          </p>
        </WritePractice>
      </>
      <>
        <h2>見出しに人数が付かない</h2>
        <p>
          一覧の見出しに人数を付けるため、後輩が <code>WithCount</code>{' '}
          というモジュールを追加しました。ところが、欠席の一覧も遅刻の一覧も、見出しは前のままです。例外は発生していません。
        </p>
        <p>
          欠席と遅刻のどちらの見出しにも人数が付くように直してください。モジュールやクラスの書き方は、自由に変えてかまいません。
        </p>
        <Clue>
          <p>
            Rubyがメソッドを探す順番は <code>ancestors</code> で調べられます。入力欄の最後に <code>p LateList.ancestors</code>{' '}
            と書いてテストを実行すると、結果の上に出力されます。
          </p>
        </Clue>
        <Clue>
          <p>
            <code>include</code> を <code>prepend</code>{' '}
            に変えると、欠席の見出しだけに人数が付きます。遅刻の一覧で最初に見つかる <code>title</code>{' '}
            は、どのクラスのものでしょうか。その中で <code>super</code> を呼び出しているかも確かめてください。
          </p>
        </Clue>
        <RubyPractice id="e5/1" task={title}>
          <p>
            <code>include</code> で組み込んだモジュールはクラスの後に探されます。<code>AbsenceList</code> の <code>title</code> は{' '}
            <code>super</code> を呼び出さないので、<code>WithCount</code> の <code>title</code> は実行されていませんでした。
          </p>
          <p>
            解答例ではモジュールを使わず、人数を付ける <code>title</code> と、一覧ごとに変わる <code>name</code>{' '}
            にメソッドを分けました。新しい一覧を追加する人は <code>name</code> だけを書けばよく、<code>super</code>{' '}
            を呼び出すかどうかや、モジュールの順番を知っている必要がありません。
          </p>
          <p>
            次のように、両方のクラスに <code>prepend</code>{' '}
            を書いても、テストは通ります。ただし、子クラスを追加するたびに同じ行が必要で、書き忘れても例外は発生しません。
          </p>
          <CodeBlock title="prependを使う場合" lang="rb" code={title.others![0]} />
          <p>
            <code>prepend</code>{' '}
            は、gemのクラスのように自分では直せないメソッドの前後に、処理を加えるときに使います。自分で直せるクラスなら、先にメソッドの分け方を見直します。
          </p>
        </RubyPractice>
      </>
      <>
        <h2>メンテナンス中の画面を表示する</h2>
        <p>
          土曜日の夜に、データベースのメンテナンスで30分ほどアプリを使えなくなります。その間に開いた人へ案内を表示するため、ミドルウェアを作ることになりました。次の3つを満たし、テストが通るように{' '}
          <code>call</code> を書いてください。
        </p>
        <ul>
          <li>メンテナンス中はアプリを呼び出さず、ステータスコード503と案内の文を返す</li>
          <li>
            <code>retry-after</code> ヘッダーに、何秒後に開き直せばよいかを文字列で入れる
          </li>
          <li>
            <code>/up</code> はアプリが起動しているかを監視するためのURLなので、メンテナンス中でもアプリを呼び出す
          </li>
        </ul>
        <Clue>
          <p>
            <code>call</code> はステータスコード、ヘッダー、レスポンスボディの3つを配列で返します。第31章の <code>CheckHost</code>{' '}
            は、アプリを呼び出さずに403を返していました。レスポンスボディは文字列を配列に入れて返します。
          </p>
        </Clue>
        <RubyPractice id="e5/2" title="ミドルウェアを書く" task={maintenance}>
          <p>
            503は、サーバーが一時的にリクエストを処理できないことを表すステータスコードです。200で案内を返すと、監視や検索エンジンには正常に動いているように見えます。
          </p>
          <p>
            このミドルウェアはデータベースに接続する処理より外側に置きます。Railsでは{' '}
            <code>config.middleware.insert_before 0, Maintenance, active: true</code>{' '}
            と書くと、一番外側に入ります。内側に置くと、ここに届く前に別のミドルウェアで例外が発生し、500が返ることがあります。クラスは起動の途中で使われるので、<code>config/application.rb</code>{' '}
            で先に <code>require_relative "../lib/maintenance"</code> と書いて読み込みます。
          </p>
          <p>
            この方法では <code>active</code>{' '}
            を切り替えるたびにアプリの再起動が必要です。また、Railsが起動していない間は、ミドルウェアも実行されません。アプリを止めて作業するなら、Nginxで503を返すように設定します。メンテナンスの間に何が止まるのかを先に確かめて、案内を返す場所を決めます。
          </p>
        </RubyPractice>
      </>
      <>
        <h2>scopeと同じような仕組みを作る</h2>
        <p>
          先生から「まだ読んでいない連絡だけを見たい」「3年生だけを見たい」と頼まれました。モデルの <code>scope</code>{' '}
          と同じように、名前と条件を1行で書いて、続けて呼び出せるようにします。
        </p>
        <p>
          <code>AbsenceList</code> には <code>filter</code> の行を2つ書いてあります。この2行で <code>unread</code> と{' '}
          <code>third_grade</code> のメソッドが定義されるように、<code>Filterable</code> の <code>filter</code>{' '}
          の中身を書いてください。
        </p>
        <Clue>
          <p>
            <code>filter</code> の行が実行されるときの <code>self</code> は、クラスの <code>AbsenceList</code>{' '}
            です。第29章ではメソッドの名前と処理を渡してインスタンスメソッドを定義しました。
          </p>
        </Clue>
        <Clue>
          <p>
            <code>rows.select(&amp;condition)</code>{' '}
            は、条件が真になる行だけを入れた新しい配列を返します。この配列をそのまま返すと、2つ目のテストではどのオブジェクトに対して{' '}
            <code>third_grade</code> を呼び出すことになるでしょうか。
          </p>
        </Clue>
        <RubyPractice id="e5/3" title="メソッドを定義するメソッドを書く" task={filter}>
          <p>
            <code>define_method</code> のブロックは <code>list.unread</code> を呼び出したときに実行されます。そのときの{' '}
            <code>self</code> は一覧のインスタンスなので、<code>rows</code> でその一覧の行を参照できます。<code>condition</code>{' '}
            は <code>filter</code> の引数ですが、クロージャなので後から呼び出しても使えます。
          </p>
          <p>
            <code>self.class.new</code> で新しい一覧を作って返すと、続けて別の条件を呼び出せます。配列を返すと、配列には{' '}
            <code>third_grade</code> がないので <code>NoMethodError</code> になります。Railsの <code>scope</code> が{' '}
            <code>Relation</code> を返すのも、条件を続けて書けるようにするためです。
          </p>
          <p>
            このような仕組みをアプリに加えるのは、同じ形のメソッドをいくつも書いていて、1行にまとめたほうが読みやすくなるときです。<code>unread</code>{' '}
            を検索しても <code>def unread</code>{' '}
            は見つからないので、後から読む人は定義を探すのに時間がかかります。条件が2つだけなら、普通のメソッドを2つ書くほうを選びます。
          </p>
        </RubyPractice>
      </>
    </Reading>
  )
}
