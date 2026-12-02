import { ChapterLink } from '../components/content'
import { guide, primarySource, type Explanations } from './shared'

const puma = primarySource('Puma README', 'Puma', 'https://puma.io/puma/file.README.html', 'Puma 8.0.2')

export const explanation23: Explanations = {
  sources: [puma, guide('tuning_performance_for_deployment', 'Tuning Performance for Deployment')],
  sections: {
    cluster: cite => <>
      <p>
        クラスタモードは、Puma が複数のプロセスで要求を処理する動かし方です。ワーカーを管理するプロセスを1つと、要求を処理するワーカーを設定数だけ起動し、管理するプロセスをマスターと呼びます。
        マスターは fork でワーカーを作り、OS からのシグナルでワーカーを止めたり作り直したりします。
        シグナルは、OS を通じてプロセスに送る短い通知です。種類ごとに名前があり、端末で Ctrl-C を押すと SIGINT が送られます。受け取ったプロセスは、種類に応じて終了や再起動などをします（<ChapterLink n={103} section="signal" />）。{cite}
      </p>
    </>,
    gvl: cite => <>
      <p>
        前の節で、計算だけの処理を3本のスレッドで実行しても速くならなかった原因が GVL です。
        GVL は、Ruby のコードの実行にかかるロックの一種です。ロックは、ある資源（データやファイルなど）を同時に1つの処理だけが使えるようにする仕組みで、使っている処理が手放すまでほかは待ちます。GVL を持つスレッドだけが Ruby のコードを実行でき、CRuby は内部データを複数のスレッドが同時に書き換えないようにこれを使っています。
      </p>
      <p>
        I/O は DB、ネットワーク、ファイルとの入出力です。スレッドは I/O の応答を待つ間 Ruby のコードを実行しないので GVL を手放し、その間に別のスレッドが GVL を取ってコードを進めます。
        この待つ時間を I/O 待ちと呼びます。処理時間に占める I/O 待ちの割合が大きいほど、スレッドを増やす効果があります。{cite}
      </p>
    </>,
    sizing: cite => <>
      <p>
        Rails が MySQL に SQL を送るには先に接続を作ります。接続は1本ごとに MySQL 側でもメモリーを使うため、MySQL は同時接続数に上限（max_connections）を設けています。
        接続作りに時間がかかるので、ActiveRecord（Rails で DB を読み書きする部分）は接続をプールにため、要求を処理するスレッドに1本ずつ貸して使い回します（<ChapterLink n={15} section="pool" />）。
        1本の接続を同時に使えるのは1つのスレッドだけなので、スレッドを増やすと必要な接続も増えます。
      </p>
      <p>
        接続プールはプロセスごとにあります。各ワーカーのプールが3接続でワーカーが2つなら、Puma だけで最大6接続です。
        Sidekiq（ジョブを Puma とは別のプロセスで実行するライブラリ）のように別プロセスで動くものの接続は、さらに別に数えます。{cite}
      </p>
    </>,
    preload: cite => <>
      <p>
        「プロセスとメモリー」の節で見たとおり、fork で作った子プロセスは親のメモリーを受け継ぎます。
        Linux はすぐには複製せず、ページ（OS のメモリー管理単位）ごとに親子で同じものを使わせ、どちらかがページを書き換えたときに初めてそのページだけを複製します。この方式をコピーオンライトと呼びます。
      </p>
      <p>
        アプリケーションを読み込んでから fork すれば、書き換えないクラスやデータのメモリーを複数のワーカーで共有できます。
        共有は OS がメモリー使用量を減らすためで、一方のプロセスで変数を書き換えても、もう一方の変数は変わりません。
      </p>
      <p>
        Linux でプロセスのメモリー量を見る値は次のとおりです。Rss はプロセスが使うメモリーの合計で、ほかのプロセスと共有するページも含みます。
        Shared はそのうち共有している量、Private はそのプロセスだけが使う量です。{cite}
      </p>
    </>,
    'restart-timeout': () => <>
      <p>
        タイムアウトは待ち時間の上限です。過ぎると待っていた側は待つのをやめ、エラーにしたり接続を切ったりします。
        Puma は、ワーカーからの状態の知らせ、クライアントからの要求データ、同じ接続の次の要求などを待ち、それぞれに別のタイムアウトがあります。
      </p>
    </>,
    'thread-safety': cite => <>
      <p>
        同じプロセスのスレッドはメモリーを共有します。
        メソッド内のローカル変数は実行のたびに別々に作られますが、クラスの属性（クラスそのものに持たせた値）やグローバル変数は、全スレッドが同じものを読み書きします。
        ある利用者の名前をクラスの属性に保存し、応答を返すまで使うと、その間に別の要求のスレッドが同じ属性を書き換える可能性があります。
        複数のスレッドから同時に使っても値が混ざらないことをスレッド安全と呼びます。スレッド安全にするには、まずその値を複数の要求が共有するかを確かめます。
      </p>
      <p>
        GVL があっても、1件の要求が切り替わらずに最後まで進むわけではありません。DB の応答待ちなどで GVL を手放すと、その間にほかのスレッドが動くため、待つ前に保存した値が戻っても同じとは限りません。
        Rails は、要求ごとの値を入れる CurrentAttributes と、処理の終わりにその値を消す Executor を用意しています。{cite}
      </p>
    </>,
  },
}

