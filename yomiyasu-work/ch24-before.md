# Nginx のリバースプロキシ設定

同じサイトでも、CSS は Nginx がファイルを読み出して返し、記事ページは Puma に転送して Rails が作る構成があります。2つの URL を設定とログに当てはめ、どこから応答が返るかをたどります。

- 要求のパスから使われる location を選び、ファイルを返すか Puma へ転送するかを追える

- Puma に伝えるホスト名や元の接続方式と、転送時に設定するヘッダーを対応付けられる

- 大きな応答やアップロードを例に、Nginx が一時保存するデータと、待ち時間への影響を説明できる

## Web サーバーと HTTP の要求・応答（web-server）

ブラウザーでページを開くと、ブラウザーはサーバーのコンピューターに HTTP の要求（リクエスト）を送り、サーバーは要求に応じた応答（レスポンス）を返します。HTTP は要求と応答をどんな形式で書いて送るかを決めた通信の取り決めです。要求を受け取って応答を返すプログラムをWeb サーバー（web server）と呼びます。Nginx（エンジンエックス）は Web サーバーの1つで、指定したディレクトリのファイルを返すことも、受け取った要求を別のサーバーに転送することもできます。

Nginx 1.30.6 を Docker で起動して、ファイルを返させました。Docker はプログラムと動かすのに必要なファイルをまとめたもの（イメージ）から、ほかのプログラムと分けた環境（コンテナ）でプログラムを動かす道具です。Nginx の公式イメージはコンテナの中の /usr/share/nginx/html にあるファイルを返す設定になっています。-p 127.0.0.1:8080:80 は手元のマシンのポート 8080 への接続をコンテナのポート 80 に渡す指定、-v は手元の site ディレクトリをコンテナの中の /usr/share/nginx/html として見せる指定です。ポートは1台のコンピューターで動く複数のプログラムを区別する番号で、Nginx はポート 80 で要求を待ちます。

hello.html を置いて Nginx を起動する

curl の出力（接続の経過を表す * の行は省略）

127.0.0.1 はコマンドを実行しているマシン自身を指す IP アドレス（ネットワークの中でコンピューターを区別する番号。第41章「IP アドレスとポート」）です。curl の -v は送った要求の行に「>」、受け取った応答の行に「<」を付けて表示します（図 40-1）。

