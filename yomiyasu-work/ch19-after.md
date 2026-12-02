# メールとファイル添付

記事のお知らせメールと、記事に添付する画像を例にします。メールが作られて配送に渡るまでと、画像ファイルが保存されて次の閲覧で表示されるまでを、それぞれ追います。

- メールを組み立てるタイミングと、今すぐ送る場合・ジョブで送る場合の違いを説明できる

- どの記事の添付かを記録する DB の行と、画像本体の保存先を対応付けられる

- ブラウザーが画像を送る経路と受け取る経路を比べ、リンクがどこを指すかを読み取れる

## メールが届くまで（mail-flow）

Web アプリケーションは会員登録の確認、パスワードの再設定、新しい記事のお知らせなどでメールを送ります。メールは宛先（To）・差出人（From）・件名（Subject）などのヘッダーと、本文からなる文字列です。アプリケーションはこの文字列を作り、SMTP サーバーに渡します。SMTP（Simple Mail Transfer Protocol） はメールを送るときの通信の手順で、SMTP サーバーはこの手順でメールを受け取って宛先へ届けるプログラムです。

Rails でメールを送ると、この受け渡しは Rails の中で行われ、画面には現れません。そこで、まず Rails を使わずに、Ruby に付属する Net::SMTP（SMTP でメールを送るためのライブラリ）でメールを送り、アプリケーションと SMTP サーバーの間で実際に何が送られるかを見ます。送り先には受け取った内容を表示するだけの検証用の SMTP サーバーを用意しました。このサーバーは smtp19 という名前のコンテナ（1台のコンピューターの中で、ほかのプログラムと分けて動かす実行環境）で、ポート 2525 で待ち受けています。

send_mail.rb

<<~MAIL から MAIL までは複数行の文字列で、これが送るメールです。Net::SMTP.start の引数は接続先のサーバーの名前とポート番号です。ポート番号は1台のサーバーの中で通信の相手のプログラムを区別する番号です（第41章「IP アドレスとポート」）。send_message にはメールの文字列、差出人、宛先の順に渡します。実行すると、検証用のサーバーは次のやり取りを表示しました。

検証用の SMTP サーバーの表示（C: はアプリケーションが送った行、S: はサーバーの応答。Ruby 4.0.9）

接続すると、サーバーが最初に 220 を送り、受け付けの準備ができたことを知らせます。アプリケーションは EHLO で名乗り、MAIL FROM で差出人を、RCPT TO で宛先を伝えます。DATA の後にメールの文字列そのものを送り、「.」だけの行で終わりを示します。サーバーは、アプリケーションが送ったコマンドごとに番号で応答します。DATA の後のメールの行には1行ずつは応答せず、「.」の行を受け取ってから応答します。250 は受け付けたこと、354 は本文を送ってよいこと、221 は接続を閉じることを表します。送ったメールの文字列はヘッダーの行、空の行、本文の順に並んでいます。

実際の運用では、メールはいくつかのサーバーを経由して届きます（図 29-1）。アプリケーションが接続するのは、送信に使う SMTP サーバーです。メールの送信を請け負うサービスや、会社のメールサーバーを使います。送信用のサーバーは、宛先のアドレスの @ より後ろ（example.com）から、そのドメインのメールを受け取るサーバーを DNS（ドメイン名からサーバーの場所を調べる仕組み）で探し、そのサーバーへ同じく SMTP で渡します。受信者はメールソフトや Web メールで、そのサーバーに届いたメールを読みます。アプリケーションの処理は、送信用のサーバーが 250 を返した時点で終わります。受信者に届いたかどうかは、この時点ではわかりません。

「メールが届かない」という問い合わせを調べるときは、250 が返る前と後に分けます。250 が返る前の失敗（SMTP サーバーに接続できない、ログインに失敗したなど）は、アプリケーションの例外やログに出ます。250 が返った後の失敗（宛先のアドレスが存在しない、迷惑メールに分類されたなど）はアプリケーションのログに出ないので、送信用のサーバーやサービスの記録で調べます（本番メールの接続設定を分けるの節）。

図 29-1 メールが届くまでNet::SMTP と検証用の SMTP サーバーでの実測と、RFC 5321 をもとにした模式図。送信用のサーバーから先は実測していない。

## メーラーでメールを作って送る（mailer-basics）

Rails では、メールを作って送る処理を ActionMailer の機能で書きます。送るメールの種類ごとに作るクラスをメーラー（mailer）と呼び、app/mailers に置きます。メーラーは generate コマンドで作れます。ここでは --pretend（ファイルを作らずに、作るファイルの一覧だけを表示する指定）を付けて実行しました。

bin/rails generate mailer Notice greeting --pretend の出力

NoticeMailer というクラスと、greeting というメールの本文のテンプレートが2つ作られます。.text.erb は文字だけの本文、.html.erb は HTML の本文のテンプレートです。rspec の後の3行はテストのライブラリ RSpec（第31章）用のファイルで、テストのファイルと、ブラウザーでメールの表示を確かめるプレビューのファイルです。

デモのアプリケーションには、記事の公開を知らせる ArticleMailer があります。メーラーのクラスと、本文のテンプレートは次のとおりです。

app/mailers/application_mailer.rb と article_mailer.rb（デモ）

app/views/article_mailer/published.text.erb と published.html.erb（デモ）

default from: は、このクラスを継承したメーラーが送るすべてのメールの差出人です。published がメールを作るメソッドで、メーラーのアクションと呼びます。params[:article] には、呼び出すときに with で渡した値が入ります。mail は宛先と件名を決め、アクションと同じ名前のテンプレートから本文を作ります。テンプレートの @article はアクションで代入したインスタンス変数です。

送るときは、ArticleMailer.with(article: article) のように with で値を渡し、その戻り値に対してアクションと同じ名前のメソッド（published）を呼び、最後に deliver_now を呼びます。published はインスタンスメソッドとして定義しましたが、メーラーのインスタンスを new で作る必要はありません。インスタンスを作ってアクションを実行するのは ActionMailer です。前の節の検証用の SMTP サーバーに送るように設定を変えて、rails runner（アプリケーションを読み込んで Ruby のコードを実行するコマンド）で実行しました。

bin/rails runner で実行したコード（ログを画面にも出す行などを省略）

ログ（一部を省略）

Rendered の2行は、テキスト用と HTML 用のテンプレートを描画した記録です。processed outbound mail はメールを作るのにかかった時間、Delivered mail は SMTP サーバーとのやり取りにかかった時間です。deliver_now は、この両方が終わるまで戻りません。検証用の SMTP サーバーは次の内容を受け取りました。

検証用の SMTP サーバーが受け取った内容（一部を省略）