export const explanation24: Explanations = {
  sources: [
    primarySource('Development guide — Event loop', 'Nginx', 'https://nginx.org/en/docs/dev/development_guide.html#event_loop'),
    primarySource('RFC 9111: HTTP Caching', 'IETF', 'https://www.rfc-editor.org/rfc/rfc9111.html', 'RFC 9111'),
    primarySource('RFC 6455: The WebSocket Protocol', 'IETF', 'https://www.rfc-editor.org/rfc/rfc6455.html', 'RFC 6455'),
  ],
  sections: {
    'process-config': cite => <>
      <p>
        Puma のクラスタモードでは、ワーカー内のスレッドが1件の要求を応答し終えるまで受け持ちます（<ChapterLink n={23} section="cluster" />）。
        スレッドが3本なら、1つのワーカーが同時に処理できる要求は3件です。
        回線の遅いブラウザーへ応答中は、そのスレッドはほかの要求を処理できません。
      </p>
      <p>
        Nginx も要求を処理するプロセスをワーカーと呼びますが、要求ごとにスレッドを用意しません。
        1つのワーカーが多数の接続を受け持ち、OS から「データが届いた」「続きを送れるようになった」と知らされた接続だけを進め、未着の接続は後回しにします。
        たとえば、遅い回線のブラウザーへ応答を送っている間も、同じワーカーがほかの接続の要求を読み、Puma からの応答を受け取れます（次の図）。
        このように、起きた出来事（イベント）に応じて処理を進める方式をイベント駆動と呼びます。{cite}
      </p>
    </>,
    location: () => <>
      <p>
        同じサイトでも、CSS は Nginx が返し、記事のページは Puma に転送したいことがあります。振り分けは要求のパスで決めます。
        http://127.0.0.1:8080/assets/application-8b441ae0.css の /assets/application-8b441ae0.css の部分がパスです（Nginx の説明書では URI）。
        location はパスに応じて使う設定を分けるブロックで、<code>location /assets/</code> と書くと、パスが /assets/ で始まる要求にその中の設定が使われます。
        この先頭一致で選ぶ指定を接頭辞の指定と呼びます。
      </p>
      <p>
        <code>location = /up</code> のように = を付けると /up と完全一致したときだけ、<code>location ~ \.css$</code> のように ~ を付けると正規表現（文字の並びのパターン。<code>\.css$</code> は「.css で終わる」）で指定できます。
        <code>location ^~ /assets/</code> のように ^~ を付けた接頭辞もあり、最長一致なら正規表現の location より優先されます。
        1つの要求に使われる location は1つだけです。/assets/application-8b441ae0.css は location / と location /assets/ の両方に当てはまるため、どちらを使うかを次の規則で決めます。
      </p>
    </>,
    upstream: () => <>
      <p>
        <code>proxy_pass http://puma:3000;</code> は、転送先をホスト名（puma）とポート番号（3000）で指定しました。
        Nginx は TCP で Puma に接続します。TCP はネットワークの先の相手にデータを順番どおりに届け、HTTP の要求と応答はこの接続で送られます（<ChapterLink n={104} section="layers" />）。
        同じサーバーで動かすなら Unix ソケットも使えます（<ChapterLink n={104} section="unix-socket" />）。Unix ソケットは同じコンピューターのプログラムどうしが、ファイルのパス（例：/app/tmp/sockets/puma.sock）を接続先にして通信する仕組みです。
      </p>
      <p>
        TCP の接続を作るたびに3ウェイハンドシェイク（接続を始めるためのやり取り）の時間がかかります。
        1本の接続を閉じずに次の要求も同じ接続で送る方式を keep-alive と呼びます（<ChapterLink n={104} section="keepalive" />）。
      </p>
    </>,
    headers: () => <>
      <p>
        Nginx は Puma へ新しい接続で要求を送り直します。
        ブラウザーのヘッダーはおおむねそのまま写しますが、Host などの一部は自分で決めた値に置き換えます。
        どのヘッダーにどんな値を入れるかを指定するのが proxy_set_header です。
      </p>
      <p>
        Puma から見た要求の相手は Nginx なので、ブラウザーの IP アドレスや http・https の別は Rails に分かりません。
        そこで Nginx がこれらの値をヘッダーに入れて Puma に送ります。
      </p>
      <ul>
        <li>Host：ブラウザーが接続先として URL に書いたホスト名とポート番号（例：Host: 127.0.0.1:8080）</li>
        <li>X-Forwarded-For：プロキシを通るたびに、接続してきた相手の IP アドレスが書き足されるヘッダー。Rails はここから元のブラウザーの IP アドレスを求める</li>
        <li>X-Forwarded-Proto：ブラウザーが http と https のどちらで接続したかを伝えるヘッダー</li>
      </ul>
      <p>
        設定中の $host や $scheme のように $ で始まる語は、Nginx が要求ごとに値を入れる変数です。$scheme には、受けた接続が http か https かが入ります。
      </p>
    </>,
    static: cite => <>
      <p>
        本番環境では、デプロイ時に <code>bin/rails assets:precompile</code> を実行し、CSS や JavaScript、画像などのファイル（アセット）を public/assets に書き出します（<ChapterLink n={16} section="assets" />）。
        ファイル名には内容から計算した文字列（ダイジェスト）が付きます。
        application-8b441ae0.css の 8b441ae0 がそれで、内容が変わると別の文字列になり、URL も変わります。
      </p>
      <p>
        ブラウザーは受け取ったファイルを手元に保存し（キャッシュ）、次に同じ URL が必要なときにサーバーへ要求せず使うことがあります。
        保存期間は応答の Cache-Control ヘッダーで指示し、max-age=31536000 は 31536000 秒（365日）保存してよいという意味です。{cite}
      </p>
      <p>
        gzip は本文を小さくする圧縮形式で、圧縮するとブラウザーまで運ぶバイト数が減ります。
        ブラウザーは要求の Accept-Encoding: gzip で、圧縮した本文を受け取れると伝えます。後の実測では、圧縮した本文を返す応答には Content-Encoding: gzip が付きます。
      </p>
    </>,
    buffering: () => <>
      <p>
        Rails が応答の本文を作り終えても、ブラウザーが受け取り終えるまでは回線の速さに応じた時間がかかります。
        64MB の本文を毎秒 200KB で受け取るブラウザーは、5分以上かかります。
        Puma では応答を書き込むのも Rails を実行したスレッドなので、その間ほかの要求を処理できません。
      </p>
      <p>
        バッファーは、受け取ったデータを送り先に渡すまで一時的に置くメモリーやファイルです。
        Nginx が Puma からの応答をバッファーにすばやく受け取れば、Puma のスレッドはすぐ空き、ブラウザーへの送信は Nginx が続けます。
        Nginx のワーカーは送信を待つ間もほかの接続を処理できます。
      </p>
    </>,
    'body-size': () => <>
      <p>
        要求の本文はヘッダー後の空行に続くデータです（「Web サーバーと HTTP の要求・応答」の節）。
        フォームの入力値やアップロード画像は POST の本文として送られます。
        client_max_body_size は Nginx が受け付ける本文の上限で、1m は 1MB です。
        超えると Nginx は本文が大きすぎることを表す 413 を返し、Puma には転送しません。
      </p>
    </>,
    websocket: cite => <>
      <p>
        HTTP ではブラウザーが要求を送ったときにだけサーバーが応答します。新しいコメントが付いたことをサーバーからすぐ知らせるには、接続を開いたままサーバー側からもメッセージを送れる WebSocket を使います。
        ActionCable は WebSocket を使う Rails の機能で、購読しているブラウザーに通知を届けます。この章のアプリケーションは /cable で ActionCable の接続を受け付けます。
      </p>
      <p>
        WebSocket の接続は HTTP の要求から始まります。ブラウザーは GET /cable に Upgrade: websocket と Connection: Upgrade を付けて、接続を WebSocket に切り替えたいと伝えます。
        サーバーが 101（Switching Protocols）を返すと、以降は同じ接続で WebSocket のメッセージを双方向に送ります。
        Origin は要求元ページのスキーム・ホスト名・ポート番号（例：http://localhost:8080）を表すヘッダーで、サーバーはこれを見てほかのサイトのページからの接続を断れます。{cite}
      </p>
    </>,
  },
}

