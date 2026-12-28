import { useState } from 'react'
import type { ChapterProps } from '../desk'
import { Hint, Reading } from '../components/Lesson'
import { CodeBlock } from '../components/code'
import { Decision, Rows } from '../components/Workshop'
import { Panel, usePanel } from '../components/Lab'
import { pickRequest, requestData, type RequestName, type RouteView } from '../labs/request'
import { JourneyLab, RackLab, RouteLab } from './RequestLab'
import controller from '../../examples/request/roster_controller.rb?raw'
import service from '../../examples/member_service.rb?raw'

const rescued = service
  .slice(
    service.indexOf('class MemberController'),
    service.indexOf('  private', service.indexOf('class MemberController')),
  )
  .trim()
const failed = pickRequest('error')
const frames = 'frames' in failed && failed.frames ? failed.frames : []

export function Arrival({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [name, choose] = useState<RequestName>('ok')
  const [route, setRoute] = useState<RouteView>({ order: 'show_first', target: 1 })
  const inspect = (label: string, request?: RequestName) => show(label, () => request && choose(request))
  const tryRoute = (label: string, view: RouteView) => show(label, () => setRoute(view))
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <RackLab />
        ) : tab === 2 ? (
          <RouteLab view={route} select={setRoute} />
        ) : (
          <JourneyLab name={name} select={choose} />
        )}
      </Panel>
      <Reading id="31" tab={tab}>
        <>
          <h2>PumaがRailsにリクエストを渡す仕組み</h2>
          <p>
            第22章では、PumaがHTTPリクエストを受け取ってRailsを呼び出しました。このときPumaはリクエストの内容を引数にして、Railsアプリのメソッドを1つ呼び出しています。
          </p>
          <CodeBlock
            title="名簿を開いたときにPumaが渡す値の一部と、メソッドの呼び出し"
            lang="rb"
            code={[
              'env = {',
              ...Object.entries(requestData.env).map(([key, value]) => `  "${key}" => "${value}",`),
              '}',
              'status, headers, body = app.call(env)',
            ].join('\n')}
          />
          <p>
            Pumaはリクエストの内容をハッシュにまとめ、アプリの <code>call</code>{' '}
            メソッドに渡します。このハッシュは慣習的に <code>env</code> と呼ばれます。<code>call</code>{' '}
            が返すのは、次の3つの要素が入った配列です。最後の行のように左辺に変数を3つ並べると、要素が順番に代入されます。
          </p>
          <Rows
            label="callが返す3つの要素"
            columns={['順番', '内容', '名簿を開いた場合']}
            rows={[
              ['1', 'ステータスコード', '200'],
              ['2', 'ヘッダー', '本文の形式など'],
              ['3', 'レスポンスボディ', '予約番号と名前'],
            ]}
          />
          <p>
            このように、RubyのWebサーバーとアプリの間で値を受け渡す形式を定めた標準のインターフェースがRackです。PumaもRailsもRackの仕様に従っています。
            <code>Rails.application</code> にも <code>call</code> メソッドがあり、起動時に読み込まれる{' '}
            <code>config.ru</code> でPumaに渡されます。
          </p>
          <h3>アプリをミドルウェアでラップする</h3>
          <p>
            <code>call</code>{' '}
            メソッドを持つオブジェクトなら、どれもアプリとして呼び出せます。そこで、アプリを受け取り、その{' '}
            <code>call</code>{' '}
            の前後に処理を追加するクラスを作れます。このようなクラスをミドルウェアと呼びます。
          </p>
          <p>
            実習では、23行目の <code>roster</code> が名簿を返すアプリです。第29章で学んだラムダで、
            <code>{'->(env)'}</code> と書くと <code>call</code>{' '}
            に渡された引数を受け取れます。2つのクラスはミドルウェアです。<code>CheckHost</code>{' '}
            はホスト名を調べ、許可した名前でなければ403を返します。<code>AddNumber</code> は <code>@app</code>{' '}
            に入れたアプリからレスポンスを受け取った後、リクエストを識別する番号をヘッダーに追加します。
          </p>
          <p>
            24行目では <code>roster</code> を <code>AddNumber</code> に渡し、それをさらに{' '}
            <code>CheckHost</code>{' '}
            に渡しています。この章では引数として渡したほうを内側、受け取ったほうを外側と呼びます。
          </p>
          {inspect('まず events.test のまま実行する')}
          <p>
            「呼び出された順番」を見てください。外側の <code>CheckHost</code>{' '}
            から内側へ順に呼び出され、名簿を作った後は逆の順番でレスポンスが返ります。次に{' '}
            <code>other.test</code> を選んで実行します。今度は <code>roster</code>{' '}
            が呼び出されず、403が返ります。
          </p>
          <h3>ミドルウェアの順番によるレスポンスの違い</h3>
          <p>
            <code>other.test</code>{' '}
            のまま「AddNumberを外側に置く」を選び、もう一度実行しましょう。ステータスコードは同じ403ですが、今度はヘッダーに{' '}
            <code>x-request-id</code> が付きます。<code>AddNumber</code> が先に呼び出され、
            <code>CheckHost</code> が返した403のレスポンスを受け取ったからです。
          </p>
          <Hint>
            7行目の <code>return</code> は <code>@app.call(env)</code>{' '}
            より前にあります。内側を呼び出さずにレスポンスを返せば、そこで処理は終わります。次の節ではRailsに用意されているミドルウェアで同じ動作を確認します。
          </Hint>
        </>
        <>
          <h2>コントローラーより先に実行されるミドルウェア</h2>
          <p>
            新しく作ったRailsアプリには初めからいくつものミドルウェアが入っています。アプリのディレクトリで{' '}
            <code>bin/rails middleware</code>{' '}
            を実行すると、外側から順に表示されます。この並びをミドルウェアスタックと呼びます。
          </p>
          <CodeBlock
            title="今回のアプリのミドルウェアスタック"
            lang="txt"
            code={[...requestData.stack.map((name) => 'use ' + name), 'run MemberApp.routes'].join('\n')}
          />
          <p>
            名前をすべて覚える必要はありません。実習では8件のリクエストを送り、そのどれかで結果が変わった処理だけを並べました。名前は先頭の{' '}
            <code>ActionDispatch::</code> と <code>Rails::Rack::</code>{' '}
            を省いて表示しています。ミドルウェアの内側にはルーターとコントローラーの処理が続きます。名前を押すと説明が開きます。
          </p>
          {inspect('担当の主催者が名簿を開いたリクエストを見る', 'ok')}
          <p>
            「最初から」を押し、「次へ」で1つずつ進めてください。<code>Rails::Rack::Logger</code>{' '}
            が呼び出された後、「Railsのログ」に <code>Started</code>{' '}
            の行が出力されます。もっと外側のミドルウェアで処理が終わったリクエストでは、この行は出力されません。
          </p>
          <h3>アクションを呼び出さずに200を返す場合</h3>
          <p>
            ルーターに届く前にミドルウェアがレスポンスを返し、そこで処理が終わるリクエストもあります。どのミドルウェアで終わるかを確認してください。
          </p>
          {inspect('受付の案内を開いたリクエストを見る', 'file')}
          <p>
            <code>public/guide.txt</code> は受付の時刻を書いたファイルです。
            <code>ActionDispatch::Static</code>{' '}
            がファイルの内容を返したので、ルーターもコントローラーも呼び出されていません。ステータスコードが200でも、アクションが実行されたとは限りません。
          </p>
          <h3>ログにリクエストの行がない場合</h3>
          <p>
            今度はアプリで許可していないホスト名を使って開きます。「Railsのログ」に何が出力されるかも見てください。
          </p>
          {inspect('別のホスト名で開いたリクエストを見る', 'host')}
          <p>
            <code>other.test</code> で開くと、一番外側の <code>ActionDispatch::HostAuthorization</code>{' '}
            が403を返します。ログに残ったのは、拒否したホスト名を書いた1行だけです。誰がどのパスを開いたかは分かりません。
          </p>
          <p>
            「Railsのログにないので、リクエストは届いていない」と判断する前に、ミドルウェアがレスポンスを返した可能性も調べます。第24章のNginxのアクセスログにはパスとステータスコードが残るので、2つのログを比べると調べる範囲を絞れます。
          </p>
          <CodeBlock title="許可するホスト名の設定" lang="rb" code={'config.hosts = ["events.test"]'} />
          <p>
            この設定は第30章で見た環境ごとの設定ファイルに書きます。今回は動作を確認するために追加しました。新しく作ったRailsアプリの{' '}
            <code>config/environments/production.rb</code>{' '}
            ではこの行がコメントアウトされているので、ホスト名は確認されません。別のホスト名でも開けるようにするには、ここに名前を追加します。ロードバランサーを使うアプリで設定するときは、ヘルスチェックが403にならないように、第62章の設定も一緒に加えます。
          </p>
          <h3>リクエストIDでログを検索する</h3>
          <p>
            ログの行頭にある <code>[req-1]</code> は、第20章で検索に使ったリクエストIDです。
            <code>config.log_tags</code> に <code>:request_id</code>{' '}
            を指定すると、それぞれの行に付きます。新しく作ったRailsアプリの本番環境では、この設定が初めから入っています。
          </p>
          <p>
            実習では読みやすいリクエストIDを <code>X-Request-Id</code>{' '}
            というヘッダーで送りました。このヘッダーがなければRailsが新しいIDを作ります。
          </p>
          <CodeBlock
            title="Nginxが作ったリクエストIDをRailsに渡す設定の例"
            lang="nginx"
            code={'proxy_set_header X-Request-Id $request_id;'}
          />
          <p>
            <code>$request_id</code> はNginxがリクエストごとに作るIDです。この行は第24章で読んだ{' '}
            <code>proxy_set_header</code>{' '}
            の行に並べて書きます。Nginxのログの書式にも追加すると、両方のログを同じIDで検索できます。
          </p>
          <Hint>
            一覧の <code>ActionDispatch::Reloader</code>{' '}
            は第30章で見た開発環境の再読み込みを担当します。再読み込みをしない設定では一覧に表示されません。環境が違えば、ミドルウェアスタックも変わります。
          </Hint>
        </>
        <>
          <h2>ルートがあるのに別のアクションが呼び出される原因</h2>
          <p>
            主催者の依頼で、過去のイベントの一覧を <code>/events/past</code>{' '}
            に作りました。ルートもアクションも書いたのに、開くと404になります。ログを見ると、
            <code>EventsController#show</code> が実行されていました。
          </p>
          {tryRoute('/events/past がどの行に一致するかを見る', { order: 'show_first', target: 1 })}
          <p>
            <code>/events/:id</code> の <code>:id</code>{' '}
            に一致するのは数字だけではありません。標準ではスラッシュかピリオドの手前までの文字列に一致するので、
            <code>past</code> も当てはまります。<code>routes.rb</code>{' '}
            では上に書いたルートが優先されるため、2つ目の行は使われませんでした。
          </p>
          <p>
            <code>show</code> は <code>params[:id]</code> に入った <code>"past"</code>{' '}
            でイベントを検索し、見つからないので404になります。第3章では一致するルートがなくて404になりました。ステータスコードが同じでも、修正する場所は違います。
          </p>
          <h3>ルートの順番と制約</h3>
          <p>
            「past を先に書く」に切り替えると、一覧のアクションが呼び出されます。「:id を数字に限る」では{' '}
            <code>constraints</code> で <code>:id</code> に制約を付けました。<code>{'/\\d+/'}</code>{' '}
            は文字の並び方を表す正規表現で、1文字以上の数字を指します。順番がそのままでも <code>past</code>{' '}
            は1つ目の行に一致しなくなります。どちらの場合も <code>GET /events/7</code> でこれまでどおり{' '}
            <code>show</code> が呼び出されるかを確認しましょう。
          </p>
          <p>
            <code>POST /events/7</code>{' '}
            も選んでみてください。パスが一致しても、HTTPメソッドが違うのでルートは決まりません。
          </p>
          <CodeBlock title="$ bin/rails routes -g roster" lang="txt" code={requestData.routesCommand} />
          <p>
            アプリに登録されたルートは <code>bin/rails routes</code> で調べられます。<code>-g</code>{' '}
            の後に文字列を指定すると、その文字列を含むルートだけが表示されます。<code>(.:format)</code> は{' '}
            <code>.json</code> のような拡張子が付いてもよいという意味です。
          </p>
          <h3>ルーターからコントローラーに渡る値</h3>
          <CodeBlock
            title="GET /events/7/roster から取り出した値"
            lang="rb"
            code={
              '{ ' +
              Object.entries(requestData.pathParameters!)
                .map(([key, value]) => `${key}: "${value}"`)
                .join(', ') +
              ' }'
            }
          />
          <p>
            ルーターはこの値からコントローラーのクラスとアクションを決めます。URLから取り出した{' '}
            <code>event_id</code> は文字列です。アクションでは <code>params[:event_id]</code> で受け取ります。
          </p>
          <CodeBlock
            title="Rails 8.1.2　action_controller/metal.rb から抜粋"
            lang="rb"
            code={'def self.dispatch(name, req, res)\n  # 中略\n  new.dispatch(name, req, res)\nend'}
          />
          <p>
            <code>new</code>{' '}
            を呼び出しているので、リクエストのたびにコントローラーの新しいインスタンスが作られます。あるリクエストで{' '}
            <code>@account</code>{' '}
            に代入したユーザーが、次のリクエストにそのまま残ることはありません。ログイン中のユーザーを毎回調べるのは、このためでもあります。
          </p>
        </>
        <>
          <h2>アクションの前後に実行されるコールバック</h2>
          <p>
            ルーターがコントローラーを決めても、すぐに <code>show</code>{' '}
            が実行されるわけではありません。今回の名簿では、アクションの前にログインしているかを確認し、アクションの後に閲覧の記録を残します。
          </p>
          <CodeBlock title="app/controllers/roster_controller.rb" lang="rb" code={controller.trim()} />
          <p>
            決まったタイミングで呼び出すように登録しておく処理をコールバックと呼びます。
            <code>before_action</code> はアクションの前、<code>after_action</code> は後に実行されます。
          </p>
          {inspect('ログインせずに名簿を開いたリクエストを見る', 'login')}
          <p>
            <code>require_account</code> が401のレスポンスを設定し、そこで処理が止まりました。
            <code>show</code> も <code>note_view</code> も呼び出されていません。ログの{' '}
            <code>Filter chain halted</code> の行には、処理を止めたコールバックの名前が出力されています。
          </p>
          <h3>コールバックで処理が止まる条件</h3>
          <p>
            <code>before_action</code> の中で <code>head</code>、<code>render</code>、<code>redirect_to</code>{' '}
            のどれかを呼び出すと、Railsはその先のコールバックとアクションを実行しません。メソッドが{' '}
            <code>false</code> や <code>nil</code> を返しただけでは止まりません。
          </p>
          <p>
            権限を確認する処理で「許可しない」と判定しても、レスポンスを設定し忘れるとアクションが実行されます。第14章のように、拒否する場合のテストもRSpecで書いておきます。
          </p>
          <h3>親クラスが登録したコールバック</h3>
          <p>
            自分のコントローラーに書いていないコールバックも実行されます。次のリクエストで確認しましょう。
          </p>
          {inspect('CSRFトークンを付けずに名前を変更したリクエストを見る', 'token')}
          <p>
            <code>require_account</code> より前に <code>verify_authenticity_token</code>{' '}
            が実行されました。親クラスの <code>protect_from_forgery</code>{' '}
            が登録したもので、第13章で見たフォームのCSRFトークンを検証します。<code>before_action</code>{' '}
            は登録した順に実行されるので、親クラスで先に登録した処理が先になります。
          </p>
          <CodeBlock
            title="RosterControllerに登録されたコールバックを調べる"
            lang="rb"
            code={
              'RosterController._process_action_callbacks.map { |c| [c.kind, c.filter] }\n' +
              requestData
                .callbacks!.map(
                  ([kind, filter], i, list) =>
                    `# ${i ? ' ' : '['}[:${kind}, :${filter}]${i + 1 < list.length ? ',' : ']'}`,
                )
                .join('\n')
            }
          />
          <p>
            この一覧には親クラスから継承したコールバックも表示されます。
            <code>verify_same_origin_request</code> も <code>protect_from_forgery</code>{' '}
            が登録したもので、JavaScriptのレスポンスを別のサイトのページから読み込めないようにします。名前が{' '}
            <code>_</code>{' '}
            で始まるメソッドはRailsの内部用です。アプリのコードには書かず、開発環境のコンソールで調べるときだけ使います。
          </p>
          <h3>after_actionが実行されない場合</h3>
          <p>
            次は、担当していないイベントの名簿を開こうとしたリクエストです。<code>note_view</code>{' '}
            が呼び出されるかを確認してください。
          </p>
          {inspect('別のイベントの主催者が開いたリクエストを見る', 'owner')}
          <p>
            今度は <code>show</code> の途中で例外が発生しました。レスポンスは404になりましたが、
            <code>note_view</code> は実行されていません。閲覧の記録を <code>after_action</code>{' '}
            だけに任せると、拒否したリクエストは記録に残りません。
          </p>
          <Decision
            label="拒否した操作もログに記録する"
            hint="主催者から「権限がなくて名簿を開けなかった操作も、後で調べられるようにしたい」と依頼がありました。記録する処理をどこに書きますか。"
            options={[
              [
                '今の after_action をそのまま使う',
                'before_action で止まったリクエストや、例外が発生したリクエストでは実行されません。成功した閲覧だけが記録に残ります。',
                false,
              ],
              [
                '401や404を返す処理の中でも記録する',
                'require_account と rescue_from の処理で記録すれば、拒否した理由も区別して残せます。両方の場合をRSpecでテストしましょう。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>例外が発生したときに404や500を返す処理</h2>
          <p>
            実習の8件のうち2件は404です。「URLの間違い」と「別のイベントの主催者」を続けて選び、ログを比べてください。
          </p>
          {inspect('URLを間違えたリクエストを見る', 'route')}
          <p>
            URLを間違えたほうには <code>Processing by</code>{' '}
            の行がありません。この行はコントローラーの処理が始まるときに出力されます。この行がなければルートを、あればコントローラーの中を調べます。
          </p>
          <h3>rescue_fromで例外を処理する</h3>
          <CodeBlock title="RosterControllerの親クラス" lang="rb" code={rescued} />
          <p>
            <code>rescue_from</code>{' '}
            には例外のクラスと、その例外が発生したときの処理を書きます。別のイベントの主催者が開いたときの{' '}
            <code>ActiveRecord::RecordNotFound</code> は、ここで404のレスポンスに変わりました。ログの{' '}
            <code>rescue_from handled</code>{' '}
            の行から、元の例外と発生した場所が分かります。レコードが見つからない例外はActive
            Recordの中で発生するので、出力されるのはアプリの行ではなく、Active
            Recordの行です。アプリのどの検索だったかは <code>WHERE</code> の後の条件から探します。
          </p>
          <p>
            <code>rescue_from handled</code> の行が出力されるのはRails
            8.1からです。8.0までのアプリでは例外が発生したことがログに残らないので、<code>rescue_from</code>{' '}
            に書いた処理の中で、例外のクラス名とメッセージをログに出力しておきます。
          </p>
          <CodeBlock
            title="Rails 8.1.2　action_controller/metal/rescue.rb から抜粋"
            lang="rb"
            code={
              'def process_action(*)\n  super\nrescue Exception => exception\n  # 中略\n  rescue_with_handler(exception) || raise\nend'
            }
          />
          <p>
            <code>super</code>{' '}
            の先でコールバックとアクションが実行されます。第28章で見たように、継承チェーンにある同じ名前のメソッドを順に呼び出す仕組みです。途中で例外が発生すると、その例外が変数の{' '}
            <code>exception</code> に代入され、<code>rescue_with_handler</code> が対応する{' '}
            <code>rescue_from</code> を探します。見つからなければ <code>raise</code>{' '}
            で同じ例外をもう一度発生させ、呼び出し元に伝えます。
          </p>
          <h3>rescue_fromで処理しなかった例外</h3>
          <p>
            対応する <code>rescue_from</code>{' '}
            がどのコントローラーにもない例外は、どこで処理されるのでしょうか。
          </p>
          {inspect('番号検索で例外が発生したリクエストを見る', 'error')}
          <p>
            第27章で修正する前のコードに戻し、2番を検索しました。<code>KeyError</code> に対応する{' '}
            <code>rescue_from</code> はないので、例外は呼び出し元を順にさかのぼります。
            <code>DebugExceptions</code> が例外のクラス名とバックトレースをログに出力し、
            <code>ShowExceptions</code> が <code>public/500.html</code>{' '}
            の内容をステータスコード500で返しました。
          </p>
          <details className="repair-result">
            <summary>第27章のバックトレースの続きを見る</summary>
            <CodeBlock lang="txt" title="例外が発生した場所から外側へ" code={frames.join('\n')} />
            <p>
              ふだんのログにはアプリのコードの行だけが残ります。その先には、ルーターとミドルウェアの{' '}
              <code>call</code> がミドルウェアスタックとは逆の順番で並んでいます。親クラスで定義した{' '}
              <code>call</code> は親クラスの名前で表示されます。
              <code>Rack::Session::Abstract::Persisted</code>{' '}
              の行がCookieStore、2つあるExecutorのうち先に出てくるほうがReloaderです。
            </p>
          </details>
          <p>
            ローカルの開発環境で例外の詳しい画面が表示されるのは、<code>DebugExceptions</code>{' '}
            が先に画面を作るからです。この画面を表示するかどうかは、環境ごとの設定ファイルの{' '}
            <code>config.consider_all_requests_local</code>{' '}
            で決まります。今回のアプリでも詳しい画面を表示する設定にすると、見出しは「
            {'detailed' in failed && failed.detailed?.heading}
            」になりました。本番環境ではコードや値をユーザーに見せないように <code>false</code> にします。
          </p>
          <Hint>
            <code>rescue_from</code> がなくても、<code>RecordNotFound</code>{' '}
            が発生するとRailsは404を返します。<code>ShowExceptions</code>{' '}
            が例外のクラスに対応するステータスコードを調べるからです。対応するステータスコードが決まっていない例外は500になります。
          </Hint>
          <p>
            <code>public/500.html</code>{' '}
            は静的なファイルなので、イベント名やログイン中の会員名は表示できません。アプリのビューでエラー画面を作るには、
            <code>config.exceptions_app = routes</code> と設定し、<code>/404</code> や <code>/500</code>{' '}
            のルートとアクションを用意します。例外が発生すると、<code>ShowExceptions</code>{' '}
            がステータスコードと同じ名前のパスのアクションを呼び出します。
          </p>
          <p>
            エラー画面のアクションでも例外が発生すると、Railsは「500 Internal Server
            Error」で始まる英語の文だけを返します。DBが停止しているのに、エラー画面でもDBから会員名を取得しようとすると、この状態になります。
            <code>/500</code> のアクションではDBを使わず、<code>public/500.html</code>{' '}
            の内容をそのまま返してください。
          </p>
          <h3>ログの行から次に調べる場所を決める</h3>
          <p>
            Railsのログにどの行が残っているかを見ると、リクエストの処理がどこまで進んだかが分かります。残っている行に合わせて、次の表の場所を調べます。
          </p>
          <Rows
            label="ログの行と、次に調べる場所"
            columns={['ログの行', '次に調べる場所']}
            rows={[
              ['Started もない', 'Nginxのログ、publicのファイル、許可するホスト名の設定'],
              ['Started はあるが Processing by がない', 'ルートのパスとHTTPメソッド'],
              ['Filter chain halted', 'その行に名前が出ているコールバック'],
              ['rescue_from handled', '元の例外が発生した行と、そのときの検索条件'],
              ['Completed 500 と例外のクラス名', 'バックトレースの先頭にあるアプリのコードの行'],
            ]}
          />
          <p>
            どの行もないときは、リクエストがPumaまで届いたかも調べます。第24章のように、Nginxのログで転送先とステータスコードを確認します。
          </p>
          <Decision
            label="出荷一覧が404になる原因を調べる"
            hint="通販サイトで、別の倉庫に異動した担当者が出荷一覧を開くと404になります。ログには Started と Processing by ShipmentsController#index の行があります。どこから調べますか。"
            options={[
              [
                '担当者の倉庫を検索する処理と、その検索条件',
                '異動する前の倉庫で検索しているのかもしれません。rescue_from handled の行があれば、どの検索で見つからなかったかも分かります。',
                true,
              ],
              [
                'routes.rb に一覧のルートがあるか',
                'Processing by があるので、ルートは見つかっています。コントローラーの中で404になった理由を調べます。',
                false,
              ],
            ]}
          />
          <p>
            これで、リクエストが <code>show</code>{' '}
            に届いたかどうかをログから判断できます。次の章ではアクションの中で名簿のSQLがいつ発行され、どのように画面が作られるかを追います。
          </p>
        </>
      </Reading>
    </>
  )
}