From には default の値が、To と Subject には mail に渡した値が入りました。最初の Net::SMTP の例と比べると、MIME-Version・Content-Type・Content-Transfer-Encoding の行が増え、件名と本文は英数字と記号の並びになっています。

増えた行はMIME（Multipurpose Internet Mail Extensions） という規格で決められたヘッダーです。メールの元の形式は、英数字と記号だけの本文を1つ持つものでした。MIME は、その形式のまま日本語、HTML、複数の部分、添付ファイルを送るための決まりです。

日本語の件名と本文は、MIME の決まりに従って、英数字と記号だけで表す形式に変換されています。本文の base64 はバイト列を主に英字・数字と「+」「/」の64種類の文字で書き表す形式です。quoted-printable は、英数字はそのまま残し、それ以外のバイトを「=」と2桁の16進数で表す形式です。HTML の部分の href=3D の =3D は「=」そのものを表しています。件名の =?UTF-8?Q?…?= は、UTF-8 の文字のバイトを quoted-printable に似た形で表したものです。受信者のメールソフトはこれらを元の文字に戻して表示します。本文の base64 を元に戻すと「変更後のタイトル を公開しました。」と記事の URL になります（記事1のタイトルは「変更後のタイトル」です）。

Content-Type: multipart/alternative は、同じ内容を別の形式で表した部分を並べたメールであることを表します。boundary の文字列で区切られた text/plain（文字だけの本文）と text/html（HTML の本文）の部分があり、受信者のメールソフトはどちらか一方を選んで表示します（図 29-2）。このように複数の部分からなるメールをマルチパートのメールと呼びます。文字化けしたメールや、HTML のタグがそのまま表示されるメールを調べるときは、受信したメールの Content-Type と Content-Transfer-Encoding を見ます。

メールをどこへ送るかは config.action_mailer.delivery_method で決まり、既定値は SMTP で送る :smtp です。rails new が作るテスト環境の設定ファイルでは :test になっていて、メールを送らずに ActionMailer::Base.deliveries という配列に入れます（第31章「ジョブとメールのテスト」）。

メーラーはアクションでインスタンス変数を用意し、アクションと同じ名前のテンプレートで本文を作ります。これはコントローラーが HTML の応答を作るときと同じ書き方です（第27章）。次の節では、メーラーとコントローラーが実際に同じクラスを継承していることを確かめます。

図 29-2 メーラーがメールを作って送るまでデモの ArticleMailer を検証用の SMTP サーバーに送った実測と、Rails 8.1.4.1 の設定の既定値をもとにした模式図。

## メーラーの構造（mailer）

「メーラーでメールを作って送る」の節では、メーラーがアクションで値を用意し、テンプレートで本文を作ることを見ました。 この節では、メーラーのクラスがどのクラスを継承しているかをたどります。class ArticleMailer < ApplicationMailer のように書く継承では、親のクラスに定義したメソッドを子のクラスでも使えます。 コントローラーも ArticlesController < ApplicationController < ActionController::Base と親のクラスをたどれます（第16章「コントローラーのクラス階層」）。

前の節の ArticleMailer をもう一度示します。

app/mailers/article_mailer.rb（デモ）

このクラスの親のクラスを順にたどった結果（1行目）と、テンプレートの描画を受け持つ2つのモジュールを ArticleMailer が取り込んでいるかを調べた結果（2行目）です。

1行目の < は、左のクラスが右のクラスを継承していることを表します。2行目の AbstractController::Rendering は render でテンプレートを描画する処理、ActionView::Layouts はレイアウトを適用する処理を持つモジュールで、どちらも true（取り込んでいる）でした。

ActionMailer::Base は、コントローラーと同じ AbstractController::Base を継承しています（第16章「コントローラーのクラス階層」）。AbstractController::Base は名前を指定してアクションを実行する処理を持つクラスで、コントローラーとメーラーの両方の祖先です。このため、アクションの中のインスタンス変数がテンプレートで使えること、テンプレートの探索、レイアウト（layouts/mailer）は第27章で見た仕組みのままです。違いは、mail がアクション名のテンプレートを形式ごとにすべて探し、見つかった分を1通のメールの部分（パート）にすることです。デモでは published.text.erb と published.html.erb を置いたので、マルチパートのメールになりました。作られたメールの件名、メール全体の Content-Type（mime）、部分ごとの Content-Type（parts）を表示した結果です。

テンプレートが published.html.erb の1つだけなら、部分に分かれていない text/html のメールになります。HTML を表示しない設定のメールソフトでも本文を読めるようにするには、text.erb も置きます。メールの見た目を全体で変えるときは、コントローラーのビューと同じく、レイアウトの app/views/layouts/mailer.html.erb と mailer.text.erb を直します。

メールの中のリンクには http://localhost:3000/articles/1 のような、ホスト名から始まる完全な URL が必要です。ブラウザーで開いたページなら、/articles/1 のようなパスだけのリンクでも、ブラウザーが開いているサイトのホスト名を補います。メールソフトで開いたメールにはそのようなサイトが無いので、パスだけではどのサイトを開くか決まりません。

そこで、メールのテンプレートでは article_url(@article) のように _url のヘルパーで完全な URL を書きます。コントローラーではホスト名をブラウザーからの要求（リクエスト）から取れます。メーラーにはその要求が無いので、ホスト名は config.action_mailer.default_url_options から取られます。設定が無いと、描画のときに ActionView::Template::Error: Missing host to link to! になりました。

config/environments/production.rb（rails new が作る行）

rails new が作る production.rb には上の行があり、host は example.com です。本番のドメインに書き換えないと、本番から送ったメールのリンクが example.com を指します。テンプレートに article_path と書いた場合は例外にならず、パスだけのリンクがメールに入ります。メーラーのテンプレートをレビューするときは、_path が残っていないかを確かめます。

テンプレートを直すたびにメールを実際に送って確かめるのは手間がかかり、宛先を誤ると利用者に届いてしまいます。開発環境では、ActionMailer::Preview を継承したクラスを置くと、メールを送らずに /rails/mailers でメールの表示を確かめられます。デモでは rspec-rails（RSpec は第31章）の既定の置き場所である spec/mailers/previews に置きました。

プレビューのクラスの例（spec/mailers/previews/article_mailer_preview.rb）

プレビューのメソッドは、deliver_now を呼ばずに、メーラーのアクションを呼んだ結果を返します。/rails/mailers/article_mailer/published を開くと、Rails はこのメールを SMTP サーバーに送らずに作り、ヘッダーと本文をブラウザーに表示します。

## deliver_now と deliver_later（deliver）