要求の1行目はメソッド（GET はデータを取り出す要求）、パス（/hello.html）、HTTP のバージョンです。2行目からはヘッダーで、「名前: 値」の形で要求に情報を添えます。Host は接続先のホスト名とポート番号、User-Agent は要求を送ったプログラム、Accept は受け取れるデータの種類（*/* はすべて）です。空の行でヘッダーが終わります。GET の要求には本文がありませんが、フォームの内容を POST で送るときは、空の行の後に本文が続きます。

応答の1行目にある 200 は、要求が成功したことを表すステータスコードです（ステータスコードの分類は 第1章「ステータスコードの分類と Rails が返す値」 で扱いました）。ヘッダーの Server は応答を返したプログラム、Content-Type は本文の種類（text/html は HTML）、Content-Length は本文のバイト数です。空の行の後が本文で、hello.html の中身がそのまま届きました。

無いファイル（/nothing.html）も要求してから、Nginx のログを見ました。公式イメージの Nginx はログを標準出力（コンテナの外から docker logs で読める出力）に書きます。

無いファイルを要求したときのログ（起動時のログは省略）

1行目と3行目はアクセスログ（access.log）の行です。要求ごとに、接続の相手の IP アドレス、時刻、要求の1行目、ステータスコード、本文のバイト数、User-Agent を1行に書きます。2行目はエラーログ（error.log）の行で、 /usr/share/nginx/html/nothing.html が無い（No such file or directory）ので、404（見つからない）を返したことがわかります。

hello.html のように、要求のたびに同じ内容を返すファイルを静的ファイルと呼びます。静的ファイルなら、Nginx はファイルを読むだけで応答を作れます。記事の一覧のように、要求のたびにデータベースを読んで HTML を作るページは、Rails でなければ作れません。そのようなページの要求は、次の節のように Nginx から Puma に転送します。

図 40-1 HTTP の要求と応答curl -sv で hello.html を要求したときの出力（Nginx 1.30.6）をもとにした図。

## リバースプロキシとして Puma に転送する（reverse-proxy）

第39章「Puma が受け持つこと」 で見たとおり、Rails のアプリケーションでは、Puma がポート（ここでは 3000）で要求を待ち、Rails を呼んで応答を返します。Puma の前に Nginx を置くと、ブラウザーの要求はまず Nginx に届きます。Nginx は同じ内容の要求を Puma に送り、Puma の応答を受け取ってブラウザーに返します。このように、受け取った要求を後ろのサーバーに転送し、そのサーバーの応答をクライアント（要求を送った側）に返すサーバーをリバースプロキシ（reverse proxy）と呼びます。

本番環境の設定で動かしている Puma（ホスト名 puma、ポート 3000）に転送する設定を、conf.d/default.conf に書きました。Nginx のコンテナは Puma のコンテナと同じ Docker のネットワーク（rbdemo）につなぎ、puma という名前で Puma に接続できるようにしています。

conf.d/default.conf（Puma に転送する最小の設定）

listen 80 はポート 80 で要求を待つこと、location / はパスが / で始まるすべての要求をこのブロックの設定で処理すること、proxy_pass は転送先の URL を表します。書き方の決まりは次の節で扱います。この設定で Nginx を起動し、/articles を要求しました。curl の -D - は応答のヘッダーを表示する指定、-o /dev/null は本文を捨てる指定です。

Nginx を通して /articles を要求する（応答のヘッダーは一部を省略）

Server は Nginx が付けたヘッダーで、x-request-id（要求ごとに付ける ID）と x-runtime（Rails の処理にかかった秒数）は Rails が付けたヘッダーです。Nginx が Puma から受け取った応答を返したことがわかります。Nginx と Rails のログも比べました。

同じ要求の2つのログ（Rails のログは一部を省略）

Nginx のログの相手は curl を実行したマシン（172.29.0.1）ですが、Rails のログの for 172.29.0.15 は Nginx のコンテナの IP アドレスです。ブラウザーと Nginx の間、Nginx と Puma の間で別々の接続が作られ、Puma から見ると要求を送ってきたのは Nginx だからです（図 40-2）。元のブラウザーの IP アドレスを Rails に伝える方法は「proxy_set_header」の節で扱います。

Puma は単独でも要求を受け付けられます。Puma の README もリバースプロキシなしで運用できると書いています。Rails 8.1 の rails new が作る Dockerfile は、Nginx ではなく Thruster というプロキシを Puma の前で動かします（付録A「Kamal と Thruster の位置付け」）。この章の構成で Puma の前に Nginx を置くのは、次のことを Nginx に任せるためです。

画像・CSS・JavaScript などの静的ファイルを、Rails を通さずに返す（「静的ファイルとアセット」の節）

回線の遅いブラウザーへの応答の送信を Nginx が引き受け、Puma のスレッドを早く空ける（「バッファリングと Puma のスレッド」の節）

大きすぎる要求を、Puma に届く前に断る（「client_max_body_size」の節）

パスごとに、ファイルを返すか Puma に転送するかを決める（「location の選択」の節）

図 40-2 リバースプロキシの流れ最小の設定で /articles を要求したときの実測（IP アドレスはデモの値）と、後の節で加える静的ファイルの配信をもとにした模式図。

## 設定ファイルの書き方（config-syntax）

前の節の conf.d/default.conf を例に、Nginx の設定ファイルの書き方を確かめます。設定ファイルにはディレクティブ（Nginx への指示）を並べます。ディレクティブには2種類あります。単純なディレクティブは名前と値を空白で区切って並べ、セミコロン（;）で終えます。ブロックのディレクティブはセミコロンの代わりに波括弧（{ と }）で別のディレクティブを囲みます。

conf.d/default.conf の各行

中に別のディレクティブを書けるブロックをコンテキストと呼びます。events・http・server・location がその例です。どのブロックにも入っていない位置は main コンテキストと呼び、events と http は main に、server は http の中に、location は server の中に書きます。# から行の終わりまではコメントです。

conf.d/default.conf には http ブロックがありませんが、Nginx はこのファイルの内容を http の中に書いたものとして読みます。公式イメージの /etc/nginx/nginx.conf の http ブロックに、conf.d のファイルを読み込む include の行があるからです。include は指定したファイルの内容をその位置に書いたものとして扱うディレクティブです。docker exec は動いているコンテナの中でコマンドを実行します。

設定ファイルを書き換えても、動いている Nginx にはすぐには反映されません。nginx -t で誤りが無いかを確かめてから、nginx -s reload で読み込ませます。proxy_pass の行の末尾のセミコロンを消して確かめました。

セミコロンを消して確かめる（日時の付いた同じ内容の行は省略）

セミコロンが無いので、Nginx は次の行の } までを proxy_pass の値の続きとして読もうとし、6行目の } で誤りと判断しました。報告される行が直す行（5行目）の次の行になることがあります。誤りがあると nginx -s reload も同じ誤りを表示して止まり、動いている Nginx は前の設定のまま要求を処理し続けました（ステータスコード 200）。説明書によると、reload の合図を受けた Nginx も新しい設定を確かめ、使えない設定なら古い設定のまま動き続けます。

Nginx の設定はこのように main・events・http・server・location のコンテキストを入れ子にして組み立てます。次の節では、Nginx がどんなプロセスで動くかを確かめてから、公式イメージの nginx.conf の全体と、この章で使う Rails のための設定を見ます。

## プロセスと設定の階層（process-config）

Puma のクラスタモードでは、ワーカーの中のスレッドが1件の要求を受け持ち、応答を書き終えるまでそのスレッドを使います（第39章「クラスタモードの構成」）。 スレッドが3本なら、1つのワーカーが同時に処理できる要求は3件です。

Nginx のワーカーは要求ごとにスレッドを用意しません。1つのワーカーが多数の接続を受け持ち、データが届いた接続や、書き込める状態になった接続を OS から知らされて、その接続の処理だけを進めます。 データを待っている接続は後回しにします。たとえば、遅い回線のブラウザーへ応答を送っている間も、同じワーカーがほかの接続の要求を読み、Puma から届いた応答を受け取れます。 このように、起きた出来事（イベント）に応じて処理を進める方式をイベント駆動と呼びます。

Nginx は1つのマスターのプロセスと複数のワーカーのプロセスで動きます。マスターは設定を読んでワーカーを管理し、要求を処理するのはワーカーです。Docker の公式イメージ（nginx:1.30.6）で起動して、プロセスを確かめました。

公式イメージの /etc/nginx/nginx.conf は次のとおりです（コメントを除く）。

/etc/nginx/nginx.conf（nginx:1.30.6 のイメージ）

設定は、一番外側（main）、events、http、その中の server、さらにその中の location という階層になっています（図 40-3）。Rails のための設定は、conf.d に置いた次のファイルに書きました。この章の実測はすべてこの設定（と一部を変えたもの）で行っています。

conf.d/default.conf（デモ）

下の階層は上の階層の設定を引き継ぎます。ただし、proxy_set_header は「その階層に proxy_set_header が1つも無い場合に限り」上の階層の値を引き継ぎます（add_header も同じです）。server に2行、location に1行だけ書いた設定で確かめました。

location で Host を1行書いただけで、server の X-Forwarded-For と X-Forwarded-Proto が送られなくなりました。location に proxy_set_header を書くときは、必要なものをすべて書き直します。

図 40-3 nginx.conf の階層nginx:1.30.6 のイメージの nginx.conf とデモの conf.d/default.conf をもとにした図。

## location の選択（location）

URL の http://127.0.0.1:8080/assets/application-8b441ae0.css のうち、/assets/application-8b441ae0.css の部分がパスです（Nginx の説明書では URI と呼びます）。 location は要求のパスに応じて使う設定を分けるブロックです。location /assets/ と書くと、パスが /assets/ で始まる要求に、そのブロックの中の設定が使われます。 このように先頭の部分が一致するかで選ぶ指定を、接頭辞の指定と呼びます。

location = /up のように = を付けると、パスが /up と完全に一致したときだけ使われます。location ~ \.css$ のように ~ を付けると、正規表現（文字の並びのパターンを表す書き方。\.css$ は「.css で終わる」）で指定できます。 1つの要求に使われる location は1つだけです。/assets/application-8b441ae0.css は location / にも location /assets/ にも当てはまるので、どちらを使うかを次の規則で決めます。

Nginx の説明書によると、要求に合う location は次の順に探されます。

文字列（接頭辞）の location のうち、最も長く一致するものを選んで覚えておく。=（完全一致）が一致すればそこで終わり、^~ が付いたものが最長の一致なら正規表現を調べない

正規表現の location（~・~*）を設定ファイルに書いた順に調べ、最初に一致したものを使う

正規表現が1つも一致しなければ、覚えておいた接頭辞の location を使う

次の図は、この順を上から下へ並べたものです。左の列を上からたどり、「はい」になった所で右の箱の location に決まります。

location を探す順Nginx の説明書の手順をもとにした模式図。太い青の矢印は、デモの設定で /assets/application-8b441ae0.css を要求したときの経路です。

正規表現を使わなければ、「最も長く一致する接頭辞」で決まります。デモの設定で、要求ごとに選ばれた location をヘッダー（X-Location）に出して確かめました。

同じ 200 でも、/robots.txt の X-Location: root と /articles/1 の X-Location: app は意味が違います。try_files $uri @app の $uri は要求のパスです。Nginx は root に指定したディレクトリの下でそのファイルを探します。robots.txt は見つかるので Nginx が返します。記事のパスにはファイルがないので、最後の @app に進み、Puma に要求を送ります（図 40-4）。

/assets/nothing.css も存在しないファイルですが、この場合は location /assets/ が選ばれます。そこの try_files $uri =404 は、見つからなければ Nginx から 404 を返す指定です。配備の前後で古い HTML がすでにない CSS を参照したときも、この要求は Rails まで届きません。

図 40-4 要求の振り分けデモの設定（Nginx 1.30.6）で、要求ごとに選ばれた location を X-Location ヘッダーで確かめた結果。

=・^~・正規表現を加えた設定で順を確かめる

デモの設定には =・^~・正規表現の location がありません。次の設定はデモの設定に3か所を加えた例です。/up は Rails 8.1 の新しいアプリケーションが用意するヘルスチェックの経路で、icon.png と icon.svg は public に置かれる画像です。

デモの設定に3か所を加えた例（location の行だけを抜き出したもの）

図 40-5 では要求のパスを選び、location が決まるまでの段階を順に確かめられます。/assets/ の下の画像は、^~ があるので正規表現を調べる前に決まります。~* は大文字と小文字を区別しない正規表現の指定で、~ は区別する指定です。名前付きの location（@app）は try_files などから移るときだけ使われ、パスで探す対象になりません。接頭辞は文字列として先頭を比べるので、/cables のようなパスも location /cable に一致しました。

要求のパス

/up/up//assets/logo-8b441ae0.png/icon.png/cable/articles/1

接頭辞を比べる

= を確かめる

^~ を確かめる

正規表現を調べる

パスが接頭辞の location で始まるかを比べます。/ だけが一致するので、/ を覚えます。

前の段階1 / 4次の段階

図 40-5 要求のパスから location が決まるまで（段階送り）上の設定で location を探す手順を、Nginx の説明書の順に段階へ分けた概念モデルです。段階の分け方はこの図のためのもので、Nginx の内部の処理の単位と対応するとは限りません。各パスで選ばれる location は、各 location が自分の名前を返すだけの同じ形の設定を Nginx 1.30.6 で動かして確かめました。

## upstream と proxy_pass（upstream）

「リバースプロキシとして Puma に転送する」の節の proxy_pass http://puma:3000; は、転送先をホスト名（puma）とポート番号（3000）で指定しました。 この場合、Nginx は TCP で Puma に接続します。TCP はネットワークの先の相手にデータを順番どおりに届ける通信の方式で、HTTP の要求と応答はこの接続の上で送られます。 Nginx と Puma を同じサーバーで動かすなら、Unix ソケットも使えます。Unix ソケットは同じコンピューターのプログラムどうしが、ファイルのパス（例：/app/tmp/sockets/puma.sock）を接続先にして通信する仕組みです。

接続を作るたびに、接続を始めるためのやり取りの時間がかかります。 1本の接続を閉じずに残し、次の要求も同じ接続で送る方式を keep-alive と呼びます（第39章「Puma のタイムアウト」）。 この節では、Nginx から Puma への接続が要求ごとに作り直されているか、使い回されているかを確かめます。

upstream app は Puma のアドレスに名前を付け、proxy_pass http://app; がそこへ要求を送ります。デモの Nginx と Puma は別のコンテナなので TCP で接続しました。同じサーバーで動かす場合は、Puma を Unix ソケットで待ち受けさせ（bind "unix:///app/tmp/sockets/puma.sock"）、server unix:/app/tmp/sockets/puma.sock; と書く構成もよく使われます。Puma の説明書の Nginx の設定例も Unix ソケットを使っています。

Nginx から Puma への接続が使い回されているかを、Puma で見た相手のポート番号で確かめました。Nginx 1.30.6 の既定の設定のまま、12回要求しています。

説明書によると、Nginx 1.29.7 から proxy_http_version の既定値が 1.0 から 1.1 に変わり、upstream への接続を保持する keepalive も既定で有効（32本）になりました。Nginx のワーカーは4つあり、それぞれが自分の接続を持つので、最初の数回は新しい接続が作られています。

Nginx 1.29.7 より前の場合

1.29.7 より前の Nginx では、既定のまま設定すると HTTP/1.0 で接続し、要求ごとに接続を作って閉じます。接続を使い回すには、upstream に keepalive 32;、location に proxy_http_version 1.1; と proxy_set_header Connection ""; を書きます。業務の環境では nginx -v でバージョンを確かめ、そのバージョンの説明書の既定値で判断します。

Ruby の更新で新旧の Puma を別々に起動したときは、この upstream の転送先を切り替えます。新版を確認してから設定を再読み込みする手順はRuby 更新時の Puma とトラフィックの切り替えで扱います。

## proxy_set_header（headers）

「リバースプロキシとして Puma に転送する」の節で見たとおり、Nginx は Puma への新しい接続で要求を送り直します。 Nginx はブラウザーの要求のヘッダーをおおむねそのまま写しますが、Host などの一部のヘッダーは自分で決めた値に置き換えます。 どのヘッダーにどんな値を入れて送るかを指定するのが proxy_set_header です。

この節で扱うヘッダーは次のとおりです。Host はブラウザーが接続先として URL に書いたホスト名とポート番号（例：Host: 127.0.0.1:8080）です。 X-Forwarded-For はプロキシを通るたびに、そのプロキシに接続してきた相手の IP アドレスが書き足されていくヘッダーで、Rails はここから元のブラウザーの IP アドレスを求めます。 X-Forwarded-Proto はブラウザーが http と https のどちらで接続したかを伝えるヘッダーです。 設定の中の $host や $scheme のように $ で始まる語は、Nginx が要求ごとに値を入れる変数です。たとえば $scheme には、Nginx が受けた接続が http か https かが入ります。

Nginx は元の要求の Host ヘッダーをそのまま転送しません。既定では proxy_set_header Host $proxy_host;、つまり proxy_pass に書いた名前（ここでは app）を送ります。Rails の側で受け取った値を、Puma のアクションで表示しました。

Host が app のままだと、redirect_to や *_url のヘルパーが作る URL が http://app/… になり、本番環境で config.hosts を設定していれば HostAuthorization に 403（アクセスを拒否したことを表すステータスコード）で拒否されます（第33章「Host Authorization と force_ssl」）。$host は要求の Host ヘッダーからポート番号を除いた値で、$http_host は Host ヘッダーそのままです。デモはポート 8080 で受けているので、$host ではポート番号が落ちました。通常の 80・443 番で公開する場合は、どちらでも同じになります。後で見る WebSocket では、この違いが問題になります。

その他のヘッダーは Rails の次の部分に使われます。

設定 | Rails の側 |

X-Forwarded-For $proxy_add_x_forwarded_for | request.remote_ip（ActionDispatch::RemoteIp）。Nginx が受け取った X-Forwarded-For の後ろに、接続してきた相手の IP を足す。ロードバランサーがある場合は第41章 |

X-Forwarded-Proto $scheme | request.ssl?・request.url のスキーム。force_ssl のリダイレクトと CSRF の Origin の検査に使われる |

X-Request-Start "${msec}" | Nginx が要求を受け取った時刻。Puma の説明書は、これと Rails が処理を始めた時刻の差で、スレッドの空きを待った時間を計ることを勧めている |

デモでは HTTP_X_FORWARDED_FOR="172.29.0.1" が届き、request.remote_ip は Nginx のコンテナの IP（REMOTE_ADDR）ではなく、ブラウザー側の IP（172.29.0.1）になりました。Nginx のアドレスが RemoteIp の信頼するプロキシ（プライベートな IP アドレス。会社や家庭の中のネットワークで使う範囲のアドレスで、第41章「IP アドレスとポート」 で扱います）に含まれるからです。

$msec は Nginx の変数で、1970年1月1日からの経過時間を秒単位で表し、小数点以下3桁のミリ秒まで含みます。Puma 8.0.2 の説明書の Nginx の例は "${msec}" で、前に t= を付けません。HAProxy の例だけが t= を付けた形です。この設定で Nginx 1.30.6 から Puma 8.0.2 に送ると、アプリには HTTP_X_REQUEST_START="1795801858.233" が届きました。Puma 8.0.2 のソース（lib/puma）にはこのヘッダーを読む処理がなく、Puma はどちらの形でも値を変えずにアプリへ渡します。値を読んで差を取るのは、アプリケーションに加える Rack のミドルウェアや監視サービスのエージェントなので、それが受け付ける形に合わせます。

次の図は、接続 1 から分かる値が、接続 2 のどのヘッダーに入って Rails に届くかを、デモの値で並べたものです。中段の左の箱の各行から、右の箱の同じ高さの行へ矢印が向いています。

接続 1 の値を接続 2 のヘッダーで送るこの節と「プロセスと設定の階層」の節の実測の値をもとにした模式図。中段の矢印は、Nginx が左の値を右のヘッダーに入れることを表します。X-Request-Start は省略しました。

## 静的ファイルとアセット（static）

第27章「アセットの配信」 で見たとおり、bin/rails assets:precompile は CSS や JavaScript を public/assets にファイルとして書き出し、ファイル名に内容から計算した文字列（ダイジェスト）を付けます。 application-8b441ae0.css の 8b441ae0 がそれで、内容が変わると別の文字列になり、URL も変わります。

ブラウザーは受け取ったファイルを手元に保存しておき（キャッシュ）、次に同じ URL が必要になったときに、サーバーに要求を送らずに使うことがあります。 保存してよい期間は、応答の Cache-Control ヘッダーでサーバーが指示します。max-age=31536000 は、31536000 秒（365日）保存してよいという意味です。 また、ブラウザーは要求の Accept-Encoding: gzip で、gzip で圧縮した本文を受け取れることを伝えます。後の実測のとおり、圧縮した本文を返す応答には Content-Encoding: gzip が付きます。

assets:precompile で public/assets に出力したファイル（第27章「アセットの配信」）は、Nginx が直接返します。デモで /assets/ のファイルを要求したとき、Puma のログに /assets/ の要求は1件もありませんでした。ファイル名にダイジェストが入っているので、内容が変われば URL も変わります。そのため Cache-Control: public, max-age=31536000, immutable で、ブラウザーに1年間保存させても問題ありません。

gzip_static on は、要求されたファイルの隣に .gz のファイルがあれば、それを Content-Encoding: gzip で返す設定です。デモで確かめました。

Propshaft は圧縮しない（第27章「アセットの配信」）ので、gzip_static を書いただけでは何も変わりません。デプロイの手順で .gz を作るか、Nginx の gzip on; と gzip_types で要求のたびに圧縮するか、前段の CDN（利用者に近い場所に置いたサーバーからファイルを配信するサービス）に圧縮させます。Sprockets は、README によると既定で CSS や JavaScript の .gz も作るので、Sprockets のアプリケーションでは gzip_static がそのまま効きます。

## バッファリングと Puma のスレッド（buffering）

Rails が応答の本文を作り終えても、ブラウザーが本文を受け取り終えるまでには、回線の速さに応じた時間がかかります。 たとえば、64MB の本文を毎秒 200KB で受け取るブラウザーは、受け取り終えるまでに5分以上かかります。 Puma では応答を書き込むのも Rails を実行したスレッドなので、その間、そのスレッドはほかの要求を処理できません。

バッファーは受け取ったデータを送り先に渡すまで一時的に置いておくメモリーやファイルです。 Nginx が Puma からの応答をバッファーにすばやく受け取れば、Puma のスレッドはすぐに空き、ブラウザーへの送信は Nginx が続けます。 「プロセスと設定の階層」の節で見たとおり、Nginx のワーカーは送信を待つ間もほかの接続を処理できます。

Nginx の proxy_buffering は、Puma が返した応答を一時保存する設定です（既定は on）。

Puma をワーカー1・スレッド3 にして、64MB の応答を 200KB/s で受け取るクライアントを3つ動かし、3秒ごとに別の要求（/lab/info）の時間を測りました（Docker のネットワークの中から実行）。

Puma の統計は数秒おきに更新されるので、少し遅れて表示されます。buffering on では、3つの大きな応答を Nginx がすぐに受け取ったので、6秒後にはスレッドがすべて空き、別の要求もすぐに処理されました。off では3つのスレッドが応答の書き込みでふさがり、3秒後に送った要求は空きを 8.6 秒待ちました（図 40-6）。その後スレッドが1つ空いた理由は確かめていませんが、残りの2つは書き込みを続けています。

反対向きの転送を扱うのが proxy_request_buffering です。既定の on では、画像のアップロードなどでブラウザーから届く要求の本文を Nginx が受け取り終えてから Puma に送ります。request が付くほうはブラウザーから送るデータ、付かないほうは Rails が返すデータに適用されます。

ActionController::Live や Server-Sent Events のように少しずつ送る応答は、一時保存すると、途中のデータがブラウザーにすぐには届かないことがあります。その応答だけ Rails で X-Accel-Buffering: no のヘッダーを付けると、Nginx はその応答のバッファリングをやめます。

図 40-6 バッファリングの有無Nginx 1.30.6・Puma 8.0.2（1ワーカー・3スレッド）での実測をもとにした模式図。

## client_max_body_size（body-size）

要求の本文はヘッダーの後の空の行に続くデータです（「Web サーバーと HTTP の要求・応答」の節）。 フォームに入力した値や、アップロードする画像のファイルは、POST の要求の本文として送られます。 client_max_body_size は Nginx が受け付ける本文の大きさの上限で、1m は 1MB を表します。 上限を超えると、Nginx は本文が大きすぎることを表すステータスコード 413 を返し、要求を Puma に転送しません。

client_max_body_size の既定値は 1m です。2MB の本文を POST しました。

Nginx が 413 を返し、Rails には要求が届いていません。Rails のログに何も出ないので、画像のアップロードが「たまに失敗する」ときは Nginx の error.log を確かめます。ファイルをアップロードする画面があるなら、上限をその用途に合わせて上げるか、ActiveStorage の直接アップロード（第29章「直接アップロード」）で Nginx を通さないようにします。

## WebSocket のプロキシ（websocket）

HTTP では、ブラウザーが要求を送ったときにだけ、サーバーが応答を返します。記事に新しいコメントが付いたことをサーバーからすぐに知らせるには、接続を開いたままにして、サーバーの側からもメッセージを送れる WebSocket を使います。 Action Cable は WebSocket を使い、購読しているブラウザーに新しいコメントなどの通知を届けます。

WebSocket の接続は HTTP の要求から始まります。ブラウザーは GET /cable の要求に Upgrade: websocket と Connection: Upgrade のヘッダーを付けて、この接続を WebSocket に切り替えたいと伝えます。 サーバーがステータスコード 101（Switching Protocols）を返すと、それ以降は同じ接続で WebSocket のメッセージを双方向に送ります。 Origin は要求を送ったページのスキーム・ホスト名・ポート番号（例：http://localhost:8080）を表すヘッダーで、サーバーはこれを見て、ほかのサイトのページからの接続を断れます。

WebSocket は HTTP/1.1 の Upgrade の仕組みで接続を切り替えます。Upgrade と Connection は隣の相手との間だけで意味を持つヘッダー（ホップバイホップのヘッダー（hop-by-hop header））なので、Nginx はクライアントから受け取っても Puma に転送しません。説明書は、次のように明示的に設定するよう書いています。

nginx.org の WebSocket proxying の例

本番環境の設定の Puma の前に Nginx を置き、Chrome から /cable への接続を3通りの設定で確かめました。判断に使うログを抜粋します。

Upgrade のヘッダーが無いと、ActionCable は WebSocket の要求と認めず 404 を返します。Upgrade があっても、Host を $host にした設定では Origin の検査で拒否されました。本番環境では allowed_request_origins を設定していないので、ActionCable は Origin と Host が同じかどうかで判断します（allow_same_origin_as_host、既定で true）。ブラウザーの Origin は http://localhost:8080 で、$host はポート番号を落とした localhost なので一致しませんでした。$http_host にすると接続できました。本番環境では、allowed_request_origins に公開する URL を書いておくのが確実です。

次の図は、/cable の要求が通る検査を上から順に並べ、3通りの設定がそれぞれどこで止まったかを示したものです。左の列を上からたどり、「いいえ」のときは右の箱の 404 で止まります。

/cable の要求が通る検査本番環境の設定の Puma（allowed_request_origins は未設定）に、Chrome から3通りの設定で接続した結果をもとにした図。太い青の矢印は、接続できた設定の経路です。右の箱と一番下の箱の2行目は Rails のログの文言です。

説明書によると、プロキシ先から60秒間データが来ないと、Nginx は WebSocket の接続を閉じます（proxy_read_timeout）。ActionCable はサーバーから3秒ごとに ping（接続が切れていないことを確かめる短いメッセージ）を送るので、この既定値のままで切れません。

Rails 7.2 との違い

この章の Rails 側の挙動（RemoteIp、ActionCable の Origin の検査、Propshaft が .gz を作らないこと）は Rails 7.2.4 でも同じです。7.2 で Sprockets を使っているアプリケーションでは、既定で .gz も作られるので gzip_static が効きます（第27章「アセットの配信」）。Nginx の既定値は、Rails ではなく Nginx のバージョンで決まります（上の注意を参照）。

## まとめ（summary）

HTTP の要求は1行目（メソッド・パス・バージョン）・ヘッダー・本文、応答は1行目（ステータスコード）・ヘッダー・本文でできています。Nginx は静的ファイルなら自分で応答を作り、それ以外はリバースプロキシとして Puma に転送します。

リバースプロキシを通すと、ブラウザーと Nginx、Nginx と Puma の間に別々の接続ができ、Rails から見た相手は Nginx になります。

設定はディレクティブ（; で終える）とブロック（{ } で囲む）で書き、nginx -t で確かめてから nginx -s reload で読み込ませます。誤りがあれば、動いている Nginx は前の設定のまま動き続けます。

Nginx はマスターと複数のワーカーで動き、設定は main・events・http・server・location の階層です。proxy_set_header と add_header は、その階層に1つでも書くと上の値を引き継ぎません。

location は最も長く一致する接頭辞で選ばれ、try_files で public のファイルと Rails（@app）に振り分けます。アセットは Rails に渡さず 404 にします。

Host を指定しないと proxy_pass の名前が Rails に届きます。$host はポート番号を含まず、$http_host は含みます。

Nginx 1.29.7 以降は、upstream に HTTP/1.1 で接続を使い回すのが既定です。それより前のバージョンでは明示的に設定します。

Propshaft は .gz を作らないので、gzip_static を効かせるには自分で圧縮するか、gzip on を使います。

proxy_buffering（既定で on）は、遅いクライアントに応答を送る間、Puma のスレッドがふさがるのを防ぎます。

client_max_body_size（既定 1MB）を超えると Nginx が 413 を返し、Rails にはログが残りません。

WebSocket には Upgrade と Connection の転送が必要です。Origin の検査のために、Host の扱いか allowed_request_origins を合わせます。
