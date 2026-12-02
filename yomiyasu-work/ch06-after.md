# Rack とミドルウェア

Puma はブラウザーから来た要求を Ruby の値にして Rails に渡します。小さな Ruby アプリで、要求を渡す順番と、できた応答にヘッダーを加えて返す順番を確かめます。

- Rack の call が受け取る値と、返すステータスコード・ヘッダー・本文を対応付けられる

- ミドルウェアが次の処理を呼ぶ場合と、自分で応答を返す場合を追える

- bin/rails middleware の並びから、追加した処理が要求と応答のどこで働くか判断できる

## HTTP の要求と応答（http-message）

この章では、ブラウザーから届いた要求が Puma から Rails に渡され、応答として戻るまでの順序を追います。Rails はコントローラーを呼ぶ前と後にも、ログの記録や応答ヘッダーの追加などの処理を実行しています。この処理の並びを知っていると、「この応答ヘッダーはどこで付いたのか」「この要求はなぜログに出ないのか」を調べるときに、見る場所を絞れます。

HTTP の要求と応答の読み方は 第1章 で扱います。この節では HTTP/1.1 の実測を使い、Puma が受け取る要求と、Rails が返す応答のヘッダーを確かめます。

curl はコマンドラインから HTTP の要求を送るプログラムです。-v を付けると、送った要求を > で始まる行に、受け取った応答のヘッダーを < で始まる行に表示します。デモのアプリケーションを開発環境の Puma で動かし（手元の 3300 番のポートで受け付けるようにしています）、記事1件のページを要求しました。

curl -v の出力（Rails 8.1.4.1・Puma 8.0.2。接続の情報と長い値の一部を省略）