「メーラーでメールを作って送る」の節では、deliver_now がメールを作って SMTP サーバーに渡し終えるまで戻らないことを見ました。 Web の要求の処理の中でこれを呼ぶと、そのあいだ利用者は応答を待ちます。deliver_later はメールを送る処理をジョブにして後で実行させます。 ジョブは後で実行する処理の単位で、引数と一緒に Redis などのキュー（実行を待つジョブを順に並べておく場所）に入れておき、Sidekiq などの別のプロセスが取り出して実行します（第28章「キューとワーカー、Redis」）。

ジョブは JSON（文字列・数値・配列・Hash を決まった形式で書いた文字列）にしてキューに入れるので、Article のオブジェクトはそのままでは入りません。 ActiveJob は ActiveRecord のオブジェクトを GlobalID という文字列に変えて保存し、ジョブを実行するときに、その文字列からデータベースの行を読み直します（第28章「引数のシリアライズと GlobalID」）。

GlobalID の例（bin/rails runner で実行）

記事1は gid://demo/Article/1 という文字列になり、GlobalID::Locator.locate でその文字列から記事1を読み直せました。 文字列に入っているのはアプリケーションの名前（demo）、モデルの名前、id だけなので、読み直したときのタイトルなどはその時点のデータベースの値です。

deliver_later がジョブに何を渡すかを見る前に、メーラーのメソッドを呼んだときに何が返るかを確かめます。ActionMailer は内部で mail という gem を使ってメールを組み立てます。その gem の Mail::Message クラスのオブジェクトが1通のメールを表し、ヘッダーと本文を持ちます。

ところが、ArticleMailer.with(article: a).published（a は記事のオブジェクト）は、Mail::Message を作らずに ActionMailer::MessageDelivery を返します。MessageDelivery は Mail::Message の代わりをするオブジェクトで、メッセージが必要になったときに初めてメーラーのアクションを実行します。メールを作るのを後に回しているので、呼び出す側はその場で作って送る deliver_now と、ジョブに任せる deliver_later のどちらかを後から選べます。

deliver_now も deliver_later も呼ばなければ、アクションは実行されず、メールは送られません。アクションがいつ実行されるかを、MessageDelivery のソースで確かめます。

actionmailer/lib/action_mailer/message_delivery.rb（33〜35行目、48〜50行目、104〜106行目）

MessageDelivery は Ruby の標準ライブラリの Delegator を継承しています（19行目）。Delegator は、自分に定義されていないメソッドが呼ばれると、__getobj__ が返すオブジェクトにその呼び出しを渡します。たとえば subject を呼ぶと、__getobj__ が返す Mail::Message の subject が呼ばれます。

processed_mailer（136〜140行目）は、メーラーのインスタンスを作り、アクション（published）を実行して返すメソッドです。.message はそのメーラーが作った Mail::Message です。@mail_message ||= … は、@mail_message が nil のときだけ右辺を実行して代入する書き方で、2回目からは代入済みの値を返します。このため、アクションの実行は1回だけです。

processed? は、2つのインスタンス変数のどちらかに値があればその値を、どちらも nil なら nil を返します。

deliver_later は enqueue_delivery を呼ぶだけで、__getobj__ を呼びません。enqueue_delivery（142〜156行目）は、メーラーのクラス名、アクション名、"deliver_now"、引数を渡してジョブを投入します。

デモで processed? を見ると、作った直後は nil で、message を呼んだ後はメーラーのインスタンス（真）になりました。deliver_now はその場でアクションを実行し、設定された配送方法（本番では SMTP など）で送ります。コントローラーの中で呼ぶと、SMTP サーバーの応答を待つ間、要求を処理している Puma のスレッドはほかの要求を処理できません（第28章「時間のかかる処理を応答の後に回す」）。

deliver_later はメールを作らず、ActionMailer::MailDeliveryJob を投入します。Redis に入ったジョブの引数は次のとおりです。

arguments の1〜3番目は、メーラーのクラス名、アクション名、ジョブの実行時に呼ぶメソッド名です。4番目のハッシュの params が with で渡した値で、記事は gid://demo/Article/1 という GlobalID になっています。_aj_ で始まるキーは、ActiveJob が値を元の型に戻すために付けたものです（第28章「引数のシリアライズと GlobalID」）。ジョブを実行するプロセスは、この引数から ArticleMailer.with(article: 記事).published.deliver_now に相当する呼び出しをします。

保存されるのはメーラーの名前、アクションの名前、params と引数だけです。記事は GlobalID で渡るので、ジョブが実行されたときに記事を読み直して、その時点のデータでメールを描画します（図 29-3）。投入の後で記事を変更すれば、変更後の内容が送られます。

記事を読み直すことには注意点もあります。トランザクション（複数の SQL の変更をまとめて COMMIT で確定する仕組み。第20章「Transaction：まとめて確定し、まとめて取り消す」）の中で記事を作り、COMMIT の前に deliver_later を呼んだとします。COMMIT するまでは、ほかのデータベースの接続からその記事は見えません。ジョブを実行するプロセスは別の接続を使うので、COMMIT の前にジョブが実行されると、記事を見つけられずに失敗します（第28章「トランザクションと投入の時刻」）。

ジョブに渡るのは引数だけです。deliver_later の前に message や subject を呼んでアクションを実行済みにすると、enqueue_delivery は例外を発生させます。実行済みのメールにその場で加えた変更（件名の書き換えなど）は、ジョブには渡らずに失われるので、黙って投入せずに例外で知らせます。

次の図は MessageDelivery を作った直後の状態と、アクションを実行した後の状態を左右に並べたものです。上の段の矢印に書いたメソッドを呼ぶと、左の状態から右の状態に移ります。下の段はそれぞれの状態で deliver_later を呼んだときの結果です。

MessageDelivery の2つの状態と deliver_later上に引用した message_delivery.rb と、デモで processed? を表示した結果をもとにした模式図。実線の矢印はメソッドの呼び出し。右の状態で subject などをもう一度呼んでも、アクションは実行されない。

deliver_later を呼んだのにメールが送られないときは、次の順に確かめます。メールを作って送る処理はジョブを実行するプロセスの中で動くので、失敗の記録も Web の要求のログではなく、そのプロセスのログに出ます。

確かめること | 当てはまるときに起きること |

ジョブがキューに入ったか | deliver_later の行まで処理が進んでいなければ、ジョブは入らない。開発環境のログには、投入のときに Enqueued ActionMailer::MailDeliveryJob の行が出る |

ジョブを実行するプロセス（Sidekiq など）が動いていて、そのキューからジョブを取り出しているか | 動いていない、または別のキューだけを見ていると、ジョブはキューに残ったままになる |

ジョブが例外で失敗していないか | 記事が削除されていたり、COMMIT 前に実行されたりすると、GlobalID から記事を読み直せずに ActiveJob::DeserializationError になる（第28章「引数のシリアライズと GlobalID」）。テンプレートの例外や SMTP の接続の失敗も、ここで起きる |

