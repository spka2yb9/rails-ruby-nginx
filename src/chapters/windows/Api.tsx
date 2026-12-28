import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { apiData, type Limit, type Scene } from '../../labs/windows/api'
import { graphData, pickQuery, type FetchWay } from '../../labs/windows/apiSpecs'
import { AccessLab, AnswerLab, ChangeLab, FetchLab, LimitLab, SpecLab, type AccessView, type ChangeView, type SpecView } from './ApiLab'
import controller from '../../../examples/public_api/api_reservations_controller.rb?raw'
import base from '../../../examples/public_api/base_controller.rb?raw'
import client from '../../../examples/public_api/api_client.rb?raw'
import limited from '../../../examples/public_api/limited_controller.rb?raw'
import site from '../../../examples/public_api/guide_site.rb?raw'
import record from '../../../examples/public_api/record.rb?raw'
import openapi from '../../../examples/api_schema/openapi.yaml?raw'
import apiSpec from '../../../examples/api_schema/reservations_spec.rb?raw'
import graphTypes from '../../../examples/graph_api/schema.rb?raw'
import batched from '../../../examples/graph_api/batched.rb?raw'
import hostApi from '../../../examples/graph_api/controllers.rb?raw'

const [wrong] = JSON.parse(pickQuery('typo').body).errors
const typo = JSON.stringify({ errors: [{ message: wrong.message, path: wrong.path }] }, null, 2)
const tooDeep: string = JSON.parse(pickQuery('deep').body).errors[0].message