export const explanation25: Explanations = {
  sources: [guide('configuring', 'Configuring Rails Applications（force_ssl・assume_ssl）')],
  sections: {
    composition: () => <>
      <p>
        AWS の ALB では、受け付けるポートと方式（たとえば HTTPS の 443）をリスナーに、振り分け先のサーバーをターゲットグループのターゲットに設定します。
        EC2 は AWS で借りられる仮想サーバーで、この章では EC2 上で Nginx と Puma を動かし、そのサーバーを ALB のターゲットにします。
      </p>
      <p>
        デモでは ALB の代わりの Nginx に自己署名の証明書（「HTTPS と TLS」の節）を設定して HTTPS で受けます。
        X-Forwarded-For と X-Forwarded-Proto は、<ChapterLink n={24} section="headers" /> のとおり、元のクライアントの IP アドレスと http・https の別を後ろに伝えるヘッダーです。
        X-Forwarded-Port は、クライアントが接続したポート番号（ここでは 443）を伝えます。
      </p>
    </>,
    'tls-proto': cite => <>
      <p>
        リダイレクトは 301 や 302 と Location ヘッダーで、ブラウザーに別の URL を開き直させる応答です（「ステータスコードと 502・504」の節）。
        config.force_ssl = true にすると、Rails は http で届いた要求に同じパスの https へのリダイレクトを返し、https で届いた要求はそのまま処理して HSTS のヘッダー（以後 https での接続を指示するヘッダー）を付けます（<ChapterLink n={105} section="hsts" />）。
      </p>
      <p>
        Rails は「https で届いた」かを、Puma が受けた接続の方式と X-Forwarded-Proto などのヘッダーで判断します。
        ロードバランサーが TLS を終端すると Nginx や Puma への接続は http になります。
        そのため、ロードバランサーの X-Forwarded-Proto: https が Rails まで届かないと、Rails はブラウザーが https で開いたページの要求も http と判断します。{cite}
      </p>
    </>,
    'client-ip': () => <>
      <p>
        Puma から見た接続の相手は1つ手前の Nginx です。
        Rails の request.remote_ip は X-Forwarded-For から元のクライアントの IP アドレスを求めます。
        X-Forwarded-For は、プロキシを通るたびにそのプロキシが見た相手の IP アドレスを右端に書き足すヘッダーです。
        ブラウザー（203.0.113.7）→ ALB（10.0.1.25）→ Nginx → Puma なら、Rails には「203.0.113.7, 10.0.1.25」が届きます。
      </p>
      <p>
        ただしヘッダーはクライアントが自由に書けるため、ブラウザーが最初から X-Forwarded-For: 1.2.3.4 を付けることもできます。
        プロキシはその右に書き足すので、左端の値は信頼できません。信頼できるのは自分たちのプロキシが書き足した右側だけです。この節では、Rails がどこまで信頼するかを確かめます。
      </p>
    </>,
    health: () => <>
      <p>
        ヘルスチェックは、ロードバランサーが決まった間隔で各サーバーに送る確認の要求です。
        ALB ではターゲットグループごとに、確認に使うパス（/up など）、間隔、正常とみなすステータスコードを設定します。
        確認も利用者と同じく Nginx・Puma・Rails を通るため、Rails が返すステータスコードがそのまま判定に使われます。
      </p>
      <p>
        ルートは URL のパスとコントローラーのアクションを対応付ける設定です（<ChapterLink n={9} />）。
        config/routes.rb の <code>get "up" =&gt; "rails/health#show", as: :rails_health_check</code> により、/up は Rails::HealthController の show アクションが処理します。
      </p>
    </>,
    timeouts: () => <>
      <p>
        タイムアウトは待つ時間の上限です。過ぎると待っていた側は待つのをやめ、エラーを返したり接続を切ったりします。
        ロードバランサーも Nginx も後ろのサーバーの応答を待ちます。Nginx が Puma の応答を3秒待ってやめ、504 を返しましたが、Rails は5秒かけて処理を最後まで続け、ログには 200 が残りました。
      </p>
      <p>
        keep-alive は1本の接続を閉じずに次の要求にも使う方式です（<ChapterLink n={104} section="keepalive" />）。
        接続を残す時間にも上限があり、過ぎた接続はどちらかの側が閉じます。ロードバランサーと後ろのサーバーの間では、この上限の長短が 502 の原因になることがあります。
      </p>
    </>,
    triage: () => <>
      <p>
        502 と 504 は、要求を転送したサーバーが転送先から応答を受け取れなかったときに自分で作るステータスコードです。
        この章にはロードバランサーと Nginx の2つの転送サーバーがあるので、まずどちらが作ったかを見分けます。
      </p>
      <p>
        手掛かりは各層のログです。アクセスログは要求ごとの1行の記録、エラーログは失敗の理由の記録です（<ChapterLink n={24} section="web-server" />）。
        同じ時刻とパスの記録をロードバランサー、Nginx、Rails の順に探し、後ろの層に無いときは手前の層のエラーログの接続失敗と突き合わせます。
        ただし、ヘルスチェックのようにログを抑えた要求や、処理中で完了の行がまだ出ていない要求もあります。後ろの層に記録が無いだけでは、要求が届かなかったとは言えません。
      </p>
    </>,
    'request-id': () => <>
      <p>
        要求 ID は要求ごとに作る、重ならない文字列です。
        Nginx と Rails の両方のログに同じ ID を書いておけば、同じ時刻にほかの要求が多くても1件の記録だけを選べます。
        <ChapterLink n={24} section="reverse-proxy" /> の Rails のログで各行の先頭にあった [29c5c0d9-…] が、Rails が付けた要求 ID です。
      </p>
    </>,
  },
}