> の行が curl の送った要求です。1行目を要求行と呼び、メソッド（GET）、パス（/articles/1）、HTTP のバージョン（HTTP/1.1）を空白で区切って並べます。メソッドは要求の種類で、GET はページなどを取得するとき、POST はフォームに入力した内容などを送るときに使います。2行目からはヘッダーで、「名前: 値」の形で1行に1つずつ情報を書きます。Host は接続先のホスト名とポート番号、User-Agent は要求を送ったプログラム、Accept は受け取りたい本文の種類（*/* はどれでもよいという意味）です。ヘッダーの後の空行で要求が終わります。GET の要求には本文がありません。

< の行が応答です。1行目を状態行と呼び、バージョン、ステータスコード（200）、ステータスコードの意味を表す語句（OK）を並べます。続くヘッダーで、本文についての情報などを伝えます。content-type は本文の種類で、ここでは文字コードが UTF-8 の HTML です。content-length は本文のバイト数です。

set-cookie はブラウザーに値を保存させるヘッダーで、ブラウザーは次の要求から cookie ヘッダーでその値を送り返します。Rails はこの値で同じブラウザーからの要求を見分けます（第16章「Cookie とセッション」）。etag は本文の内容から作った識別子で、内容が前と変わったかを調べるのに使います（第34章「HTTP キャッシュ」）。空行の後が本文で、記事のページの HTML です。本文の先頭のコメントは、開発環境の Rails がどのテンプレート（HTML のひな形のファイル）から作った部分かを書き込んだものです。

ヘッダーの名前は大文字と小文字を区別しません。curl は Host のように先頭を大文字で書き、Rails は content-type のようにすべて小文字で書いています。小文字で書く理由は「Rack 3 での変更点」の節で扱います。

本文のある要求も送りました。curl の -d に渡した値は、要求の本文として送られます。

本文のある要求（応答のヘッダーの一部を省略）

要求のヘッダーに、本文の長さ（Content-Length の7バイト）と形式（Content-Type。フォームの入力と同じ「名前=値」の形）が加わりました。/probe/echo は受け取った値をそのまま JSON で返すように作った検証用のアクションで、応答の本文から、サーバーが本文の body=Hi を受け取ったことが分かります。

デモで、ルート（どの URL をどのコントローラーで処理するかの定義。config/routes.rb に書く）が無いパスと、例外を起こすように作った検証用のアクションを要求すると、それぞれ 404 と 500 が返りました（-w '%{http_code}' はステータスコードだけを表示させるオプションです）。

ステータスコードの最初の桁は応答の種類を表します。2 で始まるものは成功、3 はリダイレクト（別の URL を要求し直すよう求める応答）、4 は要求の側の誤り、5 はサーバーの側の誤りです。1 で始まるものは処理の途中経過を知らせる応答です。404 の応答は「要求と応答の間に処理を挟む」の節でもう一度使います。

要求も応答も1行目、ヘッダー、空行、本文の順に並んだ文字の並びです（図 11-1）。ネットワークからこの文字の並びを読み取り、応答の文字の並びを書き出すのは、Rails ではなく Web サーバーの Puma です。次の節ではその仕事を小さな Ruby のプログラムで確かめます。

図 11-1 HTTP の要求と応答の形上の curl -v の出力から主な行を抜き出した図。

## Web サーバーが受け持つこと（web-server）

Web サーバーはネットワーク越しに HTTP の要求を受け取り、応答を送り返すプログラムです。bin/rails server が起動する Puma は Web サーバーの1つです（Puma の構成は第39章「Puma が受け持つこと」で扱います）。Puma はポート（同じコンピューターで動く複数のプログラムを区別する通信用の番号。Rails の既定は 3000）で接続を待ち、届いた要求を Rails に渡し、Rails が作った応答を送り返します。

Web サーバーがどこまでを受け持ち、どこから Rails に任せるのかを確かめるため、Web サーバーの仕事のうち、要求を読み取って応答を書き出す部分を、Ruby の標準ライブラリだけで書いて動かします。

tiny_server.rb

1つの端末で ruby tiny_server.rb を実行したまま、別の端末から curl で要求を送りました。-i は応答のヘッダーも表示させるオプションです。

curl の出力と、tiny_server.rb の表示（Ruby 4.0.9）

TCPServer.new(8000) は、8000 番ポートで接続を受け付ける準備をします。accept は接続が来るまで待ち、来たら、その接続を読み書きするためのオブジェクトを返します。このオブジェクトはソケット（ネットワークの接続を読み書きするために OS が用意するもの）を表します。

gets で1行ずつ読むと、前の節の curl -v の表示と同じ要求行とヘッダーが届いていました。行の終わりの \r\n（CR と LF の2文字）は、HTTP で決められた行の区切りで、\r\n だけの空行がヘッダーの終わりです。応答も同じ形で、状態行、ヘッダー、空行、本文の順に write で書き出し、close で接続を閉じました。

このプログラムのうち、応答の内容を決めているのは body を作る1行だけです。ほかの行はどのページを返すときも変わりません。実際の Web サーバーはほかにも次のことを受け持ちます。

複数の要求を同時に処理する。Puma はスレッド（1つのプログラムの中で並行して進む処理の流れ）を使います（第39章「スレッドと同時に進む処理」）。

POST などの本文のある要求で、content-length の長さだけ本文を読む。

1つの接続で続けて届く要求を、接続を閉じずに処理する（keep-alive）。

形式の誤った要求に、400 などのステータスコードで応答する。

Rails はこれらを自分では行いません。Puma から受け取った要求の内容をもとに、ステータスコード・ヘッダー・本文を作ることだけを受け持ちます。小さなサーバーで言えば、body を作る1行を、別のオブジェクトに任せる形です。Web サーバーとアプリケーションをこのように分けておくと、同じ Rails のアプリケーションを Puma 以外の Web サーバーでも動かせます。分けたことで、要求と応答の間に別の処理を挟むこともできるようになります。次の節でその書き方を見ます。

## 要求と応答の間に処理を挟む（wrap）

「HTTP の要求と応答」の節の応答には、x-request-id と x-runtime というヘッダーがありました。x-request-id は要求ごとに振った識別子、x-runtime は処理にかかった秒数です。この2つは、記事のページを作る ArticlesController ではなく、Rails がコントローラーの前後で実行する処理が付けたものです。ルートが無いため、コントローラーを通らずに 404 になった /nothing の応答にも付いています。

curl -si の出力（ヘッダーの一部を抜き出し、本文を省略）

このように、アプリケーションの本体を呼ぶ前と後に、決まった処理を入れたいことがあります。要求の記録、処理時間の計測、ログインしていない要求を断る処理などです。これらはどの要求にも必要なので、コントローラーごとに書くと同じコードが何か所にも並びます。また、上の /nothing のようにコントローラーまで届かない要求では、コントローラーに書いた処理は実行されません。

そこで、本体と同じ呼び出し方ができるオブジェクトを、本体の手前に置きます。本体が call(request) で呼べるなら、そのオブジェクトも call(request) で呼べるようにして、中で「前の処理、本体の call、後の処理」の順に実行します。呼ぶ側は本体の代わりにこのオブジェクトの call を呼ぶだけなので、呼ぶ側のコードを変えずに処理を足せます。Rack を使わない Ruby だけの例で確かめます。

wrap.rb

実行結果（Ruby 4.0.9）

app は lambda で、要求を表すハッシュ（キーと値の組を集めた Ruby のオブジェクト）を受け取り、[ステータスコード, 本文] の配列を返します。lambda は ->(引数) { 処理 } で作り、call で呼び出せる処理のまとまりです（第6章「Proc と lambda の違い」）。

Announce は new のときに内側の処理を受け取って @app（オブジェクトごとに値を持つインスタンス変数）に入れ、call の中で @app.call(request) の前と後に表示をします。status, body = ... は返ってきた配列の要素を前から順に2つの変数に入れる書き方（多重代入）です。wrapped は B を内側に持つ A で、B は app を内側に持ちます。

Announce も call(request) で呼べて、app と同じ形の配列を返します。そのため、呼ぶ側の wrapped.call(...) は、相手が app なのか Announce なのかを区別せずに呼べます。

表示の順を見ると、A の「→」、B の「→」、アプリ、B の「←」、A の「←」の順でした。外側の A が内側の B を呼び、B が app を呼ぶので、要求は外側から順に、応答は内側から順に処理されます（図 11-2）。Rails の x-request-id や x-runtime も、この形でコントローラーより外側に置かれた処理が付けています。アプリケーションの本体を内側に持ち、その前後で処理を行うオブジェクトをミドルウェア（middleware）と呼びます。

図 11-2 前後に処理を挟んだときの呼び出しの順wrap.rb の実行結果をもとにした模式図。

この例の request のハッシュと [ステータスコード, 本文] の配列は、この節のために決めた形です。Puma と Rails、それにいろいろな gem（インストールして使う Ruby のライブラリ）のミドルウェアを組み合わせるには、受け渡す値の形をすべての部品で同じにしておく必要があります。たとえば Puma がパスを :path というキーで渡しても、ミドルウェアが別の名前のキーでパスを読もうとすると、値を受け取れません。受け渡す値の形を決めたものが Rack です。

## Rack の取り決め（rack-contract）

ここまでの3つの節で、Web サーバーは HTTP の文字の並びを読み書きし、アプリケーションは要求の内容から応答の内容を作ることを見ました。 Puma と Rails の間では、要求は Ruby のハッシュ、応答は Ruby の配列として受け渡されます。 たとえば応答の [200, { "content-type" => "text/plain" }, ["Hello"]] は3要素の配列で、1つ目がステータスコード、2つ目のハッシュがヘッダー、3つ目の ["Hello"] が本文です。 本文を文字列の配列にしているのは、長い本文を部分に分けて順に渡せるようにするためです。 Puma はこの配列を受け取り、「HTTP の要求と応答」の節で見た形の文字の並びにして送ります。

Rack はこの受け渡しの仕様と、それに沿った部品をまとめた gem の両方を指します。Ruby の Web サーバーからアプリケーションを呼ぶ取り決めは次のとおりです。

Rack アプリケーションは call メソッドを持つオブジェクトです。call は引数を1つだけ受け取ります。この引数は env（environment） と呼ばれ、HTTP リクエストの内容を表すハッシュです。

call は、ステータス・ヘッダー・本文（body）の3要素からなる配列を返します。この配列は凍結（freeze）されていてはいけません。凍結は freeze メソッドでオブジェクトを変更できない状態にすることです。凍結した配列は、外側のミドルウェアが要素を置き換えようとすると例外になります（「ミドルウェアの形」の節で読む Rack::Head は、3番目の要素を置き換えます）。

call を持っていればよいので、lambda もそのまま Rack アプリケーションになります。次の config.ru（Web サーバーが起動時に読み込む、Rack アプリケーションを指定する Ruby のファイル）は、リクエストのメソッドとパスを返すだけのアプリケーションです。

config.ru

run は引数のオブジェクトを、Web サーバーが呼ぶ Rack アプリケーションとして登録するメソッドです。この lambda は env から REQUEST_METHOD・PATH_INFO・QUERY_STRING の3つの値を読み、ステータスコードの 200、content-type だけのヘッダー、文字列1つの配列の本文を返します。Web サーバーで動かした結果は「ミドルウェアの形」の節に載せます。

Rack アプリケーションは call を持つ Ruby のオブジェクトなので、Web サーバーを起動しなくても呼べます。同じ lambda に、手で作ったハッシュを env として渡しました。

call_app.rb

実行結果（Ruby 4.0.9）

1行目がステータスコード、2行目がヘッダーのハッシュです。3行目は、body の each で本文の文字列を1つずつ取り出して表示したものです。Puma がしていることも同じで、HTTP の要求から env のハッシュを作って call に渡し、戻り値の3要素を HTTP の応答の文字の並びにして送ります（次の図）。Rails の統合テスト（ActionDispatch::IntegrationTest。アプリケーション全体に要求を送って応答を確かめるテスト）が Web サーバーを起動せずに実行できるのも、env を作って call を呼べば応答の配列を受け取れるためです。

HTTP の文字の並びと、Rack で受け渡す値の対応模式図。env のキーは一部だけを載せた。content-length は本文の長さから Puma が付けたもの（「ミドルウェアの形」の節の実行結果）。

env には CGI（Web サーバーが別のプログラムを起動して要求の内容を渡すための、古くからある取り決め）の仕様に由来する大文字のキーと、Rack が定めた rack. で始まるキーが入ります。主なものを表にまとめます。

キー | 内容 | 例 |

REQUEST_METHOD | HTTP メソッド。空にはならない | "GET" |

SCRIPT_NAME | アプリケーションが配置されたパスの部分。パスの先頭（/）に置いた場合は空文字列 | "" |

PATH_INFO | SCRIPT_NAME より後ろのパス | "/articles/1" |

QUERY_STRING | ? より後ろの部分。空でもキーは必ずある | "page=2" |

SERVER_NAME・SERVER_PORT・SERVER_PROTOCOL | ホスト名、ポート、HTTP のバージョン | "HTTP/1.1" |

HTTP_* | リクエストヘッダー。名前を大文字にし、- を _ に変えて HTTP_ を付ける | HTTP_X_FORWARDED_FOR |

CONTENT_TYPE・CONTENT_LENGTH | 本文の種類と長さ。この2つは HTTP_ を付けない | "application/json" |

rack.url_scheme | http・https など（URL の先頭に書くスキーム）。Web サーバーが受けた接続に合わせる | "http" |

rack.input | リクエスト本文を読む IO（ファイルなどを読み書きする Ruby のクラス）のようなオブジェクト（任意） | POST の本文 |

rack.errors | エラー出力先 | |

コントローラーで使う request のメソッドは、この env から値を読みます。request.request_method は REQUEST_METHOD、request.path_info は PATH_INFO、request.query_string は QUERY_STRING の値を返します。リクエストヘッダーは、User-Agent なら HTTP_USER_AGENT、X-Forwarded-For なら HTTP_X_FORWARDED_FOR というキーで env に入ります。request.headers["User-Agent"] と書くと、Rails は名前をこのキーの形に直して env から値を取り出します。

env そのものは request.env で取り出せます。ロードバランサー（受けた要求を複数のサーバーに振り分ける仕組み）や Nginx（Puma の手前に置いて要求を中継する Web サーバー）が付けたはずのヘッダーが Rails まで届いているかを調べるときは、開発環境のコントローラーで request.env.select { |key, _| key.start_with?("HTTP_") } の結果を表示すると、届いたリクエストヘッダーを一覧できます。Cookie の値も含まれるので、本番環境のログには出力しません。

SCRIPT_NAME が空文字列でなくなるのは、routes.rb の mount で、別の Rack アプリケーションをあるパスの下に置いたときなどです。/status に置いたアプリケーションに /status/db/ping の要求が届くと、そのアプリケーションが受け取る env では SCRIPT_NAME が "/status"、PATH_INFO が "/db/ping" になります（第15章「Rack アプリのマウントと制約」）。

rack.url_scheme について、仕様は「最後の区間の接続に合わせる」としています。ブラウザーからロードバランサーまでが HTTPS（通信を暗号化した HTTP）で、その先の Puma までが HTTP の場合、ここには "http" が入ります。Rails がこれを HTTPS と扱うための設定は、第41章で説明します。

応答の3要素には、次の条件があります。

ステータスは 100 以上の整数です。

ヘッダーは凍結されていないハッシュです。キーは文字列で、大文字を含んではいけません。値は文字列か、文字列の配列です。rack. で始まるキーはサーバーとの連絡用で、クライアントには送られません。

body は each メソッドか call メソッドを持つオブジェクトです。Ruby では、あるメソッドを持つことを「そのメソッドに応答する（respond to）」と言います。each で文字列を順に渡す形を Enumerable Body、call にストリーム（書き込んだ順にクライアントへ送られる出力先）を渡して書き込ませる形を Streaming Body と呼びます。body が close メソッドを持つ場合、サーバーは送信後に必ず close を呼びます。

オブジェクトがあるメソッドを持つかどうかは、respond_to? で確かめられます。配列は each を持つので、["Hello"] は body の条件を満たします。文字列は each を持たないので、本文を "Hello" のまま返すと条件を満たしません。

respond_to? で確かめる（Ruby 4.0.9）

ヘッダーのハッシュが凍結されていると、外側のミドルウェアがヘッダーを書き足す行で FrozenError（凍結されたオブジェクトを変更しようとしたときの例外）になります。定数に入れて freeze したハッシュをそのまま返す書き方は、この条件に反します。自作のミドルウェアで 401 や 503 の応答の配列を自分で書くときは、本文を配列で包むこと、ヘッダー名を小文字で書くこと、ヘッダーのハッシュを凍結しないことの3つを確かめます。

Rack には、アプリケーションやミドルウェアが仕様を守っているかを実行時に検査する Rack::Lint があります。自作のミドルウェアをテストするときに使えます。使い方の例は「Rack 3 での変更点」の節にあります。

## Web サーバーとアプリケーションの分担（server-and-app）

「Web サーバーが受け持つこと」の節の小さなサーバーでは、要求を読み取る処理と、応答の内容を作る処理が1つのプログラムに入っていました。 Puma と Rails では、この2つが別のオブジェクトに分かれています。 Puma が Rails を呼ぶのは新たな HTTP の通信ではなく、同じ Ruby のプロセス（実行中のプログラム）の中でのメソッド呼び出しです。 Rails が返した3要素を Puma が HTTP の応答の形に直してソケットに書き込むので、Rails はソケットを直接扱いません。

Rack の仕様があるため、Web サーバーとアプリケーションは互いの実装を知らずに組み合わせられます。Puma は、呼ぶ相手が Rails なのか、この章で書いた lambda なのかを区別しません。どちらも call(env) を呼べば3要素の配列を返すからです。

Puma の側は、ソケット（「Web サーバーが受け持つこと」の節で accept が返したもの）から HTTP リクエストを読んで解析し、env を作って app.call(env) を呼び、返ってきた配列を HTTP の応答として書き出します。Rails の側は、env を受け取って3要素の配列を返すことだけを担当します。

図 11-3 Puma と Rack アプリケーションの分担模式図。HTTP の解析と書き出しは Puma が行い、Rails は Ruby のオブジェクトだけを扱う。

Puma のソースでは、アプリケーションを呼ぶ部分は次のようになっています。Puma が call(env) を呼び、戻り値を3つの変数で受け取っていることを確かめるために読みます。見るのは先頭の begin の次の3行です。

puma/lib/puma/response.rb（77〜97行目）

@app が Rack アプリケーションです。この呼び出しの後で、Puma は応答の書き出しに進みます。アプリケーションが例外を投げた場合は、Puma が 500 の応答を作ります（同じファイルの 103〜107 行目）。

status, headers, app_body = ... do @app.call(env) end：call が返した配列を、多重代入で3つの変数に分けています。@thread_pool.with_force_shutdown do ... end は、Puma を強制的に止めるときに、ブロックの中の処理を例外で中断できるようにする Puma のメソッドです。ブロックの値をそのまま返すので、アプリケーションの呼び出し方は変わりません。

res_body = app_body：body を別の変数にも入れています。Puma は応答を送り終えた後で app_body.close if app_body.respond_to? :close を実行します（同じファイルの 111 行目）。「Rack の取り決め」の節の「サーバーは送信後に必ず close を呼ぶ」に当たる行です。

return :async if client.hijacked と if status == -1：アプリケーションが応答を配列で返さず、後から自分で送る場合の分岐です。コントローラーのアクションが返す通常の応答では、どちらにも入りません。

Puma が作る 500 の応答は、Rails のエラーページとは別のものです。Puma には lowlevel_error_handler という設定があり、アプリケーションから例外を受け取ったときの応答を作る処理を指定できます。これを設定していなければ、production 環境では本文が空になり、development と test の環境では「Puma caught this error:」で始まる本文になります（lib/puma/server.rb の 598〜615 行目）。Rails は内側で起きた例外をミドルウェアでエラーの応答に変えるので（後の「Rails のミドルウェアスタック」の節）、Puma の 500 が返るのは、主にそのミドルウェアより外側で例外が起きたときです。本文が空の 500 が返ったときは、Rails のログだけでなく Puma の出力も確かめます。

@app に入るオブジェクトは、起動時に config.ru を Rack::Builder.parse_file で読み込んで実行し、作られます。Rack::Builder は config.ru に書いた use と run を読み取り、1つの Rack アプリケーションにまとめる Rack のクラスです。Rails が生成する config.ru は次の内容です。

config.ru（rails new で生成）

config/environment.rb を読み込むとアプリケーションの初期化が終わり（第13章）、run で Rails.application を Rack アプリケーションとして登録します。つまり Puma の @app.call(env) は、Rails.application.call(env) を呼んでいます。最後の行の load_server は、サーバーとして起動するときだけ必要な処理を実行する呼び出しで、要求の受け渡しには関係しません（第13章「Finisher と一括読み込み」）。

## ミドルウェアの形（middleware）

「要求と応答の間に処理を挟む」の節の Announce を Rack の取り決めに合わせて書き直すと、次の Timing の形になります。 違いは、受け取る値が Rack の env になることと、返す配列がヘッダーを含む3要素になることです。 Timing は内側を呼ぶ前と後で時計の値を読み、その差を経過時間としてヘッダーに書き込みます。

ミドルウェア（middleware）は、別の Rack アプリケーションを内側に持ち、そのアプリケーションの前後で処理を行う Rack アプリケーションです。initialize で内側のアプリケーションを受け取り、call の中で内側の call を呼びます。

config.ru

Process.clock_gettime(Process::CLOCK_MONOTONIC) は時計の値を秒で返すメソッドで、2回呼んだ値の差が経過時間になります。経過時間をミリ秒に直して x-elapsed-ms ヘッダーに入れるのは、内側から配列が返ってきた後です。

config.ru のあるディレクトリで puma コマンドを実行すると、Puma はこのファイルを読み込み、既定の 9292 番ポートで要求を待ちます。Puma 8.0.2 で起動してリクエストを送ると、次の応答が返りました。

x-elapsed-ms は Timing が追加したヘッダー、content-length は Puma が本文の長さから付けたヘッダーです。use と run は Rack::Builder のメソッドです。use Timing と書くと、Rack::Builder は run に渡した lambda を引数にして Timing.new を呼び、作った Timing のオブジェクトを Puma が呼ぶ Rack アプリケーションにします。

図 11-4 ミドルウェアを1つ挟んだときの呼び出し順図 11-3 の Rails.application の位置に、Timing とアプリ本体が入った状態。

図 11-4 のように、@app.call(env) より前に書いた処理はリクエストが内側へ進むときに、後に書いた処理は応答が外側へ戻るときに実行されます。ミドルウェアが何段も重なると、リクエストは外側から順に、応答は内側から順に処理されます。

内側を呼ばずに自分で配列を返すこともできます。認証に失敗したら 401 を返す、メンテナンス中なら 503 を返す、といった処理はこの形で書きます。その場合、内側のミドルウェアとアプリケーションは実行されません。

次の Maintenance は、tmp/maintenance.txt というファイルがある間、すべての要求に 503 を返すミドルウェアです。「Rack の取り決め」の節と同じように、Web サーバーを使わず、手で作った env を渡して呼びました。

maintenance.rb

実行結果（Ruby 4.0.9）

1回目はファイルが無いので @app.call(env) まで進み、「アプリ本体が呼ばれた」の表示と 200 の配列が出ています。2回目は return で 503 の配列を返したので、「アプリ本体が呼ばれた」は表示されていません。Rails に当てはめると、内側を呼ばずに返すミドルウェアより内側にあるログの出力、ルーティング、コントローラーは、その要求では実行されません。「コントローラーに書いた処理が実行されず、ログにも出ない」という場合は、外側のミドルウェアが応答を返していないかを確かめます。

注意

Rack 3（Rack の 3.0 以降のバージョン）の仕様では、ミドルウェアが body の each を直接呼ぶことを禁じています。本文を加工したい場合は、each を持つ新しい body を作って返します。新しい body の each は Web サーバーから呼ばれたときに元の body の each を呼び、受け取った文字列を加工して渡します。また、元の body を新しい body に置き換える場合も、元の body の close が呼ばれるようにする必要があります。Rack には、close のときに処理を追加するための Rack::BodyProxy があり、Rails の応答の body もこのクラスで包まれています。

この注意が関係するのは、応答の本文を読んだり置き換えたりするミドルウェアを書くときと、レビューするときです。ヘッダーを足すだけの Timing や、内側を呼ばずに返す Maintenance には関係しません。決まりの理由は次の2つです。

body が each を持つとは限りません。Streaming Body は call しか持たないので、ミドルウェアが body.each を呼ぶと NoMethodError になります。each を持つ body でも、仕様は each を呼ぶ回数を1回だけと決めています。ミドルウェアが先に呼ぶと、Web サーバーが本文を送るための呼び出しが2回目になります。

close のときに後片付けをするミドルウェアがあります。たとえば Rack::TempfileReaper は、ファイルのアップロードで作られた一時ファイルを消す処理を、Rack::BodyProxy を使って body の close のときに実行します。外側のミドルウェアが元の body を捨てて新しい body を返し、元の body の close を呼ばなければ、この処理は実行されません。

body を置き換える正しい書き方の例として、Rails の既定のスタックにも入っている Rack::Head を読みます。HEAD（ヘッダーだけを求める HTTP のメソッド）の要求で、本文を空にするミドルウェアです。

rack/lib/rack/head.rb（14〜23行目）

_, _, body = response = @app.call(env)：内側が返した配列の全体を response に、3番目の要素を body に入れています。_ は使わない値を受け取るときに慣習で使う変数名です。

env[REQUEST_METHOD] == HEAD：REQUEST_METHOD と HEAD は Rack が定義した定数で、値は文字列の "REQUEST_METHOD" と "HEAD" です。

body.close if body.respond_to?(:close)：元の body が close を持っていれば、捨てる前に呼んでいます。

response[2] = []：配列の3番目の要素を空の配列に置き換えています。ステータスコードとヘッダーは内側が返したままなので、HEAD の応答は GET と同じヘッダーで、本文だけが無くなります。

## Rails のミドルウェアスタック（rails-stack）

「要求と応答の間に処理を挟む」の節で、A が B を、B がアプリを呼ぶと、要求は外側から、応答は内側から順に処理されることを見ました。 Rails はこの形でミドルウェアを20個以上重ねています。重ねたミドルウェアの並びをミドルウェアスタックと呼びます。 入るミドルウェアは環境によって変わります。Rails には開発中に使う development、テストを実行するときの test、本番で動かす production の3つの環境があり、環境ごとに設定が違います（第13章「環境ごとの設定」）。

例外を HTTP のエラー応答に変えるミドルウェアは、内側の処理の呼び出しを begin と rescue（起きた例外を捕捉して処理する Ruby の構文）の間に書きます。 このミドルウェアが捕捉できるのは、自分より内側で起きた例外だけです。 静的ファイル（public ディレクトリにある、そのまま返すファイル）を返せたときは、内側を呼ばずにその場で応答を返すミドルウェアもあります。 この場合、それより内側のミドルウェアはその要求を受け取りません。 そのため、あるミドルウェアが例外を捕捉できるかどうかや、要求を受け取るかどうかは、並びの中の位置で決まります。

Rails の多くの機能は、ルーティング（要求のメソッドとパスから、どのコントローラーのどのアクションを呼ぶかを決める処理）より手前のミドルウェアとして実装されています。並び順は bin/rails middleware で確認できます。次は、Rails 8.1.4.1 で新規作成したアプリケーションを production 環境で実行した結果です。

上にあるものほど外側にあり、リクエストを先に受け取ります。最後の run の行には、ミドルウェアを通ったリクエストを最後に受け取るアプリケーション（ここではエンドポイントと呼びます）を指定します。これは、ルーティングを行う RouteSet のインスタンスです。役割ごとにまとめると図 11-5 のようになります。各ミドルウェアの説明は Rails ガイドにもあります。

図 11-5 Rails のミドルウェアスタック（production）Rails 8.1.4.1 の新規アプリケーションを production 環境で実行した結果を、役割ごとにまとめた図。役割の分け方は本書によるもの。

一覧の use と run は、config.ru の use と run と同じ意味です。22個のうち、業務での調査や設定に関係するものを、何をするか、どの場面で関係するかと合わせて表にまとめます。表に無いものの働きは、図 11-5 の「主な働き」の列に書いたとおりです。

ミドルウェア | すること | 業務で関係する場面 |

AssumeSSL・SSL | AssumeSSL は要求を HTTPS で届いたものとして扱う。SSL は HTTP で届いた要求を HTTPS の URL へリダイレクトし、Cookie に secure 属性（HTTPS の要求でだけ送らせる指定）を付け、strict-transport-security ヘッダー（以後は HTTPS で接続するようブラウザーに求めるヘッダー）を付ける | ロードバランサーの後ろでリダイレクトが繰り返されるとき、ヘルスチェックがリダイレクトで失敗するとき（第41章「TLS の終端と force_ssl のリダイレクトの繰り返し」、第41章「ヘルスチェック（/up）」） |

Static | GET と HEAD の要求で、パスに当たるファイルが public/ にあれば、内側を呼ばずにそのファイルを返す | public/ に置いたファイルは、ルーティングもコントローラーも通らない。before_action に書いたログインの確認は実行されず、Rails のログにも出ない（第40章「静的ファイルとアセット」） |

Executor | 要求の処理の前の準備と、終わった後の片付け（要求の間だけ使う Current の値の消去、データベース接続の返却など）を実行する | 要求が終わるたびに何が片付けられるかを調べるとき（第14章「Executor の役割」、第39章「Executor とスレッド安全性」） |

Rack::Runtime | このミドルウェアより内側の処理にかかった秒数を x-runtime ヘッダーに入れる | curl やブラウザーの開発者ツールで、Rails の中でかかった時間を見るとき（第34章「応答時間とログの Completed の行」） |

Rack::MethodOverride | POST の要求に _method というパラメーターがあれば、env の REQUEST_METHOD をその値に書き換える | HTML のフォームは GET と POST しか送れない。form_with は PATCH や DELETE のフォームに hidden の _method を入れて POST で送り、このミドルウェアが書き換えるので、ルーティングは PATCH・DELETE として扱う |

RequestId | 要求ごとの ID を決めて x-request-id ヘッダーに入れる。X-Request-Id ヘッダーの付いた要求では、その値を使う | 1つの要求のログを集めるとき。config.log_tags = [:request_id] を設定すると、ログの各行にこの ID が付く（第41章「X-Request-Id でログを突き合わせる」） |

RemoteIp | request.remote_ip が返すクライアントの IP アドレスを、X-Forwarded-For などのヘッダーから求める | ロードバランサーの後ろで、ログや request.remote_ip の IP アドレスが期待と違うとき（第41章「クライアントの IP」） |

SilenceRequest・Logger | Logger はログに Started GET "/articles/1" for 127.0.0.1 at … の行を書く。SilenceRequest は /up の要求の間、エラーより低いレベルのログを出さない | ログに Started の行が無い要求は、Logger より外側のミドルウェアが応答を返したか、Rails まで届いていない |

ShowExceptions・DebugExceptions | DebugExceptions は内側で起きた例外をログに書き、development ではデバッグ用のエラーページを返す。ShowExceptions は例外を public/500.html などのエラーの応答に変える | 500 や 404 のページがどこで作られたかを調べるとき（第16章「例外がエラー応答になるまで」） |

Cookies・CookieStore・Flash | コントローラーの cookies・session・flash の値を、要求の cookie ヘッダーから読み、応答の set-cookie ヘッダーに書く | ログインの状態が保たれないとき（第16章「Cookie とセッション」） |

Rack::ConditionalGet・Rack::ETag | ETag は本文から計算した値を etag ヘッダーに入れる。ConditionalGet は、要求の If-None-Match ヘッダーの値が etag と一致すれば、応答を本文の無い 304（ブラウザーが前に受け取った本文をそのまま使えることを表す）に変える | ブラウザーの開発者ツールに 304 が並ぶ理由を説明するとき（第34章「HTTP キャッシュ」） |

Rack::TempfileReaper | ファイルのアップロードで作られた一時ファイルを、応答を送り終えた後で消す | 本文を置き換えるミドルウェアを自作するとき（「ミドルウェアの形」の節の close の注意） |

この節の初めに書いた、要求を受け取る範囲と例外を捕捉できる範囲の性質を、この並びに当てはめると次のようになります。

SSL が HTTPS へのリダイレクトを返した要求と、Static が public/ のファイルを返した要求は、Logger まで届きません。そのため、ログに Started の行が出ません。

例外をエラーの応答に変えるのは ShowExceptions です。ShowExceptions より外側のミドルウェアで起きた例外は Puma まで届き、Puma が 500 の応答を作ります（「Web サーバーとアプリケーションの分担」の節）。

次の図は、production の並びを縮めて、内側を呼ばずに応答を返した要求（①②）と、例外が起きた要求（③④）が、どこまで進み、どこで応答になるかを描いたものです。左側が上の箇条書きの1つ目、右側が2つ目に当たります。

内側を呼ばずに返す応答と、例外の行き先production の並びをもとにした模式図。上ほど外側で、省略した段は破線の箱にまとめた。強調色の矢印は例外が伝わる経路。④ の本文が空になるのは、Puma の lowlevel_error_handler を設定していない場合。

「HTTP の要求と応答」の節で見た応答のヘッダーも、この並びのミドルウェアが付けています。x-request-id は RequestId、x-runtime は Rack::Runtime、etag は Rack::ETag が付けたものです。server-timing は、後で見る development 環境だけの ServerTiming が付けています。応答の各ヘッダーをどこが付けたかは、第44章「応答のヘッダー」でまとめて確かめます。

この並びは、railties（Rails の起動と設定を受け持つ gem）の DefaultMiddlewareStack が、設定値を見ながら組み立てています。どの設定がどのミドルウェアを入れるかを確かめるため、前半を引用します。

railties/lib/rails/application/default_middleware_stack.rb（14〜35行目）

ActionDispatch::MiddlewareStack.new do |middleware| ... end：空のスタックを作り、ブロックの中で middleware.use を呼ぶたびに、ミドルウェアを末尾に1つ足します。

middleware.use クラス, 引数：2つ目からの引数は、後でそのクラスを new するときに渡す値です。Rack::Sendfile には config.action_dispatch.x_sendfile_header の値が渡ります。**config.host_authorization のように引数の前にアスタリスクを2つ付けるのは、ハッシュの中身をキーワード引数として渡す書き方です。

::ActionDispatch::SSL の先頭の ::：名前空間の一番外側から定数を探す書き方です。

unless Array(config.hosts).empty?：config.hosts が空でないときだけ HostAuthorization を足します。Array(...) は値が nil でも配列に直すメソッドです。

use を呼んだ順がそのまま並び順になり、多くのミドルウェアは if で設定値を確かめてから追加されます。新規アプリケーションの config/environments/production.rb には config.assume_ssl = true、config.force_ssl = true、config.silence_healthcheck_path = "/up" が書かれているので、AssumeSSL・SSL・SilenceRequest が入ります。

AssumeSSL が必要になるのは、ロードバランサーがブラウザーからの HTTPS の通信を受けて暗号を解き、Puma へは HTTP で送る構成です。HTTPS の暗号化に使う TLS の通信をこのように途中で終えることを、TLS の終端と呼びます。この構成では Puma が受ける接続は HTTP なので、env の rack.url_scheme には "http" が入ります（「Rack の取り決め」の節）。AssumeSSL は env の HTTPS や rack.url_scheme を書き換えて、この要求を HTTPS のリクエストとして扱わせます。

引用の続き（同じメソッドの 37〜108 行目）も同じ形です。設定値とミドルウェアの対応を表にまとめます。bin/rails middleware の結果が期待と違うときは、config/environments/ のファイルでこの設定値を確かめます。たとえば production の一覧に SSL が無ければ、config.force_ssl が true になっていません。

設定 | 入るミドルウェア |

config.hosts が空でない | HostAuthorization |

config.assume_ssl | AssumeSSL |

config.force_ssl | SSL |

config.public_file_server.enabled | Static |

config.server_timing | ServerTiming |

config.silence_healthcheck_path | SilenceRequest |

config.consider_all_requests_local | ActionableExceptions |

config.enable_reloading | Reloader |

config.session_store | セッションのミドルウェア（既定は CookieStore） |

config.api_only が true | MethodOverride・Cookies・セッション・Flash・ContentSecurityPolicy・TempfileReaper を入れない |

development 環境では、同じアプリケーションでも次の違いがありました。

先頭に ActionDispatch::HostAuthorization が入る。development では config.hosts の既定値に .localhost・.test とすべての IP アドレスが入っており、空ではないため。

ActionDispatch::Reloader（コードの再読み込み。第14章）、ActionDispatch::ActionableExceptions（エラーページのボタンから、未実行のマイグレーションの実行などの操作を受け付ける）、ActiveRecord::Migration::CheckPending（未実行のマイグレーションの検出。マイグレーションは、データベースのテーブルを変更する手順を書いたファイル）、ActionDispatch::ServerTiming（処理時間の内訳を server-timing ヘッダーに入れる。第34章「1リクエストの処理時間の内訳」）が入る。

アセット（CSS・JavaScript・画像などのファイル）配信の Propshaft::Server と、そのログを抑える Propshaft::QuietAssets が入る。

ActiveSupport::Cache::Strategy::LocalCache::Middleware が入る。キャッシュストアは一度作った値を保存して使い回すための保存先で、development では memory_store を使う。このキャッシュストアは LocalCache を持つ。LocalCache は1つの要求の処理の間、キャッシュから読んだ値をメモリーに持ち、同じキーの読み出しを繰り返さないようにする仕組み。キャッシュストアが LocalCache を持つ場合、Bootstrap（Rails が起動の最初に実行する初期化処理のまとまり。第13章「初期化処理の登録と並べ替え」）の初期化処理がこのミドルウェアを加える。

AssumeSSL・SSL・SilenceRequest は入らない。エンドポイントは Rails::Engine::LazyRouteSet（routes.rb を最初に必要になったときに読み込む RouteSet のサブクラス）になる。

本書の各章とは次のように対応します。

Executor・Reloader：第14章

エンドポイントの RouteSet：第15章

ShowExceptions・DebugExceptions・Cookies・CookieStore・Flash：第16章

SSL・HostAuthorization・ContentSecurityPolicy：第33章

ConditionalGet・ETag：第34章

Sendfile・Static：第40章

AssumeSSL・RequestId・RemoteIp・SilenceRequest：第41章

## スタックの組み立てと Rails.application.call（build）

A・B・アプリを組み合わせるときは、まずアプリを作り、それを B に渡し、その B を A に渡します。 外側のオブジェクトを new するときに、内側のオブジェクトを引数として渡す必要があるからです。 wrap.rb の Announce.new("A", Announce.new("B", app)) でも、内側の B を先に作ってから A に渡していました。 完成した一番外側の A だけを Web サーバーに渡せば、A.call から全体を実行できます。 Rails でも同じで、bin/rails middleware の一覧は外側から順に並んでいますが、オブジェクトは内側から順に作ります。

Ruby の inject は配列の要素を前から順に取り出し、前の回の結果と合わせて1つの値にまとめるメソッドです。[1, 2, 3].inject(0) { |sum, x| sum + x } は、0+1、1+2、3+3 と計算して 6 を返します。 後で見る build はこの inject を使って、ミドルウェアを内側から1つずつ new して重ねます。

Rails.application.call は、要求のたびにミドルウェアを作り直す処理ではありません。組み立て済みの一番外側のミドルウェアの call に、要求を渡す呼び出しです。 最後のルーティングも同じ call の取り決めでつながっているので、Puma から見た呼び出し方を変えずに、間にミドルウェアを足せます。

Rails.application.call(env) の実装は、Rails::Engine にあります。Rails::Application は Rails::Engine を継承したクラスなので、Engine に定義された call がアプリケーションの call になります（Engine は 第13章 で扱います）。要求のたびに呼ばれる call と、スタックを組み立てる app の2つのメソッドを読み、組み立てが要求のたびではなく1回だけであることを確かめます。

railties/lib/rails/engine.rb（514〜535行目）

call は要求のたびに呼ばれます。env から ActionDispatch::Request のオブジェクトを作り（このとき req.routes などを設定します）、app が返すオブジェクトの call に env を渡します。

app は組み立てたスタックの一番外側のミドルウェアを返すメソッドです。組み立ては最初に呼ばれたときだけ行い、結果を @app に保存します。組み立ての手順は既定のスタック（前節の build_stack）にアプリケーションの設定（config.middleware）を適用し、エンドポイントを渡して build する、というものです。

@app_build_lock による排他（同時に1つのスレッドだけが実行できるようにすること）は、複数のスレッドが同時に組み立てを始めないためのものです。スレッドは1つのプログラムの中で並行して進む処理の流れで、Puma は複数のスレッドで要求を処理します。ただし、この app は初期化の最後の段階（Finisher の build_middleware_stack という初期化処理。第13章「Finisher と一括読み込み」）で一度呼ばれます。そのため、最初の要求が届く時点で組み立ては終わっています。

書き方を行ごとに補います。下の call から読みます。

req = build_request env と app.call req.env：メソッド呼び出しの括弧を省略した書き方で、build_request(env)、app.call(req.env) と同じです。req はコントローラーの request と同じ ActionDispatch::Request クラスのオブジェクトです。

@app || @app_build_lock.synchronize { ... }：@app に値があればそれを返し、nil のときだけ || の右側を実行します。

@app ||= begin ... end：begin から end までを実行し、最後の式の値を @app に入れます。2回目からは保存した @app を返すだけなので、組み立ては1回だけです。

begin の中の3行：1行目の default_middleware_stack は、前節の build_stack が作った既定のスタックを返します。2行目の build_middleware は設定ファイルに書いた config.middleware の変更を返し、merge_into(stack) がその変更を既定のスタックに適用します（次の節）。3行目の build(endpoint) が、並びから入れ子のオブジェクトを作ります。

self.class.endpoint || routes：エンドポイントを別に登録していなければ routes を返します。routes は config/routes.rb の定義を持つ RouteSet です。

組み立ての本体は ActionDispatch::MiddlewareStack の build です。一覧の並びから、wrap.rb の Announce.new("A", Announce.new("B", app)) と同じ入れ子をどう作るかを読みます。

actionpack/lib/action_dispatch/middleware/stack.rb（166〜175行目）

middlewares は use で登録した順の配列で、各要素の build(a) は klass.new(a, *args, &block) を実行します（同じファイルの 43〜45 行目）。配列を逆順にしてから inject するので、最も内側（エンドポイントの直前）のミドルウェアから順にインスタンスが作られ、作ったインスタンスが1つ外側のミドルウェアの new に渡されます。最後に作られる、一番外側のインスタンスが戻り値です。

instrumenting = ...：ミドルウェアごとの実行時間の計測結果を受け取る処理が登録されているか（購読されているか）を調べています。通常は false で、else の e.build(a) が実行されます（後の補足）。

middlewares.freeze.reverse：freeze で配列を以後変更できないようにし、reverse で逆順に並べた新しい配列を作ります。

inject(app || block) do |a, e| ... end：a の最初の値は引数の app、つまりエンドポイントです。e は逆順にした配列の要素で、use で登録したクラスと引数を持つオブジェクトです。ブロックの値が、次の回の a になります。

klass.new(a, *args, &block)：*args は use に渡した2つ目からの引数を、&block は use に渡したブロックを、そのまま new に渡す書き方です。config.middleware.use Foo, "x" と書くと Foo.new(内側のアプリケーション, "x") が実行されます。ミドルウェアの initialize の第1引数が必ず内側のアプリケーションになるのは、この行のためです。

図 11-6 は、ミドルウェアが SSL・Logger・ETag の3つの場合に、a と e がどう変わるかを示しています。1回目は a が routes、e が ETag で、ETag.new(routes) を作ります。2回目は a がその ETag のインスタンス、e が Logger です。3回目に作った SSL のインスタンスが build の戻り値になり、Rails.application.app が返すオブジェクトになります。

図 11-6 reverse と inject による組み立て模式図。ミドルウェアを3つに減らして描いている。実際の production 環境では、外側から AssumeSSL、SSL、Rack::Sendfile … と続く。

組み立てた結果を確かめるため、development 環境で Rails.application.app から @app を順にたどるスクリプトを実行しました。

instance_variable_get(:@app) はオブジェクトのインスタンス変数を外から読むメソッドです。ミドルウェアは内側を @app に持つので、@app が nil になるまで繰り返すと、外側から順にクラス名が並びます。bin/rails middleware が表示するのは設定上の並びで、このスクリプトが表示するのは実際に作られたオブジェクトの並びです。

bin/rails middleware（development）には27個のミドルウェアが表示されるので、エンドポイントを加えると28個になるはずですが、たどれたのは27個でした。抜けていたのは ActionDispatch::Flash です。Flash はクラスですが、self.new が内側のアプリケーションをそのまま返すように定義されています。

actionpack/lib/action_dispatch/middleware/flash.rb（312行目）

new が受け取った内側のアプリケーションをそのまま返すので、build の inject では Flash の段が消えます。Flash の機能はリクエストのオブジェクトから必要になったときに読み込まれます。一覧に表示されることと、呼び出しの連鎖に入ることは別だという例です。

補足

process_middleware.action_dispatch というイベントを購読しているときは、build が各ミドルウェアを InstrumentationProxy で包み、ミドルウェアごとの実行時間を ActiveSupport::Notifications（処理の開始と終了をイベントとして通知する仕組み。第34章「ActiveSupport::Notifications」）で計測できるようにします（stack.rb の 52〜70 行目）。購読していなければ包まないので、通常の実行では余分な処理は入りません。

デモのアプリケーションに GET /articles/1 を送り、Rails.application.call(env) の戻り値を調べると、ステータスは 200、ヘッダーは Rack::Headers（Rack が用意した、ヘッダー用のハッシュのクラス。「Rack 3 での変更点」の節）、body は Rack::BodyProxy のインスタンスでした。env には、ルーティングが設定した action_dispatch.request.path_parameters（値は {controller: "articles", action: "show", id: "1"}）が追加されていました。ルーティングが env に何を書き込むかは第15章で説明します。

## スタックの変更（customize）

既定のスタックを変更するのは、自作のミドルウェアを足すときと、ミドルウェアを含む gem の導入手順が位置を指定しているときです。たとえば rails new --api が作る config/initializers/cors.rb には、rack-cors という gem のミドルウェアを先頭に足す行が、コメントの形で入っています。rack-cors はほかのドメインのページで動く JavaScript からこの API を呼べるように、許可を表すヘッダーを応答に付ける gem です。

config/initializers/cors.rb（rails new --api で生成。先頭のコメントを省略）

insert_before 0, Rack::Cors は、並びの0番目（先頭）の前に Rack::Cors を足すという意味です。do ... end のブロックは、Rack::Cors を new するときに渡されます。このような行を読み書きするために、config.middleware のメソッドと、変更が適用される時点を見ていきます。

アプリケーションのミドルウェアは、config/application.rb や config/environments/*.rb、config/initializers/*.rb の中で config.middleware を使って変更します。

メソッド | 働き |

use(klass, *args) | 末尾（エンドポイントの直前）に追加する |

insert_before(既存, klass, *args) | 既存のミドルウェアの直前（外側）に追加する。insert は同じ意味 |

insert_after(既存, klass, *args) | 既存のミドルウェアの直後（内側）に追加する |

unshift(klass, *args) | 先頭（一番外側）に追加する |

swap(既存, klass, *args) | 既存のミドルウェアを置き換える |

move_before(基準, 対象)・move_after(基準, 対象) | 対象を基準の直前・直後へ移す |

delete(klass) | 取り除く。delete! は見つからないと例外を投げる |

「既存」と「基準」には、ミドルウェアのクラスのほかに、cors.rb の 0 のような並びの番号も書けます。足す位置は、「Rails のミドルウェアスタック」の節で見た並びの性質から決めます。use で末尾に足したミドルウェアは ShowExceptions より内側に入るので、そこで起きた例外は Rails のエラーページになります。unshift や insert_before 0 で先頭に足したミドルウェアは、public/ のファイルへの要求を含むすべての要求を受け取りますが、そこで起きた例外は ShowExceptions の外側なので、Puma が 500 の応答を作ります。

config.middleware は MiddlewareStack そのものではなく、MiddlewareStackProxy というオブジェクトです。設定ファイルが読み込まれる時点では、既定のスタックはまだ組み立てられていません（組み立てるのは前の節の Engine#app です）。MiddlewareStackProxy は、呼ばれた操作を lambda にして配列にためておくだけで、その場ではスタックを変更しません。

railties/lib/rails/configuration.rb（52〜94行目、一部省略）

def insert_before(...)：引数の (...) は、受け取った引数とブロックをすべて、そのまま別のメソッドに渡すための書き方です。中の middleware.insert_before(...) に同じ引数が渡ります。

-> middleware { ... }：引数を1つ受け取る lambda で、->(middleware) { ... } と同じです。作った時点では中の処理は実行されません。@operations << ... で、配列の末尾に足されるだけです。

alias :insert :insert_before：insert という名前でも同じメソッドを呼べるようにしています。

merge_into(other)：other は既定のスタック（MiddlewareStack）です。@operations + @delete_operations で2つの配列をつなぎ、operation.call(other) で lambda を順に実行します。ここで初めて、MiddlewareStack の insert_before や delete が呼ばれます。

ためた lambda は前節の Engine#app の build_middleware.merge_into(stack) で既定のスタックに順に適用されます。第6章で見た「lambda を保存して後で呼ぶ」使い方です。この実装から、次の2点が分かります。

設定ファイルを読み込む時点では既定のスタックがまだ無くても、既定のミドルウェアを基準に insert_before などを書ける。

適用の順は、追加系（@operations）が全部終わってから削除・移動系（@delete_operations）になる。書いた順ではない。

2点目を確かめるため、デモのアプリケーションに次の初期化ファイル（config/initializers に置く、起動時に1回実行されるファイル。第13章「環境ごとの設定」）を置きました。

config/initializers/middleware.rb（検証用）

bin/rails middleware の結果では、Timing は Rails::Rack::Logger の直前に入りましたが、Rack::Runtime は一覧から消えていました。use で追加した Rack::Runtime も、後から適用された delete で取り除かれたためです（MiddlewareStack の delete は、同じクラスのものをすべて取り除きます）。

1行目の require は、lib/middleware/timing.rb に置いた「ミドルウェアの形」の節の Timing を読み込んでいます。require の後の3行が適用された順は、insert_before、use（3つ目に書いた行）、delete（2つ目に書いた行）です。既定のミドルウェアを別の位置へ移したいときに delete と use を並べて書くと、この例のように両方が消えます。位置を移すときは move_before・move_after を、別のクラスに替えるときは swap を使います。設定を書いた後は、bin/rails middleware で並びを確かめます。

次の図は、検証用の3行を、左に書いた順、中央に merge_into が適用した順で並べたものです。2番目に書いた delete は @delete_operations に入るので、3番目に書いた use より後に適用されます。

config.middleware の操作を書いた順と適用する順検証用の初期化ファイルから、require を除いた3行をもとにした図。Rails::Rack::Logger を Logger と略した。強調色の矢印と枠は、書いた順より後に適用される delete。

注意

自作のミドルウェアを lib/middleware/ に置く場合、Rails ガイドは config.autoload_lib(ignore: %w[assets tasks middleware]) のようにオートロードの対象から外すことを勧めています。外さないと、Zeitwerk（ファイルの場所からクラス名を決めて、自動で読み込む gem）は lib/middleware/timing.rb に Middleware::Timing が定義されていると期待するため、production 環境の一括読み込み（起動時にアプリケーションのファイルをまとめて読み込む処理）で食い違いが起きます（第14章）。また、ミドルウェアのスタックは起動時に一度だけ組み立てられ、開発環境でも再読み込みの対象になりません。変更したらサーバーを再起動します。

## Rack 3 での変更点（rack3）

Rack 3.0（2022年9月）と 3.1（2024年6月）で、仕様にいくつかの非互換な変更が入りました。非互換な変更とは、前のバージョンに合わせて書いたコードがそのままでは動かなくなることがある変更です。Rails のコードを読むときや、古いミドルウェアを使い続けるときに関係するものを表にまとめます。自分のアプリケーションがどちらの Rack で動いているかは、Gemfile.lock の rack の行か、bin/rails console で Rack::RELEASE を表示すると分かります。

項目 | Rack 2 まで | Rack 3 以降 |

応答ヘッダーの名前 | 大文字小文字は自由（Content-Type） | 小文字のみ（content-type）。Rack::Headers が追加された |

複数の値を持つヘッダー | 改行で区切った1つの文字列 | 文字列の配列 |

body | each に応答するもの | call に応答する Streaming Body も可。ミドルウェアは body の each を直接呼ばない |

rack.input | 必須で、巻き戻し（rewind）できること | 巻き戻しは不要（3.0）、キー自体が任意（3.1） |

rack.version・rack.multithread など | 必須 | 必須ではなくなった |

rackup コマンドと Rack::Server | rack gem に含まれる | rackup gem に分離 |

表の語を補います。複数の値を持つヘッダーの例は set-cookie です。Cookie を2つ返すとき、Rack 3 ではヘッダーの値を ["a=1", "b=2"] のような文字列の配列にします。rack.input の巻き戻し（rewind）は、一度読んだリクエスト本文を、もう一度先頭から読めるようにする操作です。rackup は config.ru を読み込んで Web サーバーを起動するコマンドです。

大文字を含むヘッダー名は、Rack::Lint で検査すると例外になります。次の例の Rack::MockRequest は、Web サーバーを起動せずに Rack アプリケーションへ要求を送るための Rack のクラスです。Rack::Lint.new(bad) で bad を検査用のミドルウェアで包み、get("/") で GET の要求を1回送っています。

Rails 8.1.4.1 の actionpack（Rails のうち、ルーティング・コントローラー・ミドルウェアを受け持つ gem）は rack 2.2.4 以上を要求しており、Rack 2.2 と 3 系のどちらでも動くように書かれています。たとえば、Rails 自身が付けるヘッダー名の定数は、読み込まれた Rack のバージョンで切り替えています。

actionpack/lib/action_dispatch/constants.rb（9〜23行目）

1行目の if は、読み込まれている rack gem のバージョン（Rack::RELEASE）が 3 より小さいかを調べています。Gem::Version.new はバージョンの番号どうしを大小で比べられるオブジェクトを作ります。3 より小さければ先頭が大文字の名前を、そうでなければ小文字の名前を定数に入れます。Rails のソースでは、ヘッダー名を文字列で直接書かず、この定数で書いている所があります。「Rails のミドルウェアスタック」の節で見た ShowExceptions は、応答のヘッダーを response[1][Constants::X_CASCADE] と読んでいます。

応答のヘッダーを表すクラスも、Rack 3 では Rack::Headers、Rack 2 では Rack::Utils::HeaderHash を使います（action_dispatch/http/response.rb の 39〜47 行目）。Rack::Headers は、どの大文字小文字でキーを指定しても小文字のキーとして扱うハッシュなので、response.headers["Content-Type"] のように書いても動きます。一方、Rails を通さない自作のミドルウェアで普通のハッシュを返す場合は、小文字で書く必要があります。

読む側にも同じ注意があります。普通のハッシュはキーの大文字と小文字を区別するので、{ "content-type" => "text/html" } から ["Content-Type"] で値を取ろうとすると nil が返ります。Rack 2 のころに書かれたミドルウェアが headers["Content-Type"] のように大文字の名前で応答のヘッダーを読んでいる場合、内側が返したヘッダーが普通のハッシュだと値を取れません。rack を 3 系に上げるときや、古い gem のミドルウェアを入れるときは、ヘッダー名の書き方を確かめます。

Rails 7.2 との違い

Rails 7.2.4 の actionpack は rack を 2.2.4 以上 3.3 未満に制限しています。ミドルウェアの既定の並びはほぼ同じですが、config.silence_healthcheck_path（Rails::Rack::SilenceRequest）は 8.0 で追加されたもので、7.2 にはありません。development 環境のエンドポイントを LazyRouteSet にする仕組み（ルートの描画を最初のリクエストまで遅らせる変更）も 8.0 からです。業務のアプリケーションで Gemfile.lock の rack が 2.2 系のままの場合、Rack 3 の挙動を前提にした説明（ヘッダー名が小文字であることなど）は当てはまりません。

## まとめ（summary）

HTTP の要求と応答は、1行目（要求行・状態行）、ヘッダー、空行、本文の順に並んだ文字の並びです。ステータスコードの最初の桁が、成功・リダイレクト・要求の誤り・サーバーの誤りを表します。

Web サーバーは接続を受け付けて要求を読み、応答を書き出します。Rails は要求の内容からステータスコード・ヘッダー・本文を作ることだけを受け持ちます。

本体と同じ呼び出し方ができるオブジェクトで本体を呼ぶと、前後に処理を挟めます。要求は外側から、応答は内側から順に処理されます。

Rack アプリケーションは、env を受け取って [ステータス, ヘッダー, body] を返す call を持つオブジェクトです。

Puma は HTTP の解析と env の作成、応答の書き出しを行い、各リクエストで Rails.application.call(env) を1回呼びます。

ミドルウェアは内側のアプリケーションを @app に持ち、その前後で処理します。内側を呼ばずに応答を返すこともできます。

Rails のミドルウェアは DefaultMiddlewareStack が設定値に応じて並べ、MiddlewareStack#build が reverse と inject で入れ子のオブジェクトを作ります。

config.middleware は操作を lambda として記録し、初期化の最後に既定のスタックへ適用します。削除・移動は追加の後に適用されます。

Rack 3 ではヘッダー名が小文字になり、Streaming Body が使えるようになりました。Rails 8.1 は Rack 2.2 と 3 系の両方に対応しています。