ジョブを実行するプロセスの配送方法の設定 | delivery_method と smtp_settings は、ジョブを実行するプロセスが読み込んだ環境の値が使われる |

上のジョブのキューの名前（queue_name）は default でした。メールのジョブを入れるキューは ActionMailer の deliver_later_queue_name で決まります。この設定の既定値は :mailers ですが、load_defaults 6.1 以降では nil になり、ActiveJob の既定のキュー（default）が使われます。load_defaults は config/application.rb に書く設定で、指定したバージョンの Rails の既定値をまとめて適用します（第13章「アプリケーションクラスの定義と load_defaults」）。

この違いで困るのは、Sidekiq を -q mailers のように起動している既存のアプリケーションです。-q は、Sidekiq がジョブを取り出すキューの名前の指定です。load_defaults を上げるとメールのジョブが default のキューに入るので、default を見ているプロセスが無いと、メールのジョブだけが実行されずに残ります。

図 29-3 deliver_later の処理経路Rails 8.1.4.1 の message_delivery.rb・mail_delivery_job.rb と、デモで投入されたジョブをもとにした模式図。

## 本番メールの接続設定を分ける（mail-review）

メーラーで本文と URL を確認したら、本番のサーバーから送信できるようにします。本番では送信サービスや会社のメールサーバーを使い、開発環境では利用者に届かない送り先を使うので、接続の設定は環境ごとの設定ファイルに分けて書きます。

SMTP で送る場合は、config.action_mailer.smtp_settings に Hash で書きます。この章のデモでは接続先のホスト名（address）とポート番号（port）だけを書きましたが、本番の送信サービスでは、ログインに使うユーザー名とパスワード（user_name・password）や、通信を TLS で暗号化するかどうかも指定します。パスワードのような秘密の値は設定ファイルに直接書かず、暗号化した秘密情報の置き場所（credentials など）から読み込みます。開発環境やテスト環境から実在の利用者にメールが届かないように、環境ごとの delivery_method と送り先も確かめます。

送信サービスが送信を受け付けた（250 を返した）後も、受信側のメールサーバーで迷惑メールに分類されることがあります。受信側は差出人のドメインから本当に送られたメールかを、次の2つの仕組みで確かめます。どちらも送信サービスの指示に従って、差出人のドメインの DNS に設定を書きます。

SPF：そのドメインのメールを送ってよいサーバーを DNS に書いておき、受信側は、送ってきたサーバーがその中にあるかを確かめます。

DKIM：送信側がメールに署名（途中で書き換えられていないことを確かめるための文字列）を付け、受信側は、DNS に公開された鍵で署名を確かめます。

確かめた結果は受信したメールのヘッダー（Authentication-Results など）に記録されるので、実際に届いたメールで確認します。「メールが届かない」ときは、プレビューの表示、ジョブが SMTP サーバーに渡し終えたか、受信箱に届いたか、の3つを分けて調べます。

## ファイルのアップロードと保存先（upload）

記事に表紙の画像を付けるような機能では、利用者が自分のコンピューターにあるファイルを、ブラウザーからサーバーへ送ります。これをファイルのアップロードと呼びます。Rails のフォームでは file_field でファイルを選ぶ欄を作ります。次のフォームを描画しました。

描画したフォーム

出力された HTML（改行を加えた）

<input type="file"> がファイルを選ぶ欄です。form_with は、中に file_field があると、form タグに enctype="multipart/form-data" を付けます。enctype は、フォームの値を要求の本文にどんな形式で入れるかの指定です。指定の無いフォームは値を title=…&cover=… のような1つの文字列にして送り、ファイルの欄からはファイル名しか送りません。ファイルの中身を送るには、フォームの送り方を multipart/form-data にする必要があります。

この形式でどんな要求が送られるかを確かめるため、届いた要求をそのまま表示する検証用のサーバーに、curl で同じ形式の要求を送りました。curl の -F はフォームの欄の名前と値を multipart/form-data で送る指定で、@photo.png はファイルの中身を送ることを表します。

curl -F 'article[title]=写真の記事' -F 'article[cover]=@photo.png' で送った要求（ファイルの中身は長さだけを表示）

要求の本文は、Content-Type ヘッダーの boundary に書かれた文字列で部分ごとに区切られています。boundary は送る側がファイルの中身に現れない文字列を選んで決めます。1つ目の部分は title の値、2つ目の部分は photo.png で、元のファイル名、ファイルの種類（image/png）、ファイルの中身のバイト列が入っています。ファイルの種類は送る側が付けた値なので、利用者が書き換えて送ることもできます。

同じ要求をデモのアプリケーションに送ると、開発環境のログに次の行が出ました（送られた値をそのまま返すだけの検証用のアクションに送りました）。

開発環境のログ（Rails 8.1.4.1）

params[:article][:cover] は ActionDispatch::Http::UploadedFile のオブジェクトになりました。original_filename は元のファイル名、content_type はファイルの種類で、ファイルの中身は一時ファイル（/tmp/RackMultipart…png）に書き出されています。一時ファイルは、応答を返し終えた後に Rack::TempfileReaper というミドルウェア（コントローラーが呼ばれる前後に、すべての要求に対して実行される処理）が削除します。ファイルを残すには、要求を処理している間に、別の場所へ保存します。

保存先にはサーバーのディスクとクラウドのストレージがあります（図 29-4）。ディスクに保存すると手軽ですが、ファイルはそのサーバーの中にしかないので、サーバーが複数台あると、ほかのサーバーからは読めません。クラウドのストレージは Amazon S3 のように、ファイルを保存して後から取り出せるサービスで、どのサーバーからも同じファイルを読み書きできます。どちらに保存しても、どのファイルがどの記事のものかを、データベースに記録しておく必要があります。

Rails の ActiveStorage は、保存先へのファイルの保存と、データベースへの記録をまとめて行う機能です。保存先は config/storage.yml に書きます。保存先1つ分の設定に名前を付けたものを、ActiveStorage ではサービスと呼びます。

config/storage.yml（デモ。一部を省略）

local は Disk（サーバーのディスク）のサービスで、storage ディレクトリに保存します。amazon は S3 のサービスで、rails new が作るファイルではコメントになっています。どのサービスを使うかは環境ごとの設定ファイルで選び、デモの開発環境は config.active_storage.service = :local です。次の節では、ActiveStorage がファイルを添付したときに、データベースのどのテーブルに何を記録するかを確かめます。

図 29-4 ファイルのアップロードと保存先Rails 8.1.4.1 のデモでの実測（フォームの HTML、要求の本文、ログ）と、Rack 3.2.8 の tempfile_reaper.rb をもとにした模式図。

## ActiveStorage のテーブル（tables）