export const explanation26: Explanations = {
  sources: [guide('rails_on_rack', 'Rails on Rack'), guide('action_controller_overview', 'Action Controller Overview'), guide('debugging_rails_applications', 'Debugging Rails Applications')],
  sections: {
    setup: cite => <>
      <p>
        要求が通る部品を次の構成で動かします。
        ログレベルは重要さの段階で、本番環境の既定は info です。info では SQL の行や描画開始の行（Rendering …）は出ないため、最も細かい debug にしています。
      </p>
      <p>
        パーシャルはビューの一部を分けたテンプレートで、記事のページではコメント1件分の HTML を comments/_comment.html.erb で作ります（<ChapterLink n={16} />）。
        ページを開いたままコメントを受け取るには、ブラウザーから Action Cable に WebSocket で接続します。{cite}
      </p>
    </>,
    front: () => <>
      <p>
        アクセスログは要求と応答の記録です。デモ用に項目を指定しており、Nginx 公式イメージの書式は <ChapterLink n={24} section="web-server" /> で確認できます。
      </p>
      <ul>
        <li><code>lb_time</code> と <code>rt</code> は、要求の読み始めから応答の送信終了までの秒数、<code>urt</code> は Nginx が Puma の応答を受け取るまでの秒数です。</li>
        <li><code>upstream</code> は転送先のアドレス、<code>upstream_status</code> はそのステータスコード、<code>xff</code> は受け取った <code>X-Forwarded-For</code> の値です。</li>
        <li><code>request_id</code> は後段の Nginx が付けた識別子で、同じ要求を Rails のログから探すときに使います（<ChapterLink n={25} section="request-id" />）。</li>
      </ul>
    </>,
    rails: cite => <>
      <p>
        Rails に届いた要求は、アクションの前にミドルウェアを通ります。要求 ID を付ける <code>RequestId</code> を通ってから <code>Logger</code> が動くと、後のログでその ID を使えます（<ChapterLink n={6} />）。
        <code>bin/rails middleware</code> は並び順を示します。処理を次へ渡すたびにリストを上から下へ進み、応答は逆順に戻ります。応答にヘッダーを足す部品もあります。{cite}
      </p>
    </>,
    response: () => <>
      <p>
        ブラウザーが受け取る応答には、複数の部品が付けたヘッダーが並びます。このデモでは Rails のミドルウェアが Cookie や ETag、Nginx やロードバランサー役が Server や X-Served-By を付けます。付いた場所は、ヘッダー名を各部品の設定と照合して調べます。
      </p>
    </>,
    timing: () => <>
      <p>
        応答が遅いときは、ログの時間が測った範囲を先に確かめます。Nginx は Rails の応答を待つため、同じ要求で両者の計測時間には重なりがあります。下の表で、値と計測範囲を比べます。
      </p>
    </>,
  },
}

