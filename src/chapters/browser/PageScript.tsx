import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { scriptData, styleRows, type Way } from '../../labs/browser/pageScript'
import {
  CrossLab,
  LoadLab,
  SendLab,
  SlotLab,
  StyleLab,
  type CrossView,
  type SendView,
  type SlotView,
  type StyleView,
} from './PageScriptLab'
import routes from '../../../examples/page_script/page/config/routes.rb?raw'
import seatsController from '../../../examples/page_script/page/app/controllers/seats_controller.rb?raw'
import eventPage from '../../../examples/page_script/page/app/views/events/show.html.erb?raw'
import plainTag from '../../../examples/page_script/page/app/views/scripts/_plain.html.erb?raw'
import firstSeats from '../../../examples/page_script/before/first/app/javascript/seats.js?raw'
import pins from '../../../examples/page_script/before/only_seats/config/importmap.rb?raw'
import entry from '../../../examples/page_script/before/only_seats/app/javascript/application.js?raw'
import seats from '../../../examples/page_script/page/app/javascript/seats.js?raw'
import firstSend from '../../../examples/page_script/before/v1/app/javascript/entry.js?raw'
import reservations from '../../../examples/page_script/page/app/controllers/reservations_controller.rb?raw'
import tokenSend from '../../../examples/page_script/before/v2/app/javascript/entry.js?raw'
import login from '../../../examples/page_script/page/app/controllers/application_controller.rb?raw'
import finalSend from '../../../examples/page_script/page/app/javascript/entry.js?raw'
import firstNames from '../../../examples/page_script/before/v2/app/javascript/names.js?raw'
import guide from '../../../examples/page_script/guide/guide.js?raw'
import cors from '../../../examples/page_script/page/config/initializers/cors.rb?raw'
import streamController from '../../../examples/page_script/page/app/controllers/seat_streams_controller.rb?raw'
import streamScript from '../../../examples/page_script/page/app/javascript/seats_stream.js?raw'
import channel from '../../../examples/page_script/page/app/channels/seats_channel.rb?raw'
import cableScript from '../../../examples/page_script/page/app/javascript/seats_cable.js?raw'

const seatsLine = eventPage.split('\n').find((line) => line.includes('data-seats-url'))!