「ファイルのアップロードと保存先」の節で見たとおり、ActiveStorage はファイルの中身をストレージのサービスに保存し、どのファイルがどの記事のものかをデータベースに記録します。 記録には主に2つのテーブルを使います。active_storage_blobs の1行（blob）はファイル1つの情報で、保存先での名前、元のファイル名、種類、大きさなどを持ちます。 active_storage_attachments の1行（attachment）は、どのレコードにどの blob が付いているかを表します。

テーブルはマイグレーション（テーブルを作ったり変えたりする手順を書いた Ruby のファイル）を実行して作ります（第21章「マイグレーションでテーブルを作る」）。 モデルの has_one_attached は関連を定義します。関連は article.comments のように、あるレコードから関係するレコードをたどれるようにする定義です（第23章「関連の基本的な使い方」）。 添付したときの SQL の BEGIN から COMMIT までは1つのトランザクションで、COMMIT の後に実行するコールバック（after_create_commit）が解析のジョブを投入します（第24章「after_save と after_commit」）。

ActiveStorage はファイルの情報をデータベースの3つのテーブルに、ファイルの本体をストレージのサービス（ローカルのディスク、S3 など）に保存します。上で説明した blobs と attachments のほかの1つ、active_storage_variant_records は、縮小した画像の記録に使います。bin/rails active_storage:install はこれらのテーブルを作るマイグレーションのファイルを、アプリケーションの db/migrate にコピーします。デモでは Article に表紙の画像を付けられるようにしました。

app/models/article.rb（デモ、抜粋）

has_one_attached :cover は記事1件に cover という名前のファイルを1つ付けられるようにする宣言です。ブロックの中の variant の行は縮小した画像の定義で、「バリアントの生成」の節で使います。

この宣言は cover_attachment（has_one、ActiveStorage::Attachment）と cover_blob（has_one through）の関連を定義します。cover_blob は cover_attachment の行を経由して blob の行をたどる関連です。どの記事にどのファイルが付いているかは attachments の行に書くので、記事のテーブルに列は追加されません。次の出力は記事1に cover.png を添付したときの SQL と、投入されたジョブ、作られた blob の値です。

2つ目の INSERT の値は、列の順に「cover という添付」「Article の 1 番」「blob の 1 番」を表します。record_id と blob_id が今回はどちらも 1 ですが、前者は記事を、後者はファイルの情報を指します。

blob の行には元の名前 cover.png と大きさ 17,983 バイトがあります。画像本体の置き場所を決めるのは key です。 このディスクサービスでは、先頭4文字の ov8a を2文字ずつ使い、出力の最後にある storage/ov/8a/… に保存します。記事の行では更新日時と lock_version が更新されています。

COMMIT の後、Attachment の after_create_commit が ActiveStorage::AnalyzeJob を投入しました。このジョブが画像の幅と高さなどを調べて metadata に書き込みます。解析と、後で述べる事前のバリアントの生成は ActiveJob で行われるので、Sidekiq などのワーカーが動いていないと metadata は埋まりません。

図 29-5 ActiveStorage のテーブルactivestorage 8.1.4.1 のマイグレーションと、デモで添付・バリアントの生成をしたときに作られた行をもとにした図。

記事の一覧で記事ごとに添付の有無を調べると、関連の N+1（記事の件数に比例して SQL の回数が増えること）になります（第23章「N+1 問題」）。3件と30件の記事で確かめると、そのままでは記事ごとに attachments を読み、with_attached_cover を付けると、添付をまとめて先に読むので件数を変えても同じ回数でした。3件では with_attached_cover のほうが回数は多いですが、件数が増えても 7 回のままです。

## ファイルの配信方式（serving）

ビューに添付画像の URL を書いても、画像の中身は HTML に含まれません。ブラウザーは HTML を読んだ後、img タグの URL へ別の要求を送って画像を取得します。 ActiveStorage が出力する URL は Rails の URL で、Rails がその要求を受け取ってから、画像を返す方法を決めます。

リダイレクトは「別の URL を要求し直してほしい」と伝える応答です。ステータスコード 302 と、移動先の URL を入れた location ヘッダーを返すと、ブラウザーはその URL へ自動で要求を送り直します。 署名付きの ID の「署名」は、値が書き換えられていないことを確かめるための文字列です（第33章「secret_key_base と credentials」）。

ビューで url_for(article.cover) や rails_blob_path を使うと、ストレージの URL ではなく、Rails の URL が出力されます。ページに書く URL と、ファイルが実際にある場所の URL を分けておくと、保存先を変えてもページの URL は変わりません。記事1の表紙の画像で、ビューに出力される URL から画像が返るまでの要求をたどりました。

1行目がビューに出力される URL です。2行目はその URL を GET したときの応答で、302 と移動先の URL（location）が返りました。3行目は移動先を GET した結果で、画像（17,983 バイト）が返りました。デモの保存先はローカルのディスクなので、移動先も Rails の /rails/active_storage/disk/… で、ディスクのファイルは Rails が返します。保存先が S3 なら、移動先は S3 の URL になります。

1行目の URL の中の eyJ…--7410… は、blob の id に署名を付けたもの（署名付き ID（signed_id））です。この URL は期限が無く、HTML に埋め込んでキャッシュできます。RedirectController はこれを、期限付きのストレージの URL に 302 でリダイレクトします。期限は service_urls_expire_in の既定値の5分で、デモの URL の exp も要求の5分後でした。次のコードの expires_in は、この 302 の応答を、ブラウザーなどが同じ5分の間は保存して使い回してよいことを伝えるヘッダー（Cache-Control）を付けます。

activestorage/app/controllers/active_storage/blobs/redirect_controller.rb（25〜32行目）

S3 を使う場合、移動先への2回目の要求はブラウザーから S3 に直接送られ、Puma を通りません。一方、rails_storage_proxy_path を使うプロキシ方式では、Rails がストレージからファイルを読んでブラウザーに返します（図 29-6）。 プロキシ方式は Rails の前に CDN を置く用途に使います。CDN は配信するファイルの複製を利用者に近い多数のサーバーに置いて返すサービスで、同じファイルへの要求を Rails まで届けずに返せます。ただし、CDN にまだ複製が無い間は、ファイルの転送が終わるまで Puma のスレッドを使います。

図 29-6 リダイレクト方式とプロキシ方式Active Storage Overview と activestorage 8.1.4.1 の blobs/redirect_controller.rb・proxy_controller.rb をもとにした模式図。

URL を知っていれば誰でも取得できる

ActiveStorage のコントローラーは、既定ではログインなどの確認をしません。8.1.4.1 の redirect_controller.rb のコメントにも、URL を知っていれば、アプリケーションの他の部分が認証を求めていてもファイルにアクセスできると書かれています。利用者ごとに見せるファイルを制限する場合は、自分で確認をするコントローラーを書き、その中からファイルを返します。