export const explanation27: Explanations = {
  sources: [
    guide('active_record_migrations', 'Active Record Migrations'),
    primarySource('START TRANSACTION, COMMIT, and ROLLBACK Statements', 'MySQL Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/commit.html', 'MySQL 8.4'),
    primarySource('Locks Set by Different SQL Statements in InnoDB', 'MySQL Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html', 'MySQL 8.4'),
    primarySource('Metadata Locking', 'MySQL Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/metadata-locking.html', 'MySQL 8.4'),
  ],
  sections: {
    basics: cite => <>
      <p>
        ここまでの節で見た変更を、用語と適用の単位から整理します。
        Rails は環境（development・test・production）ごとに別の DB を使います。
        <code>bin/rails db:migrate</code> は指定が無ければ development に適用し、別の環境なら <code>bin/rails db:migrate RAILS_ENV=production</code> のように環境変数 RAILS_ENV で指定します。
        開発環境で適用しても本番の列は増えず、適用済みの記録も DB ごとに別です。{cite}
      </p>
    </>,
    reversible: cite => <>
      <p>
        db:rollback では、add_column の逆の remove_column が実行されて列が消えます。
      </p>
      <p>
        トランザクションは複数の SQL を1つのまとまりとして扱う仕組みです。注文の行を INSERT し、在庫の行を UPDATE する2つの SQL を1つのトランザクションにすると、COMMIT で両方が確定し、途中の ROLLBACK で両方とも取り消されます。
        Rails では <code>transaction</code> のブロック内の SQL が1つのトランザクションになります（<ChapterLink n={15} section="transaction" />）。
        ALTER TABLE のような構造の変更が取り消せるかは、データの変更とは違います。{cite}
      </p>
    </>,
    'deploy-order': cite => <>
      <p>
        前の節では、title 列を一度に display_title に改名すると、古いコードのプロセスが例外を出しました。
        この節では同じ改名を、新旧どちらのプロセスも失敗させずに進める順序を考えます。
      </p>
      <p>
        古いプロセスは起動時の列一覧で動き続けるため、構造を変える前にすべてのプロセスが変更に対応したコードに入れ替わったことを確かめます。
        新しい列を NULL 許容で追加するのは、その列を知らない古いコードが行を INSERT しても NULL のまま保存できるようにするためです。{cite}
      </p>
    </>,
    backfill: cite => <>
      <p>
        display_title は NULL を許し、既定値なしで追加した列です。追加時点では既存の記事の値は NULL なので、UPDATE で値を入れます。
        UPDATE は更新する行に行ロックをかけ、トランザクションが終わるまで同じ行を更新しようとするほかの処理を待たせます。
        MySQL は自動コミットが有効で、複数の SQL を transaction で囲まなければ UPDATE は1文ごとに確定します。
        1つの UPDATE で100万行を更新すると、その間ロックされたままです。{cite}
      </p>
      <p>
        in_batches は条件に合う行を主キー順に一定の件数（この節の例では500件）ずつ取り出し、まとまりごとにブロックを実行するメソッドです。
        UPDATE を分ければ1回の UPDATE は最大500件になり、終わるとロックが外れます。{cite}
      </p>
    </>,
    'ddl-locks': cite => <>
      <p>
        前の節では、列の型を変える ALTER TABLE の間、UPDATE が Waiting for table metadata lock の状態で待ちました。
        メタデータロックはテーブルの定義（列や型）にかかるロックです。
        MySQL はトランザクション中に使ったテーブルにこれをかけ、終わるまで持ち続けます。その間、ほかの接続は定義を変えられません。{cite}
      </p>
      <p>
        メタデータロックは行ロックとは対象が違います。ALTER TABLE は行ロックを待たなくても、そのテーブルを使うほかの接続のトランザクションが終わるまで待つことがあります。
        DDL が遅いときは、実行中なのか、実行前にほかの処理の終了を待っているのかを分けて調べます。{cite}
      </p>
    </>,
  },
}

