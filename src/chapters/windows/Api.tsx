import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { apiData, type Limit, type Scene } from '../../labs/windows/api'
import { AccessLab, AnswerLab, ChangeLab, LimitLab, type AccessView, type ChangeView } from './ApiLab'
import controller from '../../../examples/public_api/api_reservations_controller.rb?raw'
import base from '../../../examples/public_api/base_controller.rb?raw'
import client from '../../../examples/public_api/api_client.rb?raw'
import limited from '../../../examples/public_api/limited_controller.rb?raw'
import site from '../../../examples/public_api/guide_site.rb?raw'
import record from '../../../examples/public_api/record.rb?raw'

export function Api({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [scene, setScene] = useState<Scene>('open')
  const [access, setAccess] = useState<AccessView>({ token: 'fresh', event: '7' })
  const [by, setBy] = useState<Limit>('address')
  const [change, setChange] = useState<ChangeView>({ change: 'none', reader: 'by_code' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <AnswerLab scene={scene} select={setScene} />
        ) : tab === 1 ? (
          <AccessLab view={access} select={setAccess} />
        ) : tab === 2 ? (
          <LimitLab by={by} select={setBy} />
        ) : (
          <ChangeLab view={change} select={setChange} />
        )}
      </div>
      <Reading id="39" tab={tab}>
        <>
          <h2>案内サイトから天体観測会に申し込みたい</h2>
          <p>
            市民講座の案内サイトから、天体観測会の申し込みを自分たちの画面で受け付けたいと相談が来ました。参加者は案内サイトの画面に名前とメールアドレスを入力します。その内容を予約アプリに送信するのは、案内サイトのプログラムです。
          </p>
          <p>
            プログラムから呼び出すために決めた、リクエストとレスポンスの仕様をAPIと呼びます。レスポンスを受け取るのはプログラムなので、画面のHTMLを返しても、次に何をすればよいか判断できません。そこで、第13章の名簿と同じようにJSONで返します。JSONは、項目の名前と値を組にして書くデータ形式です。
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
            予約の登録には第37章の <code>BookingIntake.call</code>{' '}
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
            です。案内サイトは、直前に送ったリクエストが成功していたのか、森さんが前から本人の画面で申し込んでいたのかを区別できません。同じリクエストの再送かどうかを判定し、最初と同じレスポンスを返す方法は第45章で扱います。
          </p>
          <Decision
            label="在庫が足りない注文"
            hint="倉庫のAPIに出荷を依頼すると、商品が足りないことがあります。依頼した通販サイトに、どのようなレスポンスを返しますか。"
            options={[
              [
                '200を返し、本文に「在庫が足りません」と書く',
                '通販サイトがステータスコードだけを見ると、出荷できたものとして購入者に通知します。エラーだと判定するには、日本語の文を調べることになります。',
              ],
              [
                '409と、エラーコードの out_of_stock を返す',
                'ステータスコードを見るだけで、出荷していないと分かります。通販サイトはエラーコードで理由を判定し、入荷の予定を表示する処理に進めます。',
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
            パスワードには第12章の <code>has_secure_password</code>{' '}
            を使いました。人が決めたパスワードは短くて推測されやすいので、計算に時間がかかる方法でハッシュ化します。このトークンは乱数で生成した十分に長い値なので、SHA-256で十分です。同じ値からは必ず同じハッシュ値ができるので、テーブルの検索にも使えます。
          </Hint>
          <h3>リクエストのトークンを確認する</h3>
          <p>APIのコントローラーでは、リクエストを処理する前にトークンを確認します。</p>
          <CodeBlock title="app/controllers/api/v1/base_controller.rb" lang="rb" code={extractRegion(base, 'authenticate')} />
          <p>
            案内サイトは <code>Authorization: Bearer （トークン）</code> というヘッダーを付けます。
            <code>authenticate_with_http_token</code>{' '}
            はこのヘッダーからトークンを取り出してブロックに渡し、ブロックの戻り値を返すRailsのメソッドです。ブロックの中では届いたトークンのハッシュ値を計算し、同じハッシュ値を持つ案内サイトを{' '}
            <code>api_clients</code> テーブルから検索します。
          </p>
          <p>
            このコントローラーは、APIに必要な機能だけを読み込む <code>ActionController::API</code>{' '}
            を継承しています。<code>authenticate_with_http_token</code> は含まれていないので、
            <code>ActionController::HttpAuthentication::Token::ControllerMethods</code> を <code>include</code>{' '}
            して使えるようにしました。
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
            写真教室は実在しますが、ステータスコードは404です。第13章の名簿と同じように、担当していないイベントがあることも伝えません。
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
            トークンをURLのクエリパラメータで受け取る仕様にすることもできます。2通りの方法でトークンを送り、Nginxのアクセスログを比べました。
            <code>SAMPLE-TOKEN</code> はダミーの文字列です。
          </p>
          <CodeBlock title="Nginxのアクセスログ（時刻を除く）" lang="txt" code={apiData.log.join('\n')} />
          <p>
            どちらの行にも、送信元のIPアドレス、時刻、リクエスト、ステータスコードなどが並んでいます。1行目はヘッダー、2行目はURLでトークンを送った記録です。NginxはリクエストのURLをログに出力するので、2行目ではトークンも読めます。ログを見る人や、ログを保存する別のサービスにもトークンが渡ることになります。そこで、トークンはヘッダーで送る仕様にし、Railsのログにも値を出力しません。
          </p>
          <Hint>
            CSRF対策は、ブラウザがCookieを自動で送信することを悪用した操作を防ぐものです。このAPIではCookieを使わず、案内サイトのプログラムが自分でヘッダーを付けます。別のサイトのページを開いただけでトークンが送信されることはないので、CSRFトークンは求めません。
          </Hint>
          <Decision
            label="病院の予約を受け付けるサイト"
            hint="地域の案内サイトが、3つの病院の予約をまとめて受け付けます。各病院の受付システムは、案内サイトのAPIから予約の一覧を取得します。案内サイトが病院に渡すトークンを、どのように用意しますか。"
            options={[
              [
                '3つの病院で同じトークンを使う',
                '管理するトークンは1つで済みます。どこか1か所から漏れると、3つの病院すべてで新しいトークンに変更することになります。',
              ],
              [
                '病院ごとに別のトークンを発行する',
                '漏れた病院の分だけを再発行できます。ログを見れば、どの病院のシステムから届いたリクエストかも分かります。',
              ],
            ]}
          />
        </>
        <>
          <h2>1つのサイトのリクエストが、ほかの人を待たせる</h2>
          <p>
            案内サイトの不具合で、同じ申し込みが何度も繰り返し送られてきました。予約は増えませんが、予約アプリはリクエストのたびにイベントの行をロックします。第16章で確認画面に設定したレート制限を、APIにも設定します。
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
            第16章では、会員IDを返すラムダを <code>by:</code>{' '}
            に渡しました。省略すると、送信元のIPアドレスごとに数えます。<code>STORE</code> は回数の保存先で、第16章と同じ{' '}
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
            <code>rate_limit</code> を2つ書くときは、<code>name:</code> でそれぞれに名前を付けます。
          </p>
          <Decision
            label="在庫を調べるAPI"
            hint="通販の倉庫で、10の店舗が在庫を調べるAPIを使っています。そのうち1店舗は、1秒ごとに全商品の在庫を調べていました。どのように制限しますか。"
            options={[
              [
                '全店舗の合計で上限を決める',
                '1店舗が上限まで使うと、ほかの9店舗も在庫を調べられなくなります。',
              ],
              [
                '店舗ごとに上限を決め、必要な頻度を聞く',
                'ほかの店舗は使い続けられます。数分前の在庫で足りると分かれば、まとめて調べるAPIを用意する相談もできます。',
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
            で受け取ります。2つ目のコードは、<code>deep_symbolize_keys</code> でハッシュのキーをシンボルに変換してから、<code>in</code>{' '}
            に書いた形と比べます。<code>case</code> と <code>in</code>{' '}
            を使うこのRubyの書き方を、パターンマッチと呼びます。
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
            のまま追加できます。第37章で追加した受付の停止は、<code>paused</code>{' '}
            という新しいエラーコードで返します。
          </p>
          {show('エラーコードを増やす', () => setChange({ change: 'newcode', reader: 'by_code' }))}
          <p>
            <code>paused</code> は案内サイトが知らないエラーコードでした。それでも <code>else</code>{' '}
            に書いた「申し込めませんでした」を表示できています。
          </p>
          <h3>公開する前に合意すること</h3>
          <p>
            成功と失敗のレスポンスの例、<code>code</code>{' '}
            の一覧、レート制限の値、項目が増える場合の読み方、変更を通知する時期を仕様書にまとめ、案内サイトの担当者に確認してもらいます。会員のいないメールアドレスには{' '}
            <code>no_account</code>{' '}
            を返すので、案内サイトは「そのメールアドレスの会員がいるか」を知ることになります。この情報を渡してよいかも、公開する前に主催者と相談してください。
          </p>
          <Decision
            label="図書館の貸し出し状況"
            hint="図書館のAPIで、本を借りられるかどうかを true と false で返しています。「予約中」も伝えるために、文字列に変えたいと考えています。3つの学校がこのAPIを使っています。どのように変更しますか。"
            options={[
              [
                '今の項目の値を文字列に変える',
                '学校のプログラムは "available" も "on_loan" も、true と同じように扱うことがあります。例外は発生せず、借りられない本まで借りられると表示されます。',
              ],
              [
                '状態を表す項目を新しく追加し、今の項目も残す',
                '3つの学校は今の画面のまま使えます。新しい項目に移行した学校を記録し、全校が移行した後に古い項目を削除できます。',
              ],
            ]}
          />
          <p>
            本人の画面、主催者の代理入力、CSVのインポート、APIの4つの経路から申し込めるようになりました。受け付けた後に通知する相手と文面は、経路ごとに違います。次の章では通知の処理を3通りの設計で書き、機能を追加したときに修正する場所を比べます。
          </p>
        </>
      </Reading>
    </>
  )
}