## 直接アップロード（direct-upload）

「ファイルのアップロードと保存先」の節の方法では、ファイルの中身がいったん Rails に届き、Rails がそれを保存先へ送ります。 大きな動画や写真では、ファイルを受け取って保存先へ送り終えるまで、要求を処理している Puma のスレッドがふさがります。 また、Puma の前で要求を受け取る Nginx には、受け付ける要求の本文の大きさに上限があり、それを超えるファイルは Rails まで届きません（第40章「client_max_body_size」）。 直接アップロードは、ブラウザーがファイルの中身を保存先（S3 など）へ直接送る方法です。ブラウザーの JavaScript が保存先にファイルを送る操作と、記事のフォームを Rails に送る操作を分けて行います。ファイルを送るときの PUT は、指定した URL の場所にデータを置く HTTP のメソッドです。

ブラウザーが最初に Rails に送る要求には、ファイル名や大きさと一緒に checksum が入ります。checksum はファイルの中身から計算した短い文字列です。中身が少しでも違えばほぼ確実に別の値になるので、受け取った側で同じ計算をして、ファイルが途中で壊れていないかを確かめられます。

ファイルの中身の checksum（Ruby 4.0.9 で実行）

MD5 はこのような短い値を計算する方法の1つで、Base64 はバイト列を英数字と記号で表す形式です。 デモの cover.png の blob の checksum（It6Gda/qwhqLa3B3Vbi/Ow==）も、保存されたファイルの MD5 を Base64 で表した値と一致しました。

form.file_field :cover, direct_upload: true と Active Storage の JavaScript を使うと、ブラウザーはまずファイル名やサイズを Rails に送り、アップロード先を問い合わせます。 図 29-7 は保存先が S3 の場合です。画像本体はブラウザーから S3 に届くので、Rails が画像を転送する間、Puma のスレッドを使うこともありません。下のログは、保存先にローカルディスクを使ったデモで、最初の問い合わせに返った応答です。

応答のうち、次の PUT に使うのが direct_upload.url です。デモでは /rails/active_storage/disk/… を指し、Rails が受け取ってディスクに保存します。 S3 を使うと、ここに S3 の URL が入ります。ブラウザーは、あるサイトのページの JavaScript が別のドメインのサーバーへ要求を送ることを制限しています。送り先のサーバーが許可していれば、その要求を送れます。この許可の仕組みを CORS（Cross-Origin Resource Sharing） と呼びます。アプリのページから S3 に PUT できるよう、S3 側で、許可する送信元（アプリのドメイン）とメソッド（PUT）を設定します。

もう1つの signed_id は、最後に記事フォームで Rails に送る値です。これでどの blob を記事の表紙にするかが決まります。 PUT が成功しても、その後に利用者がフォームを閉じたら、保存されたファイルと blob の行は記事に結び付かずに残ります。

図 29-7 直接アップロードの流れS3 に画像を置く場合。②で受け取る URL は③のファイル転送に、signed_id は④の記事の保存に使う。

## バリアントの生成（variants）

記事の一覧に表紙を小さく並べるとき、元の大きな画像をそのまま送ると、ブラウザーが受け取るデータが必要以上に多くなります。 そこで、表示用に縮小した画像を別に作ります。たとえばデモの 800×600 の画像を 100×100 に収まるよう縮小すると 100×75 になり、画素の数は64分の1になります。 ActiveStorage ではこのような変換後の画像をバリアント（variant）と呼びます。 元の画像の blob はそのまま残し、縮小した画像は別の blob として保存します。 「100×100 に収まるよう縮小する」という指定はモデルに書きますが、実際に画像を縮小して保存するのは、既定ではその画像が初めて要求されたときです。

最初の取得時に変換する場合、その要求には画像の読み込みと加工の時間もかかります。 2回目からは同じ変換済みの結果を利用できるため、初回と再利用時の動作を分けて見る必要があります。 画像の加工そのものは、libvips や ImageMagick という画像を変換するためのライブラリやプログラムが行います。サーバーにそれらが入っていないと変換できません。

article.cover.variant(:thumb) は、縮小などの変換をした画像（バリアント）を表します。ビューで URL を出力した時点では変換されず、ブラウザーがその URL を初めて要求したときに、Representations::RedirectController が変換してからリダイレクトします。デモで同じバリアントの URL を2回要求しました（変換には ImageMagick を使用。下の補足を参照）。

1回目は、元の画像をストレージから読み、変換し、結果を新しい blob としてストレージに書き込み、variant_records に記録しました。2回目は記録を見つけてすぐにリダイレクトしています。デモは 800×600 の小さな画像なので 58ms でしたが、大きな写真をクラウドのストレージから読んで変換すると、その間 Puma のスレッドがふさがります。一覧のページに新しい画像が多数並ぶと、変換の要求が同時に来ます。

次の方法で、要求の処理の中での変換を避けられます。

attachable.variant :thumb, resize_to_limit: [100, 100], preprocessed: true とすると、添付の COMMIT の後に ActiveJob（ActiveStorage::TransformJob）で変換する

変換に libvips を使う。ガイドによると、ImageMagick より最大で10倍速く、メモリーの使用量は10分の1程度です

次の図は既定の設定と preprocessed: true で、変換が行われる時点を比べたものです。上の段が既定、下の段が preprocessed: true で、左から右へ時間が進みます。紫の箱が、要求を処理している Puma のスレッドで変換する所です。

バリアントを変換する時点上の段はこの節のデモの実測、下の段は activestorage 8.1.4.1 の attachment.rb（after_create_commit）をもとにした模式図。下の段は、TransformJob が1回目の GET より先に終わった場合。58ms と 8ms は 800×600 の画像での値。attachments の行の作成は省略した。

また、ガイドは、利用者が入力した値を変換のパラメーターに渡すことは安全でないとしています。変換の内容は、上の :thumb のように名前を付けてモデルに定義しておきます。

デモの変換処理

Rails 7.0 以降の既定の変換処理は libvips（:vips）ですが、デモの Docker イメージ（ruby:4.0）には libvips が無く ImageMagick があったので、config.active_storage.variant_processor = :mini_magick にしました。本番環境のイメージにどちらのライブラリが入っているかで、この設定を決めます。

Rails 7.2 との違い

テーブル構造、配信方式、直接アップロード、バリアントの仕組みは Rails 7.2.4 でも同じです。8.1 の系列では、MiniMagick が起動する ImageMagick に、扱える形式を制限するセキュリティの設定を Rails が適用するようになりました。ImageMagick で独自の形式を扱っている場合は、8.1 に上げた後に変換が失敗しないか確かめます。メールについては、ActionMailer の主な処理（MessageDelivery・MailDeliveryJob）は 7.2.4 と同じです。