export const explanation28: Explanations = {
  sources: [
    guide('debugging_rails_applications', 'Debugging Rails Applications'),
    rubyDocForDebug(),
    primarySource('Gemfile Reference（Groups）', 'RubyGems Guides', 'https://guides.rubygems.org/gemfile/'),
  ],
  sections: {
    workflow: cite => <>
      <p>
        /price では数量2を送るたびに同じ 500 が返りました。
        同じ入力と操作で同じ結果が出ることを再現と呼びます。再現できれば、ログを読み、止めて値を調べ、修正後に同じ要求を送って確かめられます。
      </p>
      <p>
        利用者の報告は「保存できない」「エラーになる」のように短く、検証で断られたのか、例外で止まったのか、画面に反映されていないだけなのかは分かりません。
        行った操作、入力値、期待した結果、実際の結果に分けて聞き取り、同じ条件を手元で作ります。{cite}
      </p>
    </>,
    environments: cite => <>
      <p>
        <code>group :development, :test do … end</code> 内の gem はその環境（開発・テスト）でだけ読み込まれ、どのグループにも入れない gem はすべての環境で読み込まれます。
        config/application.rb の <code>Bundler.require(*Rails.groups)</code> が現在の環境のグループを読み込みます。
        Gemfile.lock には、依存する gem も含め、実際に使うバージョンが記録されます。表の「固定されたバージョン」は Gemfile.lock から読んだものです。{cite}
      </p>
    </>,
    debug: cite => <>
      <p>
        前の節では、p と binding.break で値と型を確認しました。ここでは、業務アプリで使う debug の操作を確かめます。
        bt の #0・#1 の各行は呼び出し1回分の状態で、これをフレームと呼びます。frame・up・down でフレームを選ぶと、p はそのフレームの変数を表示します。{cite}
      </p>
    </>,
    exceptions: cite => <>
      <p>
        例外は rescue で受け止めなければ呼び出し元へ伝わり、Rails のエラー応答になります。
        rescue で受け止めて何もしないと、例外が起きたことは応答にもログにも出ません。この状態を例外を握りつぶすと言います。
        例外が起きた位置の値が正しくなくても、その値を作った場所は前の呼び出し元にあることがあります。
      </p>
      <p>
        条件付きの停止は特定の引数や ID でだけ止める方法です。
        例外発生時の停止と、発生前の条件付き停止を使い分けると、同じ異常が繰り返される経路を絞れます。{cite}
      </p>
    </>,
    profiling: cite => <>
      <p>
        コンソールは式をその場で実行する道具、デバッガは処理を止めて調べる道具、プロファイラーは処理ごとの時間を測る道具です。
      </p>
      <p>
        全体時間だけで原因を決めず、内訳から次に測る対象を絞ります。
        その後同じ条件で再測定し、変更が対象の時間へどう影響したかを確認します。{cite}
      </p>
    </>,
    regression: cite => <>
      <p>
        再現した不具合は、同じ入力で期待する結果を確認する自動テストにできます。
        修正例だけでなく以前から正しかった入力も確認すると、変更で別のケースを崩していないか調べられます。
      </p>
      <p>
        型変換で修正する場合、数字の文字列を受け付けるのか、不正な文字列や0以下をどう扱うのかも仕様です。
        例外を消すだけでなく、入力の範囲と期待する出力を決めると、デバッグ時の観測を再発検出につなげられます。{cite}
      </p>
    </>,
  },
}