export function Api({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [scene, setScene] = useState<Scene>('open')
  const [access, setAccess] = useState<AccessView>({ token: 'fresh', event: '7' })
  const [by, setBy] = useState<Limit>('address')
  const [change, setChange] = useState<ChangeView>({ change: 'none', reader: 'by_code' })
  const [spec, setSpec] = useState<SpecView>({ change: 'none', check: 'status' })
  const [way, setWay] = useState<FetchWay>('resources')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <AnswerLab scene={scene} select={setScene} />
        ) : tab === 1 ? (
          <AccessLab view={access} select={setAccess} />
        ) : tab === 2 ? (
          <LimitLab by={by} select={setBy} />
        ) : tab === 3 ? (
          <ChangeLab view={change} select={setChange} />
        ) : tab === 4 ? (
          <SpecLab view={spec} select={setSpec} />
        ) : (
          <FetchLab way={way} select={setWay} />
        )}
      </Panel>
      <Reading id="49" tab={tab}>
        <>
          <h2>案内サイトから天体観測会に申し込みたい</h2>
          <p>
            市民講座の案内サイトから、天体観測会の申し込みを自分たちの画面で受け付けたいと相談が来ました。参加者は案内サイトの画面に名前とメールアドレスを入力します。その内容を予約アプリに送信するのは、案内サイトのプログラムです。
          </p>
          <p>
            プログラムから呼び出すために決めた、リクエストとレスポンスの仕様をAPIと呼びます。レスポンスを受け取るのはプログラムなので、画面のHTMLを返しても、次に何をすればよいか判断できません。そこで、第14章の名簿と同じようにJSONで返します。JSONは、項目の名前と値を組にして書くデータ形式です。
          </p>
          {show('空席があるときに申し込む', () => setScene('open'))}
          <p>
            左が本人の画面、右が案内サイトのプログラムの記録です。画面には303を返し、次に開くURLを伝えました。APIには201と、作成した予約の内容を返しています。201は新しいデータを作成したことを表すステータスコードです。案内サイトは{' '}
            <code>id</code> の値を予約番号として保存し、自分の画面に表示します。
          </p>
          <CodeBlock
            title="app/controllers/api/v1/reservations_controller.rb"
            lang="rb"
            code={extractRegion(controller, 'create')}
          />
          <p>
            予約の登録には第47章の <code>BookingIntake.call</code>{' '}
            を使います。このコントローラーは、イベントと会員を検索して受付処理に渡し、登録した予約をJSONに変換します。
            <code>@client</code> はリクエストを送信した案内サイトを表すレコードで、次の節で取得します。
          </p>
          <p>
            <code>refuse</code>{' '}
            はエラーをJSONで返すために、親クラスに定義したメソッドです。満席などで発生した例外も、親クラスの <code>rescue_from</code>{' '}
            で受け取り、<code>refuse</code> でJSONに変換します。
          </p>
          <p>
            <code>as_json</code> はレコードの値をハッシュに変換するメソッドで、レスポンスに含める項目を{' '}
            <code>only:</code> で指定しました。指定しないと、後からテーブルに追加したカラムまで外部に公開されます。
          </p>
          <Hint>
            JSONもビューで作るアプリがあります。<code>show.json.jbuilder</code> のように、名前が <code>.json.jbuilder</code>{' '}
            で終わるファイルです。このファイルに書いた項目だけを、JbuilderというgemがJSONに変換します。<code>--minimal</code>{' '}
            を付けずに作ったRailsアプリには最初から入っています。項目が入れ子になっているときや、条件によって返す項目が変わるときは、コントローラーでハッシュを作るより読みやすく書けます。
          </Hint>
          <h3>エラーの理由をエラーコードで返す</h3>
          <p>満席の場合を比べます。</p>
          {show('満席のときに申し込む', () => setScene('full'))}
          <p>
            ステータスコードはどちらも409です。画面には申し込みフォームをもう一度表示し、人が読むエラーメッセージを付けました。APIには{' '}
            <code>code</code> と <code>message</code> を返します。<code>code</code>{' '}
            はプログラムがエラーの理由を判定するためのエラーコード、<code>message</code> は開発者が読む説明です。
          </p>
          <p>
            「名前が空」も選んでください。ステータスコードが422に変わります。409はイベントや予約の状態と合わないとき、422は送信した内容に誤りがあるときに使いました。案内サイトはステータスコードで大まかに分岐し、
            <code>code</code> で画面に表示する文を決めます。
          </p>
          <p>
            この予約APIが返すステータスコードをまとめると、次のようになります。401、404、429を返す場面は、次の節から順に試します。
          </p>
          <Rows
            label="APIが返すステータスコード"
            columns={['ステータスコード', 'この予約APIでの意味', '案内サイトの対応']}
            rows={[
              ['201', '予約を登録した', '予約番号を表示する'],
              ['401', 'トークンが正しくない', '設定を修正する。参加者には申し込めないと伝える'],
              ['404', '担当のイベントにない', 'イベントIDを確認する'],
              ['409', '満席、締め切り後、予約済み', '参加者に理由を伝える'],
              ['422', '名前やメールアドレスに誤りがある', '入力を修正してもらう'],
              ['429', 'リクエスト数の上限を超えた', '指定された時間だけ待つ'],
            ]}
          />
          <h3>同じ申し込みを2回送ると</h3>
          <p>案内サイトがリクエストを送った後に通信が切れ、レスポンスを受け取れなかった場合を考えます。</p>
          {show('同じ申し込みをもう一度送る', () => setScene('again'))}
          <p>
            予約は1件のままですが、レスポンスは <code>already_booked</code>{' '}
            です。案内サイトは、直前に送ったリクエストが成功していたのか、森さんが前から本人の画面で申し込んでいたのかを区別できません。同じリクエストの再送かどうかを判定し、最初と同じレスポンスを返す方法は第57章で扱います。
          </p>
          <p>
            本人の画面にも409を返しています。第47章で触れた、予約の画面へのリダイレクトをまだ入れていないためです。
          </p>
          <Decision
            label="在庫が足りない注文"
            hint="倉庫のAPIに出荷を依頼すると、商品が足りないことがあります。依頼した通販サイトに、どのようなレスポンスを返しますか。"
            options={[
              [
                '409と、エラーコードの out_of_stock を返す',
                'ステータスコードを見るだけで、出荷していないと分かります。通販サイトはエラーコードで理由を判定し、入荷の予定を表示する処理に進めます。',
                true,
              ],
              [
                '200を返し、本文に「在庫が足りません」と書く',
                '通販サイトがステータスコードだけを見ると、出荷できたものとして購入者に通知します。エラーだと判定するには、日本語の文を調べることになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>案内サイトをトークンで認証する</h2>
          <p>
            本人の画面では、セッションの入ったCookieを送信してログイン中の会員を識別しました。案内サイトのプログラムは参加者のパスワードを知りません。代わりに、予約アプリが発行した長い文字列をリクエストに付けてもらいます。この文字列をAPIのトークンと呼びます。
          </p>
          <CodeBlock title="app/models/api_client.rb" lang="rb" code={extractRegion(client, 'token')} />
          <p>
            <code>issue_token!</code>{' '}
            は推測できない64文字のトークンを生成し、その場で一度だけ返します。テーブルに保存するのは、SHA-256でハッシュ化した値（ハッシュ値）です。ハッシュ値から元の値は計算できないので、テーブルの内容が漏れても、そのままトークンとして使われることはありません。
          </p>
          <p>
            最後の <code>digest</code> のように <code>def</code> の行に <code>=</code>{' '}
            を付けると、式が1つだけのメソッドを1行で書けます。
          </p>
          <Hint>
            パスワードには第13章の <code>has_secure_password</code>{' '}
            を使いました。人が決めたパスワードは短くて推測されやすいので、計算に時間がかかる方法でハッシュ化します。このトークンは乱数で生成した十分に長い値なので、SHA-256で十分です。同じ値からは必ず同じハッシュ値ができるので、テーブルの検索にも使えます。
          </Hint>
          <p>
            モデルに <code>has_secure_token</code>{' '}
            と書くだけでも、推測できない値を作れます。ただし、カラムには元の値がそのまま保存されるので、テーブルの内容が漏れるとトークンも使われてしまいます。引き継いだアプリのAPIで使っていたら、ハッシュ値だけを保存する方法に変えてください。ハッシュ値は今の値から計算できるので、トークンを配り直す必要はありません。
          </p>
          <h3>リクエストのトークンを確認する</h3>
          <p>APIのコントローラーでは、リクエストを処理する前にトークンを確認します。</p>
          <CodeBlock title="app/controllers/api/v1/base_controller.rb" lang="rb" code={extractRegion(base, 'authenticate')} />
          <p>
            案内サイトは <code>Authorization: Bearer （トークン）</code> というヘッダーを付けます。
            <code>authenticate_with_http_token</code>{' '}
            はこのヘッダーからトークンを取り出してブロックに渡し、ブロックの戻り値を返すRailsのメソッドです。ブロックの中では届いたトークンのハッシュ値を計算し、同じハッシュ値を持つ案内サイトを{' '}
            <code>api_clients</code> テーブルから検索します。<code>private def</code> は第12章の <code>private</code>{' '}
            を1つのメソッドだけに付ける書き方です。
          </p>
          <p>
            このコントローラーは、APIに必要な機能だけを読み込む <code>ActionController::API</code>{' '}
            を継承しています。<code>authenticate_with_http_token</code> は含まれていないので、
            <code>ActionController::HttpAuthentication::Token::ControllerMethods</code> を <code>include</code>{' '}
            して使えるようにしました。
          </p>
          <p>
            画面のない、APIだけのアプリを新しく作るなら、<code>rails new</code> に <code>--api</code> を付けます。
            <code>config/application.rb</code> に <code>config.api_only = true</code> が書かれ、Cookieやセッションのようにブラウザの画面で使う機能を除いた構成になります。画面と同じモデルを使う予約サービスでは、1つのアプリの中にAPIのコントローラーを追加しました。
          </p>
          {show('1文字違うトークンを送る', () => setAccess({ token: 'wrong', event: '7' }))}
          <p>
            1文字違うだけでハッシュ値は別の値になり、401を返しました。どこが違うかはレスポンスに書きません。
            <code>WWW-Authenticate</code>{' '}
            は使える認証の方法を伝えるヘッダーで、401のレスポンスには必ず付けることがHTTPの仕様で決められています。
          </p>
          <h3>申し込めるイベントを制限する</h3>
          <p>
            正しいトークンを持っていても、すべてのイベントに申し込めるわけではありません。案内サイトは天体観測会の主催者と契約しています。
            <code>api_clients</code> テーブルに <code>organizer_id</code>{' '}
            カラムを用意し、その主催者が担当するイベントの中から検索します。
          </p>
          {show('写真教室に申し込む', () => setAccess({ token: 'fresh', event: '8' }))}
          <p>
            写真教室は実在しますが、ステータスコードは404です。第14章の名簿と同じように、担当していないイベントがあることも伝えません。
          </p>
          <h3>トークンを再発行する</h3>
          <p>
            案内サイトの担当者がトークンを誤って社内の掲示板に貼りました。<code>issue_token!</code>{' '}
            をもう一度呼び出すと、テーブルのハッシュ値が新しいトークンのものに更新されます。
          </p>
          {show('再発行する前のトークンを送る', () => setAccess({ token: 'old', event: '7' }))}
          <p>
            古いトークンは使えなくなりました。案内サイトが新しいトークンに変更するまでの間は、案内サイトからの申し込みもできません。事前に日時を決めて再発行するときは、新旧両方のトークンを受け付ける期間も必要です。
          </p>
          <h3>トークンをURLに書かない</h3>
          <p>
            トークンをURLのクエリパラメータで受け取る仕様にすることもできます。2通りの方法でトークンを送り、Nginxのアクセスログを比べました。各行から、リクエストとステータスコードの部分を抜き出します。
            <code>SAMPLE-TOKEN</code> はダミーの文字列です。
          </p>
          <CodeBlock title="Nginxのアクセスログ（一部）" lang="txt" code={apiData.log.map((l) => l.match(/"POST.+?" \d+/)![0]).join('\n')} />
          <p>
            1行目はヘッダー、2行目はURLでトークンを送った記録です。NginxはリクエストのURLをログに出力するので、2行目ではトークンも読めます。ログを見る人や、ログを保存する別のサービスにもトークンが渡ることになります。そこで、トークンはヘッダーで送る仕様にし、Railsのログにも値を出力しません。
          </p>
          <Hint>
            CSRF対策は、ブラウザがCookieを自動で送信することを悪用した操作を防ぐものです。このAPIではCookieを使わず、案内サイトのプログラムが自分でヘッダーを付けます。別のサイトのページを開いただけでトークンが送信されることはないので、CSRFトークンは求めません。
          </Hint>
          <h3>会員の予約を外部のアプリに渡す場合</h3>
          <p>
            ここまでのトークンで認証したのは、案内サイトを運営する会社です。予定を管理するスマートフォンのアプリから「会員の予約を読み込みたい」と頼まれた場合は、1つのトークンですべての会員の予約を渡してはいけません。会員が許可したアプリに、その会員の予約だけを渡します。
          </p>
          <p>
            会員の許可を得てトークンを発行する手順は、第93章で扱うOAuth 2.0という仕様で決められています。Railsのアプリがトークンを発行する側になるなら、許可を求める画面やトークンのテーブルを用意するDoorkeeperというgemも使えます。
          </p>
          <Decision
            label="病院の予約を受け付けるサイト"
            hint="地域の案内サイトが、3つの病院の予約をまとめて受け付けます。各病院の受付システムは、案内サイトのAPIから予約の一覧を取得します。案内サイトが病院に渡すトークンを、どのように用意しますか。"
            options={[
              [
                '3つの病院で同じトークンを使う',
                '管理するトークンは1つで済みます。どこか1か所から漏れると、3つの病院すべてで新しいトークンに変更することになります。',
                false,
              ],
              [
                '病院ごとに別のトークンを発行する',
                '漏れた病院の分だけを再発行できます。ログを見れば、どの病院のシステムから届いたリクエストかも分かります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>1つのサイトのリクエストが、ほかの人を待たせる</h2>
          <p>
            案内サイトの不具合で、同じ申し込みが何度も繰り返し送られてきました。予約は増えませんが、予約アプリはリクエストのたびにイベントの行をロックします。第17章で確認画面に設定したレート制限を、APIにも設定します。
          </p>
          <p>
            この実習では、上限を1分間に2回まで下げています。サーバーを共有している2つの案内サイトから、4回のリクエストを送ります。
          </p>
          <CodeBlock
            title="app/controllers/api/v1/base_controller.rb（IPアドレスごとに数える場合）"
            lang="rb"
            code={extractRegion(limited, 'address')}
          />
          <p>
            第17章では、会員IDを返すラムダを <code>by:</code>{' '}
            に渡しました。省略すると、送信元のIPアドレスごとに数えます。<code>STORE</code> は回数の保存先で、第17章と同じ{' '}
            <code>MemoryStore</code> です。
          </p>
          {show('IPアドレスごとに数える', () => setBy('address'))}
          <p>
            学校の案内サイトは最初のリクエストで429になりました。同じサーバーから届いたリクエストを、送信元のサイトを区別せずにまとめて数えたからです。一方、市民講座の案内サイトが別のサーバーから送った4回目のリクエストは受け付けられました。このサイトからは3件目ですが、IPアドレスが違うので別に数えています。
          </p>
          <CodeBlock
            title="app/controllers/api/v1/base_controller.rb（案内サイトごとに数える場合）"
            lang="rb"
            code={extractRegion(limited, 'client')}
          />
          {show('案内サイトごとに数える', () => setBy('client'))}
          <p>
            429になったのは4回目だけです。市民講座の案内サイトからは3件目なので、上限の2回を超えました。<code>by:</code>{' '}
            に渡した処理はトークンから見つけた <code>@client</code> のIDを返します。<code>rate_limit</code> は{' '}
            <code>before_action</code> を登録するメソッドなので、トークンを確認する処理より後に書きます。
          </p>
          <h3>いつ再送できるかを伝える</h3>
          <p>
            上限を超えたリクエストには429と <code>Retry-After</code> ヘッダーを返します。値は待つ秒数です。
          </p>
          <CodeBlock title="app/controllers/api/v1/base_controller.rb" lang="rb" code={extractRegion(limited, 'too_many')} />
          <p>
            待つ時間を伝えないと、エラーになった案内サイトがすぐに再送し、リクエストがさらに増えることがあります。
          </p>
          <p>
            上限の値は実際に使う量から決めます。1分間で最も多い申し込みの数を案内サイトに聞き、余裕を持たせた値をAPIの仕様書に書いてください。Pumaのプロセスが複数ある本番環境では、リクエストの回数の保存先として、全プロセスから読める場所を{' '}
            <code>store:</code> に指定します。
          </p>
          <h3>トークンが正しくないリクエストも数える</h3>
          <p>
            案内サイトごとの上限は、401になるリクエストを数えていません。トークンを次々に変えて試す相手がいるなら、トークンを確認する前にIPアドレスごとの上限も設定します。2つの上限は防ぐ問題が違うので、両方を設定してかまいません。1つのコントローラーに{' '}
            <code>rate_limit</code> を2つ書くときは、<code>name:</code> でそれぞれに名前を付けます。<code>name:</code>{' '}
            はRails 8.0から使えます。
          </p>
          <Decision
            label="在庫を調べるAPI"
            hint="通販の倉庫で、10の店舗が在庫を調べるAPIを使っています。そのうち1店舗は、1秒ごとに全商品の在庫を調べていました。どのように制限しますか。"
            options={[
              [
                '全店舗の合計で上限を決める',
                '1店舗が上限まで使うと、ほかの9店舗も在庫を調べられなくなります。',
                false,
              ],
              [
                '店舗ごとに上限を決め、必要な頻度を聞く',
                'ほかの店舗は使い続けられます。数分前の在庫で足りると分かれば、まとめて調べるAPIを用意する相談もできます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>レスポンスを変更したら、案内サイトの画面が表示できなくなった</h2>
          <p>
            APIを公開すると、レスポンスを読むプログラムは別のチームの環境で動き続けます。予約アプリをデプロイしても、案内サイトは同時に変わりません。仕様を変更しても、それまでの使い方をしているプログラムがそのまま動くことを、後方互換性があるといいます。どの変更なら動き続けるかを、案内サイトの読み方を2通り用意して試しました。
          </p>
          <CodeBlock title="案内サイト　使う項目だけを読む" lang="rb" code={extractRegion(site, 'loose')} />
          <CodeBlock title="案内サイト　全体が同じ形だと決めて読む" lang="rb" code={extractRegion(site, 'strict')} />
          <p>
            どちらのコードも、レスポンスのJSONを変換したハッシュを <code>body</code>{' '}
            で受け取ります。2つ目のコードは、<code>deep_symbolize_keys</code>{' '}
            でハッシュのキーをシンボルに変換してから、第35章のパターンマッチで <code>in</code>{' '}
            に書いた形と比べます。
          </p>
          <p>
            <code>Integer =&gt; id</code> は、値が整数なら <code>id</code> という変数に代入する書き方です。<code>_</code>{' '}
            と書いた項目は、値が何であってもかまいません。<code>**nil</code> は書いた項目のほかに何もないことを表します。
          </p>
          <p>
            画面を表示するのは、項目の組み合わせと説明の文が一致したときだけです。どの形にも合わなければ例外が発生します。どちらのコードも変更前のレスポンスでは動きます。
          </p>
          <h3>項目を追加する変更</h3>
          <p>
            申し込み経路の <code>source</code> も知りたいと言われ、レスポンスに項目を追加しました。
          </p>
          {show('全体が同じ形だと決めた読み方で、項目を追加する', () => setChange({ change: 'add', reader: 'by_text' }))}
          <p>
            予約できたのに、案内サイトでは例外が発生し、画面を表示できませんでした。「使う項目だけを読む」に切り替えると、そのまま動きます。APIの仕様書には、項目が増えることがあるので知らない項目は無視するように書いておきます。
          </p>
          {show('説明の文を変える', () => setChange({ change: 'wording', reader: 'by_text' }))}
          <p>
            「満席です」を「定員に達しました」に変えただけで、エラーの理由を判定できなくなりました。仕様書には、
            <code>message</code> の文は変わることがあり、判定には <code>code</code> を使うように書いておきます。
          </p>
          <h3>使っている項目を変える変更</h3>
          <p>
            次は <code>id</code> の名前を <code>reservation_id</code> に変えます。
          </p>
          {show('項目の名前を変える', () => setChange({ change: 'rename', reader: 'by_code' }))}
          <p>
            使う項目だけを読むコードでも、予約番号が空になりました。例外が発生しないので、案内サイトの担当者は参加者から連絡を受けるまで気づけません。
          </p>
          <p>
            名前や値の型を変えたり項目を削除したりすると、使っている側が動かなくなることがあります。名前を変えたいときは、まず新しい名前の項目を追加し、古い項目も残します。案内サイトが新しい項目を使い始めたことを確認してから、古い項目を削除します。
          </p>
          <p>変更の種類ごとに、案内サイトが動き続けるかと、変更の進め方をまとめると、次のようになります。</p>
          <Rows
            label="レスポンスを変更するときの判断"
            columns={['変更', '仕様書どおりの読み方なら動くか', '進め方']}
            rows={[
              ['項目を追加する', '動く', '仕様書に追記して公開する'],
              ['説明の文を変える', '動く', '判定には code を使うと仕様書に書いておく'],
              ['エラーコードを増やす', '知らない code の扱いによる', '事前に連絡し、知らない code の場合の表示を用意してもらう'],
              ['項目の名前や型を変える', '動かないことがある', '新旧の項目を両方返すか、別のURLを用意する'],
            ]}
          />
          <h3>URLにバージョンを付ける</h3>
          <p>
            古い項目を残したままでは対応できない大きな変更に備え、URLでもバージョンを区別できるようにしておきます。
          </p>
          <CodeBlock title="config/routes.rb（一部）" lang="rb" code={extractRegion(record, 'routes')} />
          <p>
            <code>namespace</code> を重ねたので、URLは <code>/api/v1/events/7/reservations</code>{' '}
            になります。レスポンスの形を大きく変えるときは <code>/api/v2</code> を追加し、2つを並行して動かします。APIを使う側は自分の予定に合わせて移行できます。その間は両方を修正してテストするので、項目を追加するだけで済む変更なら{' '}
            <code>v1</code> のままにします。
          </p>
          <p>
            知らない <code>code</code> の場合の表示を用意してもらえば、エラーコードも <code>v1</code>{' '}
            のまま追加できます。第47章で追加した受付の停止は、<code>paused</code>{' '}
            という新しいエラーコードで返します。
          </p>
          {show('エラーコードを増やす', () => setChange({ change: 'newcode', reader: 'by_code' }))}
          <p>
            <code>paused</code> は案内サイトが知らないエラーコードでした。それでも <code>else</code>{' '}
            に書いた「申し込めませんでした」を表示できています。
          </p>
          <h3>前のバージョンを停止する</h3>
          <p>
            <code>v2</code> を公開しても、<code>v1</code> を使うプログラムが残っている間は <code>v1</code>{' '}
            を停止できません。次の順に進めます。
          </p>
          <ol>
            <li>
              <code>v1</code> へのリクエストを、案内サイトごとに毎日数える。どのサイトから届いたかはトークンで分かる
            </li>
            <li>
              停止する日と移行の手順を、使っているサイトの担当者に連絡する。<code>v1</code> のレスポンスにも{' '}
              <code>Sunset</code> ヘッダーで停止する日時を付ける
            </li>
            <li>
              日時を知らせたうえで、停止する日より前に <code>v1</code>{' '}
              を10分間だけ止める。連絡に気づいていなかった担当者も、エラーを見て準備を始められる
            </li>
            <li>リクエストが届かなくなったことを確認して停止する。その後に届いたリクエストには410と、移行の手順のURLを返す</li>
          </ol>
          <p>
            410はそのURLを今後も使えないことを表すステータスコードです。停止する日が近づいてもリクエストが減らないサイトには、担当者に直接連絡して理由を聞きます。
          </p>
          <h3>公開する前に合意すること</h3>
          <p>
            成功と失敗のレスポンスの例、<code>code</code>{' '}
            の一覧、レート制限の値、項目が増える場合の読み方、変更を通知する時期を仕様書にまとめ、案内サイトの担当者に確認してもらいます。会員のいないメールアドレスには{' '}
            <code>no_account</code>{' '}
            を返すので、案内サイトは「そのメールアドレスの会員がいるか」を知ることになります。この情報を渡してよいかも、公開する前に主催者と相談してください。
          </p>
          <p>
            エラーの形には、RFC 9457で決められたProblem Detailsという標準もあります。<code>Content-Type</code> を{' '}
            <code>application/problem+json</code> にして、<code>type</code>、<code>title</code>、<code>status</code>、
            <code>detail</code> という名前の項目で理由を伝えます。<code>code</code>{' '}
            のような独自の項目も追加できます。使う相手を限定せずに公開するAPIなら、独自の形を決める前にこの標準を検討します。
          </p>
          <Decision
            label="図書館の貸し出し状況"
            hint="図書館のAPIで、本を借りられるかどうかを true と false で返しています。「予約中」も伝えるために、文字列に変えたいと考えています。3つの学校がこのAPIを使っています。どのように変更しますか。"
            options={[
              [
                '今の項目の値を文字列に変える',
                '学校のプログラムは "available" も "on_loan" も、true と同じように扱うことがあります。例外は発生せず、借りられない本まで借りられると表示されます。',
                false,
              ],
              [
                '状態を表す項目を新しく追加し、今の項目も残す',
                '3つの学校は今の画面のまま使えます。新しい項目に移行した学校を記録し、全校が移行した後に古い項目を削除できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>仕様書にないエラーコードが返ってきた</h2>
          <p>
            案内サイトの担当者から「仕様書にない <code>paused</code>{' '}
            というエラーコードが返ってきました」と連絡がありました。受付を停止する機能を追加したときに、仕様書を直し忘れていたためです。案内サイトの画面には「申し込めませんでした」とだけ表示され、後でもう一度申し込めることが参加者に伝わりませんでした。
          </p>
          <p>
            文章で書いた仕様書では、アプリのレスポンスと違っていてもテストで気づけません。そこで、プログラムでも読める形式で仕様書を書き直し、レスポンスが仕様書のとおりかをテストで確認します。
          </p>
          <h3>OpenAPIで仕様書を書く</h3>
          <p>
            OpenAPIはHTTPで呼び出すAPIのリクエストとレスポンスを、YAMLやJSONで書くための形式です。予約アプリのリポジトリに <code>docs/openapi.yaml</code>{' '}
            を追加し、URL、HTTPメソッド、ステータスコードの順に書きました。
          </p>
          <CodeBlock title="docs/openapi.yaml（予約を登録するURL）" lang="yml" code={extractRegion(openapi, 'path')} />
          <p>
            <code>{'{event_id}'}</code> はURLの中で値が変わる部分です。<code>$ref</code>{' '}
            は別の場所に書いた定義を使う指定です。<code>#/components/schemas/Reservation</code>{' '}
            と書くと、同じファイルにある次の定義を読み込みます。
          </p>
          <CodeBlock title="docs/openapi.yaml（返す値の定義）" lang="yml" code={extractRegion(openapi, 'schema')} />
          <p>
            <code>properties</code> には項目ごとの値の型を、<code>required</code> には必ず返す項目を書きます。<code>enum</code>{' '}
            は、値がこの一覧のどれかになることを表します。<code>code</code>{' '}
            の一覧もここにまとめたので、案内サイトの担当者はどの理由で申し込めないことがあるかを、このファイルで確認できます。
          </p>
          <h3>レスポンスを仕様書と照合する</h3>
          <p>
            committee-railsというgemを使うと、リクエストスペックで受け取ったレスポンスを <code>openapi.yaml</code> と照合できます。
          </p>
          <CodeBlock title="spec/requests/reservations_spec.rb" lang="rb" code={extractRegion(apiSpec, 'spec')} />
          <p>
            <code>apply</code> は森さんの申し込みを送るメソッドです。3つのテストでは、空席がある場合、満席の場合、受付を停止している場合のレスポンスを調べています。
            <code>assert_response_schema_confirm(201)</code>{' '}
            は、ステータスコードが201で、レスポンスの本文が仕様書のとおりなら成功します。
          </p>
          <p>
            予約アプリのレスポンスを変えて、このテストを実行しました。まず <code>id</code> の名前を変え、ステータスコードだけを確認します。
          </p>
          {show('idの名前を変え、ステータスコードだけを確認する', () => setSpec({ change: 'rename', check: 'status' }))}
          <p>
            3件とも成功しました。前の節で試したように、案内サイトでは予約番号が空になる変更です。201が返ることしか調べていないので、テストでは気づけません。
          </p>
          {show('idの名前を変え、仕様書と照合する', () => setSpec({ change: 'rename', check: 'schema' }))}
          <p>
            「予約を登録する」が失敗しました。<code>missing required parameters: id</code>{' '}
            は必ず返すと決めた <code>id</code> がなかったという意味です。最後の <code>docs/openapi.yaml:71</code>{' '}
            は、レスポンスと違っていた定義が仕様書の何行目にあるかを表します。
          </p>
          {show('pausedを追加し、仕様書と照合する', () => setSpec({ change: 'newcode', check: 'schema' }))}
          <p>
            仕様書に書き忘れた <code>paused</code> も見つかりました。<code>enum</code> に <code>paused</code>{' '}
            を追加すれば、テストは成功します。仕様書の変更はプルリクエストの差分にも表示されるので、レビュアーは案内サイトの担当者に連絡が必要な変更だと気づけます。
          </p>
          <h3>照合では見つからない違い</h3>
          <p>
            次は申し込み経路の <code>source</code> をレスポンスに追加し、仕様書は変えません。
          </p>
          {show('sourceを追加し、仕様書と照合する', () => setSpec({ change: 'add', check: 'schema' }))}
          <p>
            仕様書にない <code>source</code> を返しても、テストは成功しました。OpenAPIでは、書いていない項目が含まれていてもよい扱いがデフォルトだからです。
            <code>additionalProperties: false</code> を書けば失敗させられます。
          </p>
          <p>
            ただし、仕様書を読む人には「項目は今後も増えない」と伝わります。項目が増えることがあるという前の節の約束と合わないので、予約アプリでは使いません。代わりに、レスポンスを変えるプルリクエストに <code>openapi.yaml</code>{' '}
            の変更も入っているかをレビューで確認します。
          </p>
          <p>
            照合できるのは、テストで受け取ったレスポンスだけです。値の意味までは調べないので、キャンセルした予約に <code>confirmed</code>{' '}
            を返しても成功します。違いの種類ごとに、見つける方法を分けます。
          </p>
          <Rows
            label="仕様書との違いを見つける方法"
            columns={['違い', '見つける方法']}
            rows={[
              ['項目の名前、値の型、エラーコード', '仕様書との照合'],
              ['仕様書にない項目', 'レスポンスを変えるプルリクエストのレビュー'],
              ['テストで返していないステータスコード', '仕様書に書いたステータスコードごとにテストを1件用意する'],
              ['値の意味', '予約のステータスなどの値を確認するテスト'],
            ]}
          />
          <h3>仕様書とコードのどちらを先に書くか</h3>
          <p>
            外部のチームと同時に作り始めるときは、仕様書を先に書いて合意します。OpenAPIのファイルがあれば、Swagger UIやRedocで読みやすいWebページを表示し、Prismで仕様書のとおりのレスポンスを返す仮のサーバーを起動できます。案内サイトの担当者は予約アプリの完成を待たずに画面を作り始められます。
          </p>
          <p>
            すでに動いているAPIに仕様書を付けるときは、今のレスポンスから書き始めます。rspec-openapiというgemは、リクエストスペックで受け取ったレスポンスから仕様書の下書きを生成します。下書きに入るのは、テストで返った値だけです。値がない場合の扱いやエラーコードの一覧は、コードを読んで書き足します。
          </p>
          <Decision
            label="仕様書のないAPIを使う学校が増える"
            hint="図書館のAPIを使う学校が3校から20校に増えます。URLは40個あり、仕様書はありません。レスポンスを確認するテストもありません。何から始めますか。"
            options={[
              [
                '使われているURLから仕様書を書き、1つずつ照合するテストを加える',
                'アクセスログで呼び出しの多いURLを調べ、使っている学校に必要な項目を確認します。書いたURLから順に、意図しない変更を見つけられます。使われていないURLは公開しない判断もできます。',
                true,
              ],
              [
                '40個のURLの仕様書を書き終えてから、20校に公開する',
                '書いている間も図書館のアプリは変更されます。照合するテストがないので、書き終えた仕様書も少しずつ実際のレスポンスと違っていきます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>1つの画面を表示するために、APIを4回呼び出していた</h2>
          <p>
            別のチームが主催者向けのスマートフォンアプリを試作しています。最初の画面には担当するイベントの名前と、予約している人の名前を並べます。試作したチームから「1つの画面のためにAPIを4回呼び出しています。会場の電波が弱いと、表示に時間がかかります」と相談がありました。
          </p>
          <p>
            実習の1回目のリクエストではイベントを3件受け取り、続けてイベントごとに予約を取得しています。レスポンスには締め切りや定員など、この画面で使わない項目も入っています。イベントや予約といったデータごとにURLを決め、
            <code>GET</code> や <code>POST</code> で操作を表す形のAPIを、RESTと呼びます。この章で作った予約APIもRESTです。
          </p>
          <h3>画面専用のURLを用意する</h3>
          <p>1つ目の方法は、画面で使う項目だけを返すURLの追加です。</p>
          {show('画面専用のURLから取得する', () => setWay('screen'))}
          <p>
            リクエストは1回になりました。予約はイベント3件の分をまとめて検索し、SQLも2本で済んでいます。
          </p>
          <CodeBlock title="app/controllers/api/v1/host/events_controller.rb（一部）" lang="rb" code={extractRegion(hostApi, 'screen')} />
          <p>
            検索した予約を <code>group_by</code> でイベントごとに分け、イベントの名前と並べて返します。<code>fetch(event.id, [])</code>{' '}
            は、予約が1件もないイベントでは空の配列を返します。
          </p>
          <p>
            この方法では画面に開始時刻も表示したくなったときに、予約アプリにも項目を追加してデプロイします。試作の間に画面が何度も変わると、そのたびに依頼と待ち時間が発生します。
          </p>
          <h3>GraphQLで必要な項目を指定する</h3>
          <p>
            GraphQLは、データを受け取る側が必要な項目を書いて送る形のAPIです。送る内容をクエリと呼びます。URLは1つで、どのクエリも <code>POST /graphql</code> に送ります。
          </p>
          <CodeBlock title="スマートフォンアプリが送るクエリ" lang="graphql" code={graphData.screen.trimEnd()} />
          {show('GraphQLで取得する', () => setWay('graphql'))}
          <p>
            レスポンスの <code>data</code> の中はクエリと同じ形になりました。開始時刻も表示したくなったら、クエリに <code>startsAt</code>{' '}
            を書き足します。予約アプリの変更は必要ありません。
          </p>
          <p>
            予約アプリでは <code>graphql</code> というgemを使い、返せる項目をクラスごとに書きます。
          </p>
          <CodeBlock title="app/graphql/types/event.rb" lang="rb" code={extractRegion(graphTypes, 'event')} />
          <p>
            <code>field</code> には、項目の名前、値の型、<code>nil</code> を返すことがあるかを書きます。同じ名前のメソッドを定義した項目は、そのメソッドの戻り値になります。<code>object</code>{' '}
            は値を取り出すイベントのレコードです。
          </p>
          <h3>関連するデータをまとめて検索する</h3>
          <p>
            実習のSQLを見ると、イベントを検索した後に、予約を3回検索しています。イベントごとに <code>reservations</code>{' '}
            メソッドを呼び出すので、第37章で見たN+1クエリになりました。どの関連を読むかはクエリによって変わり、コントローラーで決めた関連を先に読み込んでおく方法だけでは足りません。
          </p>
          <CodeBlock title="app/graphql/types/event.rb（変更後）" lang="rb" code={extractRegion(batched, 'batched')} />
          {show('予約をまとめて検索する', () => setWay('batched'))}
          <p>
            <code>dataload_association</code> は同じ関連を読む処理を集めてから、1本のSQLで検索します。SQLは4本から2本に減りました。
          </p>
          <h3>エラーの数え方と、受け付けるクエリの上限を決める</h3>
          <p>
            <code>name</code> を <code>nickname</code> と間違えたクエリを送ると、次のレスポンスが返りました。ステータスコードは200です。
          </p>
          <CodeBlock title="項目の名前を間違えたときのレスポンス（一部）" lang="json" code={typo} />
          <p>
            200になったのは、結果にかかわらずコントローラーで <code>render json: result</code>{' '}
            を実行しているためです。GraphQLをHTTPで送受信するときの仕様の草案では、データを返せない場合に4xxか5xxを返すことになっています。
            <code>data</code> がないときのステータスコードをコントローラーで決めておけば、ステータスコードを数える監視でも気づけます。
          </p>
          <p>
            一部の項目だけが失敗したときは、<code>data</code> と <code>errors</code>{' '}
            の両方が返ります。アクセスログに残るURLはどのクエリでも <code>/graphql</code> なので、クエリの名前と <code>errors</code>{' '}
            の内容をアプリのログに書いておきます。
          </p>
          <p>
            1回のリクエストで返すデータの量も、クエリによって変わります。予約の中にイベントを、その中にまた予約を指定すると、入れ子にした分だけレスポンスが大きくなります。
          </p>
          <Rows
            label="予約とイベントを入れ子にした回数と、レスポンスの大きさ"
            columns={['入れ子にした回数', 'レスポンスの大きさ']}
            rows={graphData.nested.map((n) => [`${n.level}回`, `${n.bytes.toLocaleString('ja-JP')}バイト`])}
          />
          <p>
            予約が6件しかないデータでも、1回増やすたびに3倍近くになります。リクエストの回数を数えるレート制限だけでは防げないので、クエリそのものに上限を付けます。
          </p>
          <CodeBlock title="app/graphql/host_schema.rb" lang="rb" code={extractRegion(graphTypes, 'schema')} />
          <p>
            <code>max_depth</code> はクエリの深さ、<code>max_complexity</code> は1回のクエリに書いた項目の数などから計算する複雑さの上限です。<code>query</code>{' '}
            にはクエリの一番外側に書ける <code>events</code> を定義したクラスを指定し、<code>use GraphQL::Dataloader</code> で{' '}
            <code>dataload_association</code> を使えるようにしています。
          </p>
          <p>
            深さが6のクエリを送ると、<code>{tooDeep}</code> というエラーが返り、SQLは1本も発行されませんでした。
          </p>
          <p>
            権限も項目ごとに確認します。予約の型に連絡先の項目を追加すると、予約を読める人は全員、連絡先も取得できるようになるからです。
          </p>
          <h3>3つの方法を比べて選ぶ</h3>
          <Rows
            label="APIの形の選び方"
            columns={['方法', '向いている場面', '引き受ける作業']}
            rows={[
              ['データごとのURL（REST）', '外部のチームが、決まった用途で使う', '画面が増えたときに、呼び出しの回数を調べて減らす'],
              ['画面専用のURL', '画面が少なく、両方のコードを同じチームが直せる', '画面を変えるたびに予約アプリも変更する'],
              ['GraphQL', '複数のチームが、違う画面を頻繁に変える', '上限、権限、ログ、まとめて検索する処理を項目ごとに用意する'],
            ]}
          />
          <p>
            主催者向けのアプリは、当面の画面が3つと分かりました。予約アプリでは画面専用のURLを3つ追加し、GraphQLは見送ります。使うチームが増え、項目を追加する依頼を待たせるようになったら、もう一度検討します。
          </p>
          <Decision
            label="会議室の予約アプリの作り方"
            hint="会議室の予約システムに、iPhoneとAndroidのアプリを追加します。開発するのはRailsのアプリと同じ4人のチームで、画面は5つです。GraphQLを導入しますか。"
            options={[
              [
                '導入せず、画面専用のURLから始める',
                '同じチームが両方を直すので、項目を追加するときに待つ人がいません。別のチームが画面を作り始めたら、依頼の数と待ち時間を調べて、もう一度考えます。',
                true,
              ],
              [
                '導入する。iPhoneとAndroidで必要な項目が違うかもしれないから',
                '違いがあっても、画面専用のURLに項目を足せば対応できます。4人で上限、権限、ログの仕組みまで用意して運用する負担のほうが大きくなります。',
                false,
              ],
            ]}
          />
          <p>
            案内サイトや主催者向けのアプリでは、予約アプリの外で動くプログラムがAPIを呼び出しました。次の章で呼び出すのは、参加者のブラウザで動くJavaScriptです。募集ページを開いたままの人に、最新の残席数を見せる方法から始めます。
          </p>
        </>
      </Reading>
    </>
  )
}