## 添付の追加・削除とオブジェクトストレージ（attachment-lifecycle）

has_one_attached :cover は1つ、has_many_attached :photos は複数のファイルを記事に関連付けます。article.cover.attach(upload)（upload はフォームから届いた UploadedFile）で添付し、article.cover.attached? で有無を調べ、image_tag article.cover などで表示できます。リンクを出力するコードとは別に、そのリンクを誰が開けるかも確かめます（URL を知っていれば誰でも取得できることは「ファイルの配信方式」の節）。

添付を外すメソッドは何を消すかで使い分けます。

purge：添付（attachments の行）と、不要になった blob の行、保存先のファイルを削除します。

purge_later：purge と同じ削除をジョブで後から行います。要求の処理は削除の完了を待ちません。

detach：添付の行だけを削除し、blob の行と保存先のファイルは残します。

1つの blob を複数の添付が指していることもあるので、削除する対象を確かめます。また、直接アップロードの後にフォームが送られなかった blob は、どの記事にも結び付かずに残ります。こうした blob を定期的に探して削除する処理も用意します。

S3 などを使う場合

config/storage.yml に S3 のサービスを書き、本番環境の設定ファイルで config.active_storage.service にそのサービスの名前を指定します。S3 に接続するには aws-sdk-s3 の gem が必要です。 storage.yml の例にある bucket は S3 でファイルを入れる入れ物（バケット）の名前、region はそのバケットを置く地域（リージョン）です。S3 の側では、アプリケーションがそのバケットのファイルを読み書き・削除できる権限を設定します。接続に使うアクセスキーは例のように credentials から読むか、AWS のサーバーに割り当てた権限を使います。直接アップロードを使う場合は、アプリのページから PUT できるように S3 の CORS も設定します（直接アップロードの経路）。

添付するファイルの形式や大きさは、サーバー側でも検証します。Active Storage 用の検証の gem を使うか、自分でバリデーションを書きます。「ファイルのアップロードと保存先」の節で見たとおり、要求の中のファイルの種類（Content-Type）は送る側が書き換えられるので、それだけで公開してよいかを決めません。 特定の利用者にだけ見せるファイルでは、その利用者が見てよいかを確かめてからファイルを返すコントローラーを自分で書きます。そのうえで、既定の ActiveStorage のルートを無効にするなど、URL を知っているだけで開ける経路が残らないようにします。

## Action Cable の通知と Action Text の本文（cable-and-text）

Action Cable でコメントの追加を通知する

記事を開いている間に、ほかの利用者がその記事にコメントを書いたとします。HTTP では、サーバーはブラウザーから届いた要求に応答を返すだけなので、ブラウザーが次の要求を送るまで、新しいコメントを知らせる方法がありません。利用者がページを再読み込みするまで、コメントは表示されません。

WebSocket は、ブラウザーとサーバーの間の接続を開いたままにして、どちらからでもメッセージを送れるようにする通信の方式です（第40章「WebSocket のプロキシ」）。Action Cable は Rails で WebSocket を扱う機能です。ブラウザーが Action Cable に接続してチャンネルを購読しておくと、サーバー側の処理から、そのブラウザーへ通知を送れます。

Action Cable の部品は次の4つです。

接続（connection）：ブラウザーのページ1つが張る1本の WebSocket です。/cable への HTTP の要求を Upgrade で WebSocket に切り替えて作ります。サーバー側では ApplicationCable::Connection の connect が利用者を確かめ、identified_by で接続に利用者を結び付けます。

チャンネル（channel）：通知の種類ごとのクラスです。ここではコメントの通知を CommentsChannel にまとめます。

サブスクリプション（subscription）：1本の接続の上で、ブラウザーがチャンネルを購読したものです。1本の接続で複数の購読を持てます。チャンネルの subscribed が購読を受け入れるかを決め、stream_for で受け取る配信先（broadcasting）を登録します。

broadcast：サーバー側のコードが配信先の名前を指定して送るメッセージです。その配信先を登録した購読すべてに届きます。

この節のデモでは、記事を閲覧できる利用者にだけ購読を許可し、コメントの保存を確定した後に記事のチャンネルへ通知を送ります。接続するときに利用者が誰かを確かめ（認証）、購読するときに、その利用者がその記事を見てよいかを記事ごとに確かめます（認可）。次の図はデモでの4つの部品の関係です。

Action Cable の接続・購読・配信模式図。この節のデモ（cable_app.rb）の構成をもとにした。通知は記事1の配信先を登録した購読1にだけ届き、ブラウザーへは同じ WebSocket の接続を通って送られる。Redis の役割は後の段落で説明する。

Turbo などの JavaScript のライブラリを使わずに、1ファイルの Rails 8.1.4.1 のアプリで確かめました。接続の確認と、公開済みの記事だけを購読できるチャンネルの部分です。

cable_app.rb（抜粋）

このデモでは、利用者の署名付き ID（signed_id）を URL の token に入れて接続します。ブラウザーから使う実際のアプリでは、ログインの Cookie で利用者を確かめるのが一般的です。Puma で動かしたサーバーに、Ruby で書いた WebSocket のクライアント（websocket-driver を使用）から接続しました。→ はクライアントが送ったメッセージ、← はサーバーから届いたメッセージで、3秒ごとに届く ping は省いています。

サーバーのログ（抜粋。token の値は省略）

token の無い接続も WebSocket への切り替えまでは進みました。その後 connect の reject_unauthorized_connection により、サーバーが disconnect（reason は unauthorized、再接続しない指示）を送って接続を閉じました。

token のある接続には welcome が届き、購読を待つ状態になりました。購読の要求はチャンネル名と記事の ID を JSON の文字列にした identifier で送ります。

公開済みの記事1の購読は confirm_subscription、下書きの記事2の購読は subscribed の reject により reject_subscription になりました。同じ接続の上で、購読ごとに許可と拒否が分かれています。

broadcast_to の配信先の名前はチャンネル名の comments と、記事の GlobalID（gid://cable-demo/Article/1 を Base64 にした文字列）をつないだものです。別のプロセスから送ったメッセージが、記事1の購読にだけ届きました。

WebSocket の接続を持っているのは Puma のプロセスなので、別のプロセスで broadcast を実行しても、そのままでは接続に届きません。デモで届いたのは、アダプター（プロセスの間でメッセージを受け渡す部品）が Redis を中継したためです。 Redis には、ある名前に PUBLISH したメッセージを、その名前を SUBSCRIBE している接続すべてに届ける機能があります。broadcast は配信先の名前で Redis に PUBLISH し、サーバーのプロセスは購読中の配信先を Redis で SUBSCRIBE しています。デモの途中で Redis（8.10.3）の PUBSUB CHANNELS を見ると、comments:Z2lk… と、接続ごとの action_cable/Z2lk…、内部用の _action_cable_internal がありました。