function rubyDocForDebug() {
  return primarySource('ruby/debug README', 'ruby/debug', 'https://github.com/ruby/debug')
}

export const explanation29: Explanations = {
  sources: [guide('upgrading_ruby_on_rails', 'Upgrading Ruby on Rails'), guide('configuring', 'Configuring Rails Applications — Versioned Default Values')],
  sections: {
    check: cite => <>
      <p>
        『バージョン番号の読み方』と『load_defaults が選ぶ既定値』の節で見たとおり、動いている Rails のバージョンは Gemfile.lock で決まり、設定の既定値は load_defaults の値で決まります。
        たとえば <code>config.load_defaults 7.2</code> は 7.2 までの既定値を使う指定で、Rails 本体を 7.2 にする命令ではありません。
        2つは別々に変わるので、両方を確かめます。config に個別に書いた設定は load_defaults の値より優先されるので、上書きしている設定も確かめます。
        この付録のサポート状況は2026年11月11日に確かめた情報です。{cite}
      </p>
    </>,
    'load-defaults': cite => <>
      <p>
        『load_defaults が選ぶ既定値』の節では、Regexp.timeout・escape_json_responses・yjit の3つを比べました。この節では 8.0 と 8.1 で変わる設定のすべてを、Rails のソースで確かめます。
      </p>
      <p>
        設定が選ぶのは動作の一部で、古いRailsの実装そのものに戻すわけではありません。
        新しいコードへ更新したことによる変化と、既定値を選び直したことによる変化を区別すると、不具合がどちらの変更で発生したかを調べやすくなります。{cite}
      </p>
    </>,
    'new-app': cite => <>
      <p>
        rails newはGemfileや設定ファイル、ディレクトリなどを生成するコマンドです。
        新しいRailsの生成結果が変わっても、既存アプリの同名ファイルが自動ですべて置き換わるわけではありません。
        そのため、新規アプリの標準構成と、更新した既存アプリの実際の構成は異なる場合があります。
      </p>
      <p>
        ジョブの保存先、アセットの配信、デプロイの道具などは、Rails本体とは別のgemや設定でも選びます。
        リリースノートの「既定になった」を読む際は、新規生成時の採用なのか、設定の既定値なのか、実装そのものの変更なのかを区別します。{cite}
      </p>
    </>,
    upgrade: cite => <>
      <p>
        バージョンを上げると、APIの変更だけでなく、依存するRubyやgemの条件が変わる場合があります。
        非推奨の警告は将来使えなくなる書き方などを知らせる情報です。
        現在のテストが成功していても、警告や本番の処理経路、設定差を確認する対象は残ります。
      </p>
      <p>
        更新する依存、生成ファイルとの差分、設定の既定値を分けて変更すれば、問題が出た変更を特定しやすくなります。
        設定を切り替えた後には、その設定に関わる要求、ジョブ、メールなどの経路で動作を確認します。
        DB変更を含む場合は、新旧のコードが共存する順序も合わせて扱います。{cite}
      </p>
    </>,
  },
}