export function PageScript({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [way, setWay] = useState<Way>('plain')
  const [send, setSend] = useState<SendView>({ topic: 'send', code: 'v1', state: 'active', writer: 'html', guest: 'script' })
  const [cross, setCross] = useState<CrossView>({ ask: 'read', policy: 'none' })
  const [slot, setSlot] = useState<SlotView>({ channel: 'poll', crowd: '0' })
  const [style, setStyle] = useState<StyleView>({ wish: 'place', style: 'html' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <LoadLab way={way} select={setWay} />
        ) : tab === 1 ? (
          <SendLab view={send} select={setSend} />
        ) : tab === 2 ? (
          <CrossLab view={cross} select={setCross} />
        ) : tab === 3 ? (
          <SlotLab view={slot} select={setSlot} />
        ) : (
          <StyleLab view={style} select={setStyle} />
        )}
      </Panel>
      <Reading id="50" tab={tab}>
        <>
          <h2>開いたままの募集ページに、最新の残席数を表示したい</h2>
          <p>
            天体観測会の募集ページには残席数を表示しています。青木さんが「残り2人」のページを開いたまま予定を確認している間に、1人が申し込みました。それでも、青木さんの画面は「残り2人」のままです。Railsはリクエストを受け取ったときの残席数でHTMLを作るからです。
          </p>
          <p>
            表示した後に画面の一部を書き換えるには、ブラウザの中で動くJavaScriptという言語を使います。先に、最新の残席数をJSONで返すURLを用意します。
          </p>
          <CodeBlock title="config/routes.rb（一部）" lang="rb" code={extractRegion(routes, 'seats')} />
          <CodeBlock
            title="app/controllers/seats_controller.rb"
            lang="rb"
            code={extractRegion(seatsController, 'show')}
          />
          <p>
            <code>seats_left</code> は定員から予約中の人数を引いた値を返すメソッドです。<code>Event</code> に{' '}
            <code>def seats_left = capacity - reservations.confirmed.count</code> と書いておきます。
          </p>
          <p>
            単数形の <code>resource</code>{' '}
            は、IDで選ぶ必要のないデータのルートを定義します。残席数はイベントごとに1つなので、URLは{' '}
            <code>/events/7/seats</code> です。ログインしていない人も募集ページを見るため、
            <code>skip_before_action</code> でログインの確認を省きました。
          </p>
          <p>
            ビューでは残席数の要素に取得先のURLを書きます。<code>data-</code>{' '}
            で始まる属性は画面に表示されず、JavaScriptに値を渡すために使えます。
          </p>
          <CodeBlock title="app/views/events/show.html.erb（一部）" lang="erb" code={seatsLine} />
          <p>次のJavaScriptはこのURLから30秒ごとに残席数を取得し、画面の文字を置き換えます。</p>
          <CodeBlock lang="js" title="app/javascript/seats.js" code={firstSeats} />
          <p>
            <code>const</code> は変数を宣言する書き方で、後から別の値を代入できません。<code>function</code>{' '}
            はRubyの <code>def</code> に当たり、<code>{'{ }'}</code> の中に処理を書きます。
          </p>
          <p>
            <code>document.querySelector</code> は条件に合う最初の要素をページから探します。
            <code>[data-seats-url]</code> は「この属性を持つ要素」という条件です。属性の値は{' '}
            <code>dataset.seatsUrl</code> のように、<code>data-</code>{' '}
            を省き、ハイフンの次の文字を大文字にした名前で読みます。
          </p>
          <p>
            <code>fetch</code> はHTTPリクエストを送る関数です。<code>await</code>{' '}
            を付けると、画面の操作を止めずにレスポンスを待ち、届いてから次の行に進みます。
            <code>await</code> を使う関数には <code>async</code> を付けます。<code>response.json()</code>{' '}
            は届いたJSONをJavaScriptの値に変換します。
          </p>
          <p>
            <code>textContent</code> に代入すると、要素の文字が置き換わります。バッククォートで囲んだ文字列の{' '}
            <code>{'${ }'}</code> は、Rubyの <code>{'#{ }'}</code> と同じように値を埋め込む書き方です。
            <code>setInterval</code> は30,000ミリ秒（30秒）ごとに関数を呼び出します。
          </p>
          <h3>読み込んだのに、残席数が変わらない</h3>
          <p>
            レイアウトの <code>{'<head>'}</code> でこのファイルを読み込みます。
            <code>javascript_include_tag</code> はファイルのURLを調べて <code>{'<script>'}</code>{' '}
            タグを出力するメソッドです。
          </p>
          <CodeBlock title="app/views/layouts/application.html.erb（headの中）" lang="erb" code={plainTag.trim()} />
          {show('通常のscriptで読み込む', () => setWay('plain'))}
          <p>
            30秒たっても「残り2人」のままです。ブラウザで発生したJavaScriptの例外は、Railsのログに出ません。ChromeではF12キーで開発者ツールを開き、「Console」というタブで確認します。
          </p>
          <p>
            最後の行の <code>2:19</code> は、2行目の19文字目で例外が発生したことを表します。<code>seats.js</code>{' '}
            の2行目で、<code>null</code> の <code>dataset</code>{' '}
            を読もうとしていました。<code>null</code> はRubyの <code>nil</code> に当たり、
            <code>querySelector</code> は要素が見つからないときに <code>null</code> を返します。
          </p>
          <p>
            ブラウザはHTMLを上から順に読み、途中に <code>{'<script>'}</code>{' '}
            があると、実行し終えるまで続きを読みません。<code>{'<head>'}</code>{' '}
            の中のJavaScriptを実行したとき、<code>{'<body>'}</code> にある残席数の要素はまだ作られていませんでした。
            <code>javascript_include_tag "seats", type: "module"</code>{' '}
            と書くと、HTMLを最後まで読んだ後に実行されます。
          </p>
          {show('type="module" を付ける', () => setWay('module'))}
          <p>今度はエラーが出ず、30秒後に「残り1人」へ変わりました。</p>
          <h3>ファイルを分けて読み込む</h3>
          <p>
            申し込みや名簿の処理も追加するので、機能ごとにファイルを分けます。<code>type="module"</code>{' '}
            のファイルからは、<code>import</code> で別のファイルを読み込めます。
          </p>
          <CodeBlock lang="js" title="app/javascript/application.js" code={entry} />
          <p>
            これだけでは、<code>seats</code>{' '}
            がどのURLのファイルなのか、ブラウザには分かりません。第25章で見たとおり、本番環境のファイル名は内容によって変わるので、URLを直接書いておくこともできません。そこで、名前とURLの対応をHTMLに書いておきます。ブラウザのこの機能をimportmapと呼びます。
          </p>
          <p>
            Railsでは <code>importmap-rails</code> というgemを使います。<code>config/importmap.rb</code> に{' '}
            <code>pin</code> で名前を登録すると、レイアウトに書いた <code>javascript_importmap_tags</code>{' '}
            が対応を出力します。
          </p>
          <CodeBlock title="config/importmap.rb" lang="rb" code={pins.trim()} />
          <p>
            標準の構成で作ったアプリには、このgemが初めから入っています。第2章のように <code>--minimal</code>{' '}
            を付けて作ったアプリでは、<code>bundle add importmap-rails</code> と{' '}
            <code>bin/rails importmap:install</code> を実行して追加します。
          </p>
          {show('importmapで読み込む', () => setWay('importmap'))}
          <p>
            <code>{'<script type="importmap">'}</code> に、<code>seats</code>{' '}
            と実際のURLの対応が出力されました。<code>modulepreload</code>{' '}
            の行は、使うファイルを先に取得しておく指定です。<code>data-turbo-track</code>{' '}
            は第12章で触れたTurboのための属性で、Turboがなければ何もしません。
          </p>
          <p>
            <code>seats.js</code> の間隔だけを15秒に変えると、変わったのは <code>seats.js</code>{' '}
            のURLだけでした。<code>application.js</code>{' '}
            には名前しか書いていないので、ブラウザは <code>seats.js</code> だけを取得し直します。
          </p>
          <p>
            新しいファイルを追加したときに <code>pin</code> を忘れると、次のようになります。
          </p>
          {show('pinを書き忘れる', () => setWay('unpinned'))}
          <p>
            <code>seats</code>{' '}
            に対応するURLが見つからないというエラーです。エラーメッセージは相対パスの書き方を案内していますが、直すのは{' '}
            <code>config/importmap.rb</code> です。
          </p>
          <Hint>
            既存のアプリには、複数のJavaScriptを1つのファイルにまとめてから配信しているものもあります。この処理をバンドルと呼び、esbuildやViteなどのツールを使います。
            <code>package.json</code>{' '}
            にツールの名前があれば、この方法です。開発中は、変更したファイルをまとめ直すコマンドも一緒に動かします。JavaScriptを直しても画面が変わらないときは、
            <code>Procfile.dev</code> に書かれたそのコマンドが動いているかを確認してください。デプロイでは{' '}
            <code>assets:precompile</code>{' '}
            がこの処理も実行します。このコマンドを第25章のようにサーバーで実行するなら、サーバーにもNode.jsをインストールします。
          </Hint>
          <h3>画面が変わらないときに調べる順番</h3>
          <p>
            開発者ツールの「Network」には、ブラウザが送ったリクエストが1行ずつ並びます。記録されるのは開発者ツールを開いている間だけなので、開いてからページを再読み込みします。「JS」や「Fetch/XHR」のボタンを押すと、その種類のリクエストに絞り込めます。次の表の上の行から順に確認します。
          </p>
          <Rows
            label="開発者ツールで調べる順番"
            columns={['見る場所', '正しく動いているとき', '違うときに調べるもの']}
            rows={[
              ['Console', 'エラーが出ていない', '表示されたファイル名と行番号'],
              ['Networkの「JS」', 'seats.jsが200で並ぶ', 'importmap.rbのpin'],
              ['Networkの「Fetch/XHR」', '/events/7/seatsが30秒ごとに増える', 'application.jsのimportと、setIntervalを実行しているか'],
              ['そのレスポンス', '200で、JSONにseats_leftがある', 'Railsのログとコントローラー'],
            ]}
          />
          <p>
            <code>import</code> だけを書き忘れると、Consoleにエラーは出ません。<code>modulepreload</code> の指定で{' '}
            <code>seats.js</code>{' '}
            は取得されるので「JS」にも並びますが、中の処理は実行されません。どこまで実行されたかを調べるときは、
            <code>console.log("updateSeats", url)</code>{' '}
            のような行を追加します。<code>console.log</code> は、渡した値をConsoleに表示する関数です。
          </p>
          <p>
            募集ページで動いたら、ほかのページのConsoleも確認します。<code>application.js</code>{' '}
            は、同じレイアウトを使うすべてのページで読み込まれるからです。主催者の名簿のページには残席数がないので、
            <code>seats</code> が <code>null</code>{' '}
            になって例外が発生し、その後に読み込む名簿用の処理まで実行されませんでした。
            <code>dataset</code> を読む行は <code>updateSeats</code> の中に移し、<code>setInterval</code>{' '}
            は要素があるときだけ実行します。
          </p>
          <CodeBlock lang="js" title="app/javascript/seats.js（最後の行）" code={seats.trim().split('\n').at(-1)!} />
          <Decision
            label="図書館の蔵書ページ"
            hint="図書館の蔵書ページに、貸し出し中かどうかを1分ごとに更新する stock.js を追加しました。5分待っても画面は変わらず、Consoleにエラーもありません。Networkの「JS」には stock.js が200で並んでいますが、「Fetch/XHR」には何も増えません。どこから調べますか。"
            options={[
              [
                'application.js に import があるかを調べる',
                'pinだけを書いてimportを忘れると、ファイルは取得されますが、中の処理は実行されません。importがあれば、stock.jsの1行目に console.log を書き、実行されているかを確認します。',
                true,
              ],
              [
                'stock.js の fetch の書き方を調べる',
                'fetchが失敗したのなら、「Fetch/XHR」に失敗したリクエストが並ぶか、Consoleにエラーが出ます。どちらもないので、fetchの行まで進んでいません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>申し込みの結果を、同じページに表示する</h2>
          <p>
            主催者から「案内を読みながら申し込めるように、別の画面へ移らずに結果を表示してほしい」と頼まれました。フォームの送信にも{' '}
            <code>fetch</code> を使います。
          </p>
          <CodeBlock lang="js" title="app/javascript/entry.js" code={firstSend} />
          <p>
            <code>#entry</code> は「<code>id</code> が <code>entry</code> の要素」という条件です。
            <code>addEventListener("submit", send)</code> は、フォームを送信するときに <code>send</code>{' '}
            を呼び出す指定です。ブラウザがふだん行う送信と画面の移動は、<code>event.preventDefault()</code>{' '}
            で止めます。
          </p>
          <p>
            代わりに <code>fetch</code> で、送信先のURL、メソッド、ヘッダー、本文を指定して送ります。
            <code>form.action</code> はフォームのHTMLに書かれた送信先のURL、<code>form.elements.name.value</code>{' '}
            は <code>name</code> という入力欄の値です。<code>JSON.stringify</code>{' '}
            はJavaScriptの値をJSONの文字列に変換します。
          </p>
          <CodeBlock
            title="app/controllers/reservations_controller.rb"
            lang="rb"
            code={extractRegion(reservations, 'create')}
          />
          <p>
            JSONで届いた <code>name</code> も <code>params</code> から読めます。<code>respond_to</code>{' '}
            はリクエストの <code>Accept</code>{' '}
            ヘッダーを見て、JSONとHTMLのどちらを返すかを選ぶメソッドです。<code>Accept</code> を指定しない <code>fetch</code>{' '}
            は、どの形式でもよいと伝えるので、先に書いたJSONが返ります。HTMLの処理も残したので、JavaScriptを読み込めなかった画面からも、これまでどおり申し込めます。
          </p>
          {show('ログイン中に申し込む', () => setSend({ ...send, topic: 'send', code: 'v1', state: 'active' }))}
          <p>
            422が返り、画面には何も表示されません。<code>fetch</code>{' '}
            はページと同じ予約アプリへのリクエストにCookieを付けるので、フォームと同じように、第17章で扱ったCSRFトークンが必要です。レイアウトの{' '}
            <code>csrf_meta_tags</code> が <code>{'<head>'}</code> に出力したトークンを、ヘッダーで送ります。
          </p>
          <CodeBlock lang="js" title="app/javascript/entry.js（sendの一部）" code={extractRegion(tokenSend, 'token')} />
          {show('CSRFトークンを追加する', () => setSend({ ...send, topic: 'send', code: 'v2', state: 'active' }))}
          <p>201が返り、予約番号が表示されました。</p>
          <h3>満席なのに「受け付けました」と表示される</h3>
          <p>同じコードのまま、満席のときに申し込みます。</p>
          {show('満席のときに申し込む', () => setSend({ ...send, topic: 'send', code: 'v2', state: 'full' }))}
          <p>
            予約は登録されていないのに、「受け付けました」と表示されました。<code>fetch</code>{' '}
            は409や500が返っても例外を発生させず、次の行へ進みます。例外が発生するのは、通信できなかったときなどです。409のJSONには予約番号がありませんが、JavaScriptでは存在しない項目を読んでも例外にならず、<code>undefined</code>{' '}
            という値が返ります。画面のメッセージにも、その <code>undefined</code>{' '}
            が入りました。成功したかどうかは、ステータスコードが200番台のときに{' '}
            <code>true</code> になる <code>response.ok</code> で判定します。
          </p>
          <p>ログインの期限が切れた後に申し込むと、別の問題が起きます。</p>
          {show('期限が切れた後に申し込む', () => setSend({ ...send, topic: 'send', code: 'v2', state: 'expired' }))}
          <p>
            <code>response.ok</code> は <code>true</code> です。第13章の <code>require_account</code>{' '}
            は401だけを返していましたが、今は <code>ApplicationController</code>{' '}
            に移し、ログイン画面へ302でリダイレクトするように変えてあります。<code>fetch</code>{' '}
            はリダイレクトを自動でたどり、ログイン画面のHTMLを200で受け取りました。それをJSONとして読もうとして例外が発生し、画面には何も表示されません。
          </p>
          <p>JSONを求めるリクエストには、リダイレクトの代わりに401とメッセージを返します。</p>
          <CodeBlock
            title="app/controllers/application_controller.rb（一部）"
            lang="rb"
            code={extractRegion(login, 'require')}
          />
          <p>
            <code>format.any</code> は、上に書いた形式のほかをすべて受け取ります。<code>format.html</code>{' '}
            と書くと、期限が切れた人が <code>.csv</code>{' '}
            で終わるダウンロードのURLを開いたとき、どちらにも当てはまらないので406のエラー画面になります。
          </p>
          <p>
            JavaScriptでは、<code>Accept: application/json</code>{' '}
            を付けてJSONを求め、結果によって表示するメッセージを変えます。
          </p>
          <CodeBlock lang="js" title="app/javascript/entry.js（sendの一部）" code={extractRegion(finalSend, 'final')} />
          <p>
            <code>条件 ? 値1 : 値2</code> はRubyと同じ書き方です。<code>??</code>{' '}
            は、左の値がないときに右の値を使います。500のときにRailsが返すJSONには <code>message</code>{' '}
            がないので、右のメッセージを表示します。
          </p>
          {show('期限切れのまま、直したコードで申し込む', () => setSend({ ...send, topic: 'send', code: 'final', state: 'expired' }))}
          <p>
            「ログインし直してください」と表示されました。<code>seats.js</code> にも <code>response.ok</code>{' '}
            の確認を追加します。取得に失敗したら何もせず、30秒後にもう一度取得します。
          </p>
          <CodeBlock lang="js" title="app/javascript/seats.js" code={seats} />
          <Hint>
            通信が切れると <code>fetch</code> が例外を発生させます。申し込みでは <code>try</code> と{' '}
            <code>catch</code>{' '}
            で受け取り、「予約の一覧で、申し込みが済んでいるかを確認してください」と表示します。レスポンスが届かなかっただけで、予約は登録されているかもしれないからです。
          </Hint>
          <h3>受け取った名前をHTMLとして表示しない</h3>
          <p>
            主催者の名簿のページでは、JSONで受け取った名前を一覧に追加します。ERBの <code>{'<%= %>'}</code>{' '}
            は、第4章で見たとおり文字をエスケープします。JavaScriptで表示する名前は、ERBを通りません。
          </p>
          <CodeBlock lang="js" title="app/javascript/names.js（一部）" code={extractRegion(firstNames, 'loop')} />
          <p>
            <code>for (const 変数 of 配列)</code> はRubyの <code>each</code> と同じ繰り返しです。
            <code>createElement</code> で要素を作り、<code>append</code> で一覧の最後に追加します。
            <code>innerHTML</code> に代入した文字列は、HTMLとして解釈されます。
          </p>
          {show('<script>を含む名前を表示する', () => setSend({ ...send, topic: 'name', writer: 'html', guest: 'script' }))}
          <p>
            JavaScriptは実行されませんでした。<code>innerHTML</code> で追加した <code>{'<script>'}</code>{' '}
            は実行しないと、HTMLの仕様で決められているからです。ただし、ほかのタグにJavaScriptを書いた名前では実行されます。
          </p>
          {show('<img>を含む名前を表示する', () => setSend({ ...send, topic: 'name', writer: 'html', guest: 'image' }))}
          <p>
            <code>{'<img>'}</code>{' '}
            には、画像を読み込めなかったときに実行するJavaScriptを書けます。それが主催者の画面で実行され、ページのタイトルが変わりました。リクエストには主催者のCookieが付くので、名簿を読む処理や、予約を取り消す処理も実行できます。
          </p>
          <p>
            文字として表示するときは <code>textContent</code> に代入します。
          </p>
          {show('textContentで表示する', () => setSend({ ...send, topic: 'name', writer: 'text', guest: 'image' }))}
          <p>
            入力された文字がそのまま表示されました。コードレビューでは <code>innerHTML</code>{' '}
            を検索し、ユーザーが入力した値を代入していないかを確認します。HTMLごと差し替えたいときは、ERBで作ったHTMLをRailsから受け取れば、
            <code>{'<%= %>'}</code> がエスケープします。
          </p>
          <Decision
            label="倉庫の出荷ボタン"
            hint="倉庫の画面で「出荷済みにする」を押しても、表示が変わらないことがあります。Networkには、POSTの302と、/login への200が並んでいました。どのように直しますか。"
            options={[
              [
                '期限切れのときは401のJSONを返し、ログインし直すように表示する',
                '作業者は、出荷がまだ記録されていないことと、次に何をすればよいかを画面で確認できます。',
                true,
              ],
              [
                'response.ok が true なら、出荷済みと表示する',
                'ログイン画面のHTMLも200で届くので、trueになります。出荷を記録していないのに、画面には出荷済みと表示されます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>案内サイトのページから、残席数を取得できない</h2>
          <p>
            第49章の案内サイトから、講座を紹介するページにも残席数を表示したいと相談が来ました。案内サイトのページのJavaScriptから、残席数のURLを直接呼び出します。
          </p>
          <CodeBlock lang="js" title="案内サイトの guide.js（一部）" code={extractRegion(guide, 'seats')} />
          {show('残席数を取得する', () => setCross({ ask: 'read', policy: 'none' }))}
          <p>
            予約アプリは200とJSONを返しています。それでも案内サイトのJavaScriptでは、<code>Failed to fetch</code>{' '}
            という例外が発生しました。レスポンスを渡さなかったのはChromeです。
          </p>
          <p>
            URLの <code>https</code>、ホスト名、ポート番号の組み合わせをオリジンと呼びます。案内サイトは{' '}
            <code>https://kouza.example.org</code>、予約アプリは <code>https://events.example.com</code>{' '}
            なので、オリジンが違います。ブラウザは、別のオリジンから届いたレスポンスを、そのサーバーの許可がなければJavaScriptに渡しません。この制限がないと、悪意のあるページを開いただけで、ログイン中のほかのサイトの内容を読み取られるおそれがあります。
          </p>
          <p>
            許可するときは、サーバーがレスポンスのヘッダーで伝えます。この仕組みをCORSと呼びます。Railsでは{' '}
            <code>rack-cors</code> というgemで設定します。
          </p>
          <CodeBlock title="config/initializers/cors.rb" lang="rb" code={cors.trim()} />
          <p>
            <code>origins</code> には呼び出し元のオリジンを、<code>resource</code>{' '}
            には許可するパスとメソッドを書きます。パスの <code>*</code>{' '}
            には、どのイベントIDも当てはまります。<code>insert_before 0</code>{' '}
            は、第31章で調べたミドルウェアスタックの一番外側に追加する指定です。リクエストがルーティングに届く前に、許可を返すためです。
          </p>
          {show('残席数のGETを許可する', () => setCross({ ask: 'read', policy: 'read' }))}
          <p>
            <code>Access-Control-Allow-Origin</code>{' '}
            に案内サイトのオリジンが付き、案内サイトの画面に「残り2人」と表示されました。
          </p>
          <h3>JSONのPOSTは、送る前に確認される</h3>
          <p>同じ設定のまま、案内サイトのページから第49章のAPIに申し込みを送ります。</p>
          {show('申し込みを送る', () => setCross({ ask: 'write', policy: 'read' }))}
          <p>
            予約アプリに届いたのは <code>OPTIONS</code>{' '}
            だけで、POSTは届いていません。別のオリジンにJSONを送る場合、Chromeは先に <code>OPTIONS</code>{' '}
            というメソッドで、このPOSTを送ってよいかをサーバーに問い合わせます。これをプリフライトと呼びます。レスポンスに許可のヘッダーがなければ、POSTは送られません。
          </p>
          <p>
            どのPOSTにもプリフライトがあるわけではありません。HTMLのフォームで送れる形式のPOSTは、CORSを設定していなくても別のサイトから届きます。CORSは、第17章で扱ったCSRFトークンの代わりにはなりません。
          </p>
          <h3>申し込みは、ブラウザから直接受け付けない</h3>
          <p>設定でAPIのPOSTも許可すると、案内サイトのページから申し込めます。</p>
          {show('POSTも許可する', () => setCross({ ask: 'write', policy: 'write' }))}
          <p>
            予約は登録されました。ただし、このAPIはトークンで案内サイトを識別しています。ブラウザから送るには、トークンをJavaScriptに書くことになります。
          </p>
          <CodeBlock lang="js" title="案内サイトの guide.js（一部）" code={extractRegion(guide, 'book')} />
          <p>
            JavaScriptのファイルは、ページを開いた人なら誰でも読めます。トークンを読んだ人は、案内サイトになりすまして申し込みを送れます。CORSの設定では、これを防げません。許可のヘッダーを確認するのはブラウザだけだからです。何も許可していない予約アプリに、<code>curl</code>{' '}
            でリクエストを送りました。
          </p>
          <Shell
            title="許可の設定がない予約アプリから、残席数を取得する"
            code={`$ curl https://events.example.com/events/7/seats\n${scriptData.curl.body}`}
          />
          <p>
            残席数がそのまま返りました。何を確認するかによって、使う仕組みは違います。
          </p>
          <Rows
            label="リクエストを受け付けるときに確認すること"
            columns={['確認すること', '使う仕組み']}
            rows={[
              ['誰が送ったリクエストか', 'ログイン、APIのトークン'],
              ['そのデータを読んだり変えたりしてよい人か', '第14章の権限の確認'],
              ['本人が意図した操作か', 'CSRFトークン'],
              ['どのサイトのJavaScriptに、レスポンスを渡すか', 'CORS'],
            ]}
          />
          <p>
            案内サイトのページに直接許可するのは、誰に見せてもよい残席数のGETだけにします。申し込みは第49章のとおり、案内サイトのサーバーから送ってもらいます。トークンはサーバーの中だけに置けます。
          </p>
          <Decision
            label="図書館の検索API"
            hint="図書館のアプリには、蔵書を検索するAPIと、貸し出しの記録を返すAPIがあります。学校から、学校のサイトのJavaScriptで蔵書を検索したいと頼まれました。どのように許可しますか。"
            options={[
              [
                '学校のオリジンから、蔵書を検索するGETだけを許可する',
                '頼まれた用途に必要な分だけを許可できます。検索はcurlからも呼び出せるので、回数を制限したいときは、第49章のレート制限を別に設定します。',
                true,
              ],
              [
                'すべてのパスを、どのオリジンからでも許可する',
                '貸し出しの記録や、これから追加するAPIも対象になります。別のサイトが使い始めた後で範囲を狭めると、そのサイトの画面が動かなくなります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>受付の開始直後は、30秒より早く反映したい</h2>
          <p>
            主催者から「申し込みが集中する受付の開始直後は、残席数をもっと早く反映してほしい」と相談がありました。
            <code>seats.js</code>{' '}
            のように一定の間隔で問い合わせる方法を、ポーリングと呼びます。間隔を短くすれば早く反映できますが、残席数が変わっていないときのリクエストも増えます。
          </p>
          <p>
            サーバーから送る方法もあります。SSE（Server-Sent Events）は、1つのHTTPレスポンスを終わらせずに、データを少しずつ送り続ける方法です。
          </p>
          <CodeBlock
            title="app/controllers/seat_streams_controller.rb"
            lang="rb"
            code={extractRegion(streamController, 'show')}
          />
          <p>
            このコントローラーには <code>ActionController::Live</code> を <code>include</code> しています。
            <code>response.stream</code>{' '}
            に書いたデータは、アクションが終わるのを待たずにブラウザへ届きます。<code>SSE</code>{' '}
            は、ハッシュをSSEの形式に変えて書き込むクラスです。<code>loop</code>{' '}
            はブロックを繰り返すメソッドで、画面が閉じられて書き込めなくなると、<code>ClientDisconnected</code>{' '}
            という例外が発生して終わります。<code>ensure</code> に書いた処理は、例外が発生しても実行されます。
          </p>
          <CodeBlock lang="js" title="app/javascript/seats_stream.js（一部）" code={extractRegion(streamScript, 'stream')} />
          <p>
            <code>EventSource</code> はSSEを受け取るブラウザの機能です。<code>{'(event) => { }'}</code>{' '}
            は名前のない関数で、データが届くたびに呼び出されます。
          </p>
          <h3>画面を開いている間、Pumaのスレッドを使い続ける</h3>
          <p>実習のPumaは、違いが見えるようにスレッドを2本にしています。</p>
          {show('SSEで2人が開いたままにする', () => setSlot({ channel: 'stream', crowd: '2' }))}
          <p>
            次の人が募集ページを開いても、3秒の間に何も返りませんでした。第35章で説明したとおり、スレッドはリクエストを処理する実行の単位です。1本のスレッドは、レスポンスを送り終えるまで次のリクエストを処理しません。SSEのレスポンスは画面を閉じるまで終わらないので、2人で2本を使い切りました。
          </p>
          {show('1人が画面を閉じる', () => setSlot({ channel: 'stream', crowd: 'closed' }))}
          <p>
            スレッドが1本空きました。画面を閉じてから空くまでにかかった時間は{(scriptData.updates.stream.released / 1000).toFixed(1)}
            秒です。Railsが切断に気づくのは、その後の書き込みに失敗したときだからです。残席数が変わったときだけ書き込む作りにすると、次に変わるまで、閉じた画面のスレッドが使われたままになります。
          </p>
          <p>
            WebSocketは、ブラウザとサーバーのどちらからでもデータを送れる接続です。RailsではAction Cableという機能で使います。
          </p>
          <CodeBlock title="app/channels/seats_channel.rb" lang="rb" code={channel.trim()} />
          <CodeBlock lang="js" title="app/javascript/seats_cable.js" code={extractRegion(cableScript, 'cable')} />
          <p>
            <code>createConsumer</code> でAction Cableに接続し、<code>subscriptions.create</code> で{' '}
            <code>SeatsChannel</code> に登録します。登録した画面には、<code>stream_from</code> に書いた{' '}
            <code>seats:7</code> 宛てのデータが届き、そのたびに <code>received</code>{' '}
            が呼び出されます。Railsからは、予約を登録した後に{' '}
            <code>{'ActionCable.server.broadcast("seats:7", {seats_left: 1})'}</code> と書いて送ります。
          </p>
          {show('WebSocketで2人が開いたままにする', () => setSlot({ channel: 'cable', crowd: '2' }))}
          <p>
            スレッドは2本とも空いています。Action Cableは接続をPumaのスレッドから切り離し、別の1本のスレッドでまとめて監視します。20本の接続を開いたままにしても、空いているスレッドは2本のままでした。
          </p>
          <p>
            <code>broadcast</code> したデータをどこまで届けるかは、<code>config/cable.yml</code> の <code>adapter</code>{' '}
            で決まります。ローカルで使う <code>async</code>{' '}
            が届けるのは、同じプロセスに接続している画面だけです。別に起動したRailsコンソールから送っても、画面には届きません。Pumaのプロセスやサーバーが複数ある本番環境では、<code>redis</code>{' '}
            を指定してほかのプロセスにもデータを渡します。<code>Gemfile</code> に <code>redis</code> というgemを追加し、<code>cable.yml</code> には接続先のURLも書きます。Rails 8.0以降の新しいアプリには、Redisの代わりにデータベースのテーブルを使うSolid Cableが設定されています。
          </p>
          <h3>ふだんはポーリングを選ぶ</h3>
          <p>スレッドの使い方だけでなく、増える運用も比べて選びます。</p>
          <Rows
            label="残席数を受け取る3つの方法"
            columns={['方法', '反映までの時間', 'サーバーで使うもの', '増える運用']}
            rows={[
              ['ポーリング', '最大で問い合わせの間隔', '問い合わせのたびに、短い時間だけスレッド1本', 'リクエスト数の見積もり'],
              ['SSE', 'サーバーが次に書き込むまで', '1つの画面につき、Pumaのスレッド1本', '同時に開ける数の上限、Nginxの設定'],
              [
                'WebSocket',
                '送信してすぐ',
                '接続を監視するスレッドと、接続ごとのメモリ',
                'プロセスの間でデータを渡すRedisなど、Nginxの設定、デプロイで切れた接続の再接続',
              ],
            ]}
          />
          <p>
            300人が募集ページを開いたまま30秒ごとに問い合わせると、リクエストは1秒に10件です。1件の処理を20ミリ秒と仮定すると、1秒の間にスレッドを使う時間は合計0.2秒です。間隔を10秒に縮めても0.6秒なので、スレッド1本分に届きません。開いている人が増えると、この時間も同じ割合で延びます。数千人が同時に開く日の見積もりは第84章で扱います。
          </p>
          <p>
            表示が10秒遅れても、定員を超えて予約されることはありません。申し込みを受け付けるときに、Railsが残席数をもう一度確認するからです。今回はポーリングのまま、間隔だけを10秒に変えます。
          </p>
          <p>
            WebSocketを選ぶのは、チャットや共同編集のように、1秒以内の反映が必要なときです。SSEは、担当者だけが見る処理の進み具合のように、同時に開く数の上限を決められる画面で使います。
          </p>
          <Hint>
            ローカルでは動くWebSocketが、Nginxを経由すると接続できないことがあります。接続の開始に使う{' '}
            <code>Upgrade</code> と <code>Connection</code>{' '}
            のヘッダーを、Nginxがデフォルトでは転送しないからです。SSEでは、60秒間何も書き込まないと、Nginxが接続を閉じます。導入するときは、ステージング環境でNginxを経由して確認してください。
          </Hint>
          <Decision
            label="病院の待合室の画面"
            hint="病院の待合室にある12台の画面に、次に呼び出す番号を表示します。番号は1分に1回ほど変わり、5秒以内に反映したいという要望です。Pumaのスレッドは全部で5本です。どの方法を使いますか。"
            options={[
              [
                '12台の画面から、5秒ごとにポーリングする',
                'リクエストは1秒に2.4件です。画面が増えても件数から負荷を計算でき、サーバーの設定も変わりません。1秒以内の反映を求められたら、WebSocketを検討します。',
                true,
              ],
              [
                '12台の画面からSSEで接続し、変わった番号を送る',
                '1台の画面がスレッドを1本ずつ使うので、5台目で5本を使い切ります。残りの画面だけでなく、受付の画面も表示できなくなります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>全画面をReactで作り直す提案</h2>
          <p>
            後輩から「JavaScriptを使うなら、全画面をReactで作り直しませんか」と提案がありました。Reactは、画面を部品に分けて作るJavaScriptのライブラリです。ページを移るたびにHTMLを受け取る代わりに、最初に受け取ったページの中身をJavaScriptで書き換え続ける作り方を、SPA（Single Page Application）と呼びます。
          </p>
          <p>
            募集ページを3つの作り方で用意し、同じ仕様変更を加えて比べます。HTMLだけで作るページ、残席数の更新だけにJavaScriptを使うページ、SPAの3つです。SPAの例は、どの行が何をしているかが分かるように、ライブラリを使わずに書きました。
          </p>
          {show('SPAに集合場所を表示する', () => setStyle({ wish: 'place', style: 'spa' }))}
          <p>
            RailsのJSONに項目を追加し、それを表示する行をJavaScriptにも追加しました。画面に出す項目が増えるたびに、両方を変更します。「HTMLだけ」に切り替えると、変更はビューの1行だけです。
          </p>
          <p>次は、満席になったときに、開いたままの画面でもフォームを閉じる変更です。</p>
          {show('満席になったらフォームを閉じる', () => setStyle({ wish: 'full', style: 'html' }))}
          <p>
            「HTMLだけ」では、開いたままの画面にフォームが残りました。送信すると「満席です」と表示されるので、定員は超えませんが、入力した手間が無駄になります。残りの2つでは、次に残席数を取得したときにフォームが閉じました。画面の状態が変わり続ける処理では、JavaScriptが必要になります。
          </p>
          <h3>JavaScriptが動かないときの表示</h3>
          <p>
            3つの作り方で、自分たちで書いたJavaScriptの行数と、JavaScriptを無効にしたときの画面も調べました。
          </p>
          <Rows
            label="3つの作り方の違い"
            columns={['作り方', 'JavaScriptの行数', '見出しを表示するまでに受け取るもの', 'JavaScriptを無効にしたとき']}
            rows={styleRows}
          />
          <p>
            JavaScriptの4つのファイルのうち1つだけを取得できないようにしても、SPAの画面は空白になりました。ほかにも、ブラウザとRailsに任せていたことを自分たちで用意します。
          </p>
          <ul>
            <li>リンクを押したときにURLを変え、戻る操作や再読み込みでも同じ画面を表示する</li>
            <li>データを読み込んでいる間と、取得に失敗したときの表示を作る</li>
            <li>デプロイした後も、開いたままの画面では古いJavaScriptが動くので、JSONの後方互換性を保つ</li>
          </ul>
          <p>
            Reactや周辺のライブラリを使うと書く量は減りますが、それぞれの動作を決めてテストする仕事は残ります。
          </p>
          <h3>画面ごとに作り方を選ぶ</h3>
          <p>
            SPAが向いているのは、1つの画面で多くの状態を扱い、操作のたびにサーバーのHTMLを待つと使いにくい画面です。たとえば、座席表の上で参加者を動かして席を決める画面です。JavaScriptのテストを書き、ライブラリの更新を続けられる人がチームにいることも、選ぶ条件に含めます。
          </p>
          <p>
            募集ページで変わるのは、残席数と申し込みの結果だけです。HTMLはRailsで作り、必要な部分にだけJavaScriptを追加します。後輩には、仕様変更で直したファイルと、JavaScriptが動かないときの画面を見せて理由を説明します。座席表を作ることになったら、その画面だけをReactで作れます。全画面をそろえる必要はありません。
          </p>
          <Decision
            label="ホテルの2つの画面"
            hint="ホテルの予約サイトに、客室を紹介するページと、担当者が100室の予約を並べ替える部屋割りの画面があります。どの画面をSPAにしますか。"
            options={[
              [
                '作り方をそろえるため、両方をSPAにする',
                '客室の説明を1項目増やすだけでも、JSONとJavaScriptの両方を変更します。JavaScriptを取得できなかった人には、客室の写真も料金も表示されません。',
                false,
              ],
              [
                '部屋割りの画面だけをSPAにする',
                '並べ替えの途中の状態を画面の中で扱えます。客室を紹介するページは表示が中心なので、HTMLのままなら、文や写真を変えるときに直す場所も増えません。',
                true,
              ],
            ]}
          />
          <p>
            申し込みの経路は、本人の画面、主催者の代理入力、CSVのインポート、APIの4つになりました。受け付けた後に通知する相手と文面は、経路ごとに違います。次の章では、インポートの進行状況の保存方法を決めた後、通知の処理を3通りの設計で書き、機能を追加したときに修正する場所を比べます。
          </p>
        </>
      </Reading>
    </>
  )
}