開発環境の既定の async アダプターは同じプロセスの中だけで配信します。そのため、Puma を複数のプロセスで動かすときや、ジョブのプロセスから送るときには届きません。サーバーが複数台ある場合も、あるサーバーで発行した通知を別のサーバーの接続へ届けられる、Redis のような共有のアダプターを使います。また、接続が切れている間の通知は届かないので、再接続したときに HTTP で最新のコメントを読み直す設計にできます。

rails new が作る config/cable.yml の雛形は、本番環境のアダプターが redis です。Solid の gem を省かずに作ったアプリでは、続けて bin/rails solid_cable:install が実行され、本番環境のアダプターが solid_cable に書き換わります。Solid Cable はメッセージを DB のテーブルに書き、各サーバーがテーブルを定期的に読み出して（既定は 0.1 秒ごと）、購読している接続に送ります。Redis を別に用意しなくてよい代わりに、DB に読み書きが増えます。

Nginx を前に置く場合は、/cable への要求に Upgrade と Connection のヘッダーを付けて Puma に渡す設定が要ります。設定が無いと、Action Cable は WebSocket の要求と判断できずに 404 を返します（第40章「WebSocket のプロキシ」）。切り替えた後の WebSocket の読み書きは Puma のスレッドを使いません。多数の接続のどれにデータが届いたかをまとめて待つ Action Cable のイベントループ（nio4r を使用）と、channel の処理用のスレッド（既定で4本）が受け持ちます。

Action Text で書式付きの本文と添付を扱う

ブログの記事では、見出し、太字、リスト、本文の途中に置いた画像を含む本文を書きたいことがあります。通常の入力欄（textarea）では文字しか入力できません。Action Text はこうした書式付きの本文を入力する欄と、それを保存して表示する仕組みをまとめた機能です。

記事モデルに has_rich_text :body を宣言し、フォームに form.rich_textarea :body を置くと、太字やリストを含む本文を入力できます。Action Text は記事と関連付けた action_text_rich_texts の行に本文を HTML で保存し、添付ファイルの保存には Active Storage を使います。導入時は bin/rails action_text:install で生成される変更を確認します。articles テーブルにすでに body の列があるアプリのように、同名の属性を使っている場合は、既存データの移行方法も決めます。

has_rich_text :body は、rich_text_body という has_one の関連と、body・body= のメソッドを定義します。この関連は as: :record のポリモーフィック関連です。ポリモーフィック関連は ActiveStorage の attachments と同じく、record_type と record_id の2つの列で、いろいろなモデルの行を指せる関連です。dependent: :destroy も付いているので、記事を削除すると本文の行も削除されます。本文は articles テーブルの列ではなく action_text_rich_texts の行に入ります。1ファイルのアプリ（SQLite）で、危ない属性とタグを含む HTML とファイル1つを添付した本文を保存しました。

text.rb（抜粋）

実行結果（抜粋）

保存先：action_text_rich_texts の行は、name（属性の名前の body）、record_type と record_id（どのモデルのどの行の本文か）、body（HTML）の列を持ちます。1つのモデルに has_rich_text を2つ書いても、name で区別して同じテーブルに入ります。

添付：HTML の中の添付は blob を指す署名付きの ID（sgid）を持つ action-text-attachment の要素で表します。RichText は has_many_attached :embeds を持ち、保存の前に本文から blob を集めて embeds に入れます。そのため、active_storage_attachments には record_type が ActionText::RichText、name が embeds の行ができました。ファイルの本体と blob の行は Active Storage の仕組みのまま保存されます。

サニタイズ：onclick の属性や script のタグは、ページを開いた人のブラウザーで JavaScript を実行させるのに使えるので、ページに出す HTML から取り除きます。この処理をサニタイズと呼びます。body の列には onclick と script を含む HTML がそのまま保存されました。危ない属性とタグを取り除くのは表示のときで、to_s（ビューの <%= @article.body %>）は許可したタグと属性だけを残します。結果の HTML では onclick と script の要素が消え、script の中身の alert(1) は文字として残りました。raw や html_safe で body の HTML を直接出力すると、この処理を通りません。

表示の処理は、ActionText::ContentHelper の render_action_text_content が添付の部分を描画してから、sanitize_action_text_content で Rails::HTML4 の SafeListSanitizer に通します。許可するタグはサニタイザーの既定のタグに、action-text-attachment・figure・figcaption を加えたものです。

複数の記事を一覧に並べる画面では、記事ごとに本文や添付を読み込むと N+1 になることがあります。デモで3件の記事の本文を読むと、Article.all では action_text_rich_texts への SELECT が3回、Article.with_rich_text_body では record_id IN (?, ?, ?) の1回でした。添付も表示するなら with_rich_text_body_and_embeds を使います。書式が不要なら、本文は文字列の列と通常の入力欄で扱えます。

## まとめ（summary）

アプリケーションは SMTP の手順（EHLO・MAIL FROM・RCPT TO・DATA・QUIT）で送信用の SMTP サーバーにメールを渡し、そのサーバーが宛先のドメインのメールサーバーへ届けます。

メーラーはアクションでインスタンス変数を用意し、同じ名前のテキスト用と HTML 用のテンプレートから、2つの部分を持つ1通のメールを作ります。deliver_now はメールを作って送り終えるまで戻りません。

メーラーはコントローラーと同じ AbstractController::Base を継承し、テンプレートの形式ごとのパートからマルチパートのメールを作ります。

メーラーのメソッドは MessageDelivery を返すだけで、メッセージが必要になったときにアクションを実行します。

deliver_later は、メーラー名・アクション名・params（GlobalID）を MailDeliveryJob に入れ、実行時に描画して送ります。キューは load_defaults 6.1 以降は ActiveJob の既定のキューです。

file_field を含むフォームは multipart/form-data で送られ、ファイルは一時ファイルを持つ UploadedFile として届きます。一時ファイルは応答の後に消されるので、ディスクかクラウドのストレージに保存し、データベースに記録します。

ActiveStorage は blobs・attachments・variant_records の3つのテーブルを使い、添付の COMMIT の後に AnalyzeJob で解析します。一覧では with_attached_* で N+1 を避けます。

既定のリダイレクト方式では、期限の無い Rails の URL から、期限5分のストレージの URL にリダイレクトします。URL を知っていれば誰でも取得できます。

直接アップロードでは、先に画像を指定された URL に送り、あとで記事のフォームに signed_id を付けて送ります。S3 を使う場合、画像本体はブラウザーから S3 に届きます。

バリアントは最初の要求で変換され、その間 Puma のスレッドを使います。preprocessed: true で事前に変換できます。
