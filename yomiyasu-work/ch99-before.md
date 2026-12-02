# Rails の設定・環境・依存関係

設定値の置き場所を選び、同じコードが開発・テスト・本番で異なる動作をする理由を説明します。rails new した最小のアプリで、環境の切り替え、設定の読み込み順、credentials の暗号化、Gemfile.lock の変化を実行して確かめます。

- development・test・production の違いと、Rails.env が決まる手順を説明できる

- 共通設定・環境設定・initializer・config.x・config_for の読み込み順と使い分けを説明できる

- 環境変数と credentials を使い分け、環境別の credentials が読まれる条件を説明できる

- Gemfile と Gemfile.lock の役割、~> の範囲、bundle install・update・outdated の違いを説明できる

## 開発・テスト・本番の環境（environments）

記事を保存するモデルは、開発中に動かしても、テストを実行しても、本番で要求を受けても同じコードです。ただし、使うデータベースや、コードを書き換えたときの動作まで同じにする必要はありません。開発中は書き換えたコードがすぐ反映されるほうが便利で、本番では起動時にすべてのコードを読み込んで速く動くほうが望ましく、テストでは毎回同じ条件で実行できることが必要です。Rails はこの動作用途の違いを環境として区別します。

環境は名前で指定します。rails new したアプリには development・test・production の3つがあり、それぞれ config/environments/ に同じ名前の設定ファイルがあります。現在の環境は Rails.env で確認できます。Rails は環境変数の RAILS_ENV、なければ RACK_ENV を読み、どちらもなければ development にします。

railties/lib/rails.rb（74〜76行目）

この章の実験には、rails new demo --minimal で作り、SQLite を使う最小のアプリを使いました。Ruby 4.0.9・Rails 8.1.4.1・Bundler 4.0.20 の Docker コンテナで実行しています。環境ごとに、Rails.env と、Active Record が選んだデータベースを表示しました。

script/show_env.rb

環境を切り替えて実行した結果

Rails.env は文字列のように使え、production? のように環境名に ? を付けたメソッドで判定できます。local? は development と test のときに true を返します。環境変数を何も指定しないと development になり、RAILS_ENV がなければ RACK_ENV が使われました。bin/rails のコマンドでは -e でも指定できます。データベースは config/database.yml の環境名のキーから選ばれ、環境ごとに別のファイルになりました。

環境 | 用途 | 確認する設定 |

development | 作業中の変更を確かめる | コードの再読み込み、エラーの詳細表示、開発用 DB |

test | 自動テストの条件をそろえる | テスト用 DB、バックグラウンドジョブとメールのアダプター |

production | 利用者からの要求を受ける | 起動時の読み込み、詳細を公開しないエラー応答、外部サービスの接続先 |

図 12-1 環境ごとの一般的な用途表は生成直後の Rails アプリを読むための目安です。各プロジェクトで変更できます。設定値の実測は「環境ごとの設定」の節にあります。

環境ごとに enable_reloading や eager_load の値がどう変わるかは、第13章「環境ごとの設定」で3つの環境の値を並べて確かめています。この章では、値をどこに書き、どう選ぶかを扱います。

環境名は自分で増やせますが、名前を指定するだけでは動きません。RAILS_ENV=staging で起動すると、次のエラーになりました。

RAILS_ENV=staging bin/rails runner 'puts Rails.env' の出力（一部）

config/environments/staging.rb がないので eager_load が設定されず、database.yml にも staging のキーがありません。環境を増やすと、環境設定のファイル、データベースの設定、環境別の credentials、Gemfile のグループなど、環境名で分けたものすべてに項目が必要になります。本番の確認用のサーバーは、環境を増やさずに production として起動し、接続先や送信先を環境変数で本番と別にする方法もあります。どちらの場合も、確認用のアプリが本番のデータベースやメールの送信先に接続しないことを、接続先の名前で確かめます。

テストはレコードを作成し、終了時に変更を取り消したりテーブルを空にしたりします。接続先を誤ると、実際の利用者のデータを変更しかねません。環境を切り替えるコマンドでは Rails.env に加え、接続先のホストとデータベース名を確認します。

## 共通設定・環境設定・初期化処理（configuration）

Rails の設定は主に次の3か所に書きます。

config/application.rb：すべての環境に共通の設定。class Application < Rails::Application の本体に config.○○ = 値 の形で書きます。

config/environments/環境名.rb：その環境だけの設定。現在の環境と同じ名前のファイルだけが読まれ、application.rb と同じ項目を書いた場合はこちらの値が残ります。

config/initializers/*.rb：起動時に1回実行する初期化のファイル。すべての環境で実行されます。gem ごとの設定などをファイルに分けて置きます。

これらのファイルが実行される順序を確かめるため、デモのアプリの各ファイルに、アプリ独自の値 config.x.greeting を代入して表示する行を足しました。before_initialize・after_initialize・to_prepare は、初期化の決まった時点で実行するブロックを登録するメソッドです。

足した行（config/application.rb のクラス本体、development.rb、initializers/greeting.rb）

bin/rails runner script/show_env.rb の出力（development）

図 12-2 設定ファイルとフックが実行される順序上の実行結果をもとにした図です。各ファイルが初期化のどの処理の中で読まれるかは、起動の内部を扱う章で確かめています。

application.rb の値は development.rb で上書きされ、initializer の時点では上書き後の値が読めました。to_prepare は after_initialize より先に表示されています。注目するのは最後の行です。initializer で config.log_level = :warn を代入したので設定の値は :warn になりましたが、Rails.logger.level は debug を表す 0 のままでした。ロガーは環境設定のファイルを読んだ直後に作られ、そのときの log_level で決まります。initializer はその後に実行されるので、代入しても動いているロガーには反映されません。

このように、設定の項目には、読まれる時点が決まっているものがあります。ロガー、キャッシュストア、ミドルウェアの構成などは、initializer より前に使われるので、application.rb か環境設定のファイルに書きます。どの項目がどの時点で読まれるかは 第13章「設定ファイルが読まれる時点」で、initializer の並び順は 第13章「初期化処理の登録と並べ替え」で、railties のソースから確かめています。この章では、迷ったら application.rb と環境設定のファイルに書き、gem のクラスを設定するコードだけを initializer に置く、という目安で十分です。

initializer のファイルでは、ライブラリの設定や、アプリ全体で使うオブジェクトを登録します。初期化の途中でアプリケーションの自動再読み込みの対象のクラスを保持すると、ファイルを変更した後に古いクラスへの参照が残ることがあります。起動時に1回だけでよい処理と、再読み込みに合わせて行う処理を区別します。後者には to_prepare を使い、ブロックが複数回実行されても結果が壊れない書き方にします。

外部サービスと通信する設定を initializer に追加するときは、起動に通信が必要かを考えます。API の URL の読み取りと書式の検査だけを先に行い、実際の接続は要求を処理する時点に遅らせる設計もあります。この場合、配備時には設定の不足に気づけ、外部 API が一時的に応答しなくても、外部連携と無関係な要求はアプリケーションで処理できます。

## アプリ独自の設定：config.x と config_for（custom-config）

外部 API の URL やタイムアウトの秒数のように、アプリ独自の設定値を置く場所として、Rails は config.x を用意しています。config.x.delivery.timeout = 5 のように、x の後に任意の名前を2段まで続けて代入でき、どこからでも Rails.configuration.x.delivery.timeout で読めます。前の節の config.x.greeting もこの使い方でした。

値が多いときや、環境ごとに違うときは、YAML のファイルにまとめて config_for で読み込めます。config_for(:delivery) は config/delivery.yml を読み、shared のキーと現在の環境のキーを合わせたものを返します。

config/delivery.yml

config/application.rb のクラス本体に足した行と、script/show_config.rb

3つの環境で実行した結果

test では retries が shared の 2 から 0 に上書きされ、production では起動時に渡した DELIVERY_API_URL=https://delivery.example が入りました（図 12-3）。返り値は ActiveSupport::OrderedOptions で、ハッシュのキーをメソッドのように呼べます。存在しないキーを読むと例外にならずに nil が返り、config.x の未設定の名前は空の OrderedOptions を返しました。キー名を書き間違えても気づきにくいので、必須の値は missing! のように末尾に ! を付けて読むと、値が空のときに KeyError になります。最後の実行のように、production で環境変数を渡し忘れると base_url は nil になり、起動は成功します。

図 12-3 config_for が shared と環境のキーを合わせる上の config/delivery.yml と実行結果をもとにした図。shared と環境のキーは deep_merge で合わせるので、入れ子のハッシュも1段ずつ上書きされます。

最初は production の行を <%= ENV.fetch("DELIVERY_API_URL") %> と書いていました。fetch なら、本番で環境変数がないときに起動を止められると考えたためです。ところが、環境変数を渡さずに development で起動すると、次の例外で起動できませんでした。

production の行に ENV.fetch を書いたときの development の起動

config_for は、ファイル全体を ERB として評価してから YAML として読み、その後で現在の環境のキーを取り出します。そのため、production の行の ERB も development で実行されます。本番でだけ必須の値は、YAML の中では ENV[...] で読み、config/environments/production.rb か、その値を使う直前で ! 付きのメソッドや presence で確かめます。

config.x と config_for はどちらも設定をコードの中の1か所に集める機能です。値そのものを秘密にする機能はありません。YAML に API キーを書くとリポジトリに入るので、秘密の値は後の節の credentials か環境変数で渡します。

## load_defaults で既定値をそろえる（load-defaults）

Rails は新しいバージョンで、設定の既定値を変えることがあります。既定値をそのまま変えると、アップグレードしたアプリの動作が予告なく変わります。そこで Rails は、新しい既定値を config.load_defaults の引数のバージョンに結び付けています。rails new は application.rb に、生成したときの Rails のバージョンを書きます。

config/application.rb（rails new が書いた行）

load_defaults 8.1 は、8.1 で変わった既定値だけでなく、5.0 から 8.1 までの各バージョンの既定値を古い順に適用します。その仕組みは 第13章「アプリケーションクラスの定義と load_defaults」で railties のソースから読んでいます。ここでは、引数を 8.0 と 8.1 にしたときに値がどう違うかを、デモのアプリで比べました。application.rb の行を config.load_defaults ENV.fetch("DEFAULTS", "8.1") に変えて、development で実行しています。

DEFAULTS=8.0 と 8.1 で設定を表示した結果

8.1 では、パスの相対指定のリダイレクトを例外にする設定（action_on_path_relative_redirect）が :raise になり、JSON の応答で一部の文字をエスケープしない設定などが加わりました。yjit は、8.1 の既定値が !Rails.env.local? なので development では false です。8.0 で nil の項目は、load_defaults が値を設定せず、各フレームワークの古い動作のままになる項目です。

Rails をアップグレードするときは、load_defaults の数字を一度に上げず、次の順に進める方法が Rails のガイドで示されています。bin/rails app:update を実行すると、config/initializers/new_framework_defaults_8_1.rb のように、新しい既定値を1行ずつコメントにしたファイルが作られます。コメントを1つずつ外して動作を確かめ、すべて有効にできたら load_defaults の数字を上げてそのファイルを消します。数字を上げずに Rails のバージョンだけ上げた状態でも、アプリは古い既定値で動きます。そのまま長く放置すると、新しい既定値を前提にした gem や記事の説明と動作が合わなくなります。バージョンごとの違いは 付録Aにまとめています。

## 環境変数で値を渡す（env-vars）

環境変数はプロセスを起動するときに外から渡す名前と値の組です。シェルで DELIVERY_API_URL=https://… bin/rails server と書いたり、Docker の -e、systemd のユニットファイルの Environment=、配備ツールの設定で指定したりします。Ruby では ENV から読めます。同じコードとコンテナイメージを、環境変数だけ変えて検証用と本番用に使い分けられるので、接続先や外部サービスの URL を渡すのに向いています。

環境変数の値は常に文字列です。FEATURE_X=false と RETRY=3x を渡して、Ruby で読みました。

env_demo.rb と実行結果（docker run -e FEATURE_X=false -e RETRY=3x ruby:4.0 ruby env_demo.rb）

Ruby では nil と false 以外はすべて真なので、文字列の "false" は if で有効と判定されました。真偽値として使うときは ActiveModel::Type::Boolean のように、"false" や "0" を false にする変換を通します。to_i は "3x" を 3 にして誤りを隠すので、数値の検査には Integer(…, exception: false) を使い、nil なら起動を止めるといった扱いを決めます。ENV.fetch は、値がないときに例外を起こすか、2つ目の引数の既定値を返します。

既定値を付けるかどうかは、その値がないときに代わりの動作を許すかで決めます。開発環境で外部サービスの代わりにローカルの URL を使ってよいなら、既定値を付けます。本番で必須の値に既定値を付けると、渡し忘れても起動が成功し、最初の要求で誤った接続先に送ります。この場合は既定値を付けず、起動時に止めます。外部連携を使わないプロセス（ジョブの実行プロセスなど）も同じアプリを起動するなら、その連携を使う手前で検証する設計もあります。

config/environments/production.rb の設定ブロック内

データベースの接続先は DATABASE_URL でも渡せます。config/database.yml にも設定があるときは両方を合わせ、同じ項目は原則として URL 側が優先されます。url: を database.yml に明示して接続先を指定する方法もあります。実際にどちらが使われたかは、最後の「実際に適用された値を確かめる」の節の方法で確かめます。

環境変数を指定したこと自体で値が暗号化されるわけではありません。同じマシンで動く別のプロセスや、診断のために環境変数を一覧で出力する機能から、値が見えることがあります。API キーのような値を環境変数で渡す場合は、配備基盤の秘密管理サービスに保存し、ログや診断の出力に値が含まれる経路を確認します。接続先の URL に認証情報が含まれる場合、その URL も秘密として扱います。

## 秘密の値を credentials に置く（credentials）

Rails の credentials は秘密の値を暗号化したファイルに保存し、アプリの起動後に復号して読む機能です。暗号化したファイル（config/credentials.yml.enc）はリポジトリに入れ、復号の鍵（config/master.key）はリポジトリに入れずに配備環境へ別に渡します。rails new は両方を作ります。鍵のファイルは .gitignore に書いて、リポジトリに含めません。

credentials の中身と、暗号化したファイル（値の一部を省略）

credentials:show は鍵で復号した YAML を表示します。rails new の直後は、Cookie の署名や暗号化の鍵を作るための secret_key_base だけが入っています（第33章「secret_key_base と credentials」）。暗号化したファイルは、暗号文・初期化ベクトル・認証タグを -- でつないだ1行で、鍵がなければ中身を読めません。値を足すときは bin/rails credentials:edit を実行します。環境変数 EDITOR のエディターで復号した一時ファイルが開き、保存すると暗号化し直して .enc のファイルを更新します。

環境ごとに別の credentials も作れます。実験では、エディターの代わりに、一時ファイルの末尾に YAML を書き足す小さな Ruby スクリプトを EDITOR に指定しました。共通の credentials に delivery.api_key: global-key を、production 用に prod-key を足しています。

bin/rails credentials:edit --environment production の出力（一部）

production 用の鍵 config/credentials/production.key と、暗号化したファイル production.yml.enc が作られました。新しく作った production の credentials には、共通のものとは別の secret_key_base が入っていました。3つの環境で api_key と secret_key_base の先頭を表示しました。

各環境で credentials を読んだ結果

図 12-4 環境ごとに読む credentials のファイルと鍵上の実行結果と railties の credentials_defaults をもとにした図です。

production は production.yml.enc だけを読み、共通のファイルの値とは合わせませんでした。共通のファイルにだけ書いた値は、production からは読めません。secret_key_base も production 用のものに変わるので、共通のファイルから環境別のファイルに切り替えると、本番で発行済みの Cookie のセッションは復号できなくなり、利用者はログインし直します。

鍵のファイルを移動すると、例外が起きました。Rails は環境別の鍵のファイルがなければ config/master.key を使います。共通の鍵で production 用のファイルを復号しようとして、認証タグが合わずに失敗しています。誤った鍵を RAILS_MASTER_KEY で渡したときも同じ例外です。どちらの場合も「鍵が見つからない」という表示にならないので、InvalidMessage を見たら、使われた鍵のファイルと環境変数を確かめます。

railties/lib/rails/application/configuration.rb（643〜650行目）

本番の secret_key_base は、環境変数 SECRET_KEY_BASE があればそれを、なければ credentials の値を使います。development と test でどちらもなければ、Rails が tmp/local_secret.txt に作った値を使います。

暗号化したファイルと鍵を同じ場所に置くと、その場所にアクセスできる人が復号できます。リポジトリを読める人と本番の鍵を持つ人の範囲を分けたいなら、環境別の credentials にして、本番の鍵だけを配備環境に渡します。秘密を誤ってログやリポジトリに出したときは、記録を削除してもすでに読み取られた値を使えます。値を失効させ、新しい値に更新してから、古い値で接続できないことを確認します。アプリ側で扱う秘密の範囲は 第33章「secret_key_base と credentials」で扱います。

## Gemfile と Gemfile.lock（dependencies）

Ruby のライブラリを配る単位をgemと呼びます。Gemfile には Rails やデータベースのアダプターなど、アプリが直接使う gem と、許すバージョンの範囲を書きます。Bundler は、各 gem がさらに必要とする gem の条件も調べ、すべての条件を満たすバージョンの組み合わせを決めます。決めた結果を書いたファイルが Gemfile.lock です。require と bundle exec が読み込みパスをどう変えるかは 第13章「gem と Bundler と require」で扱います。

Gemfile（rails new demo --minimal が作ったもの。コメントを省略）

gem の後ろは gem の名前と、使ってよいバージョンの条件です。条件を書かない propshaft はどのバージョンでもよいという意味です。platforms: は、その gem を入れる Ruby の実装や OS を絞ります。tzinfo-data はタイムゾーンの情報を持たない Windows などでだけ使います。group は用途で gem を分け、require: は Bundler.require が gem を読み込むときのファイル名を指定します。

Gemfile に書いたのは6個ですが、bundle install が作った Gemfile.lock には、依存する gem を含めて90行の gem が並びました。

Gemfile.lock（抜粋）

図 12-5 Gemfile と Gemfile.lock の構造デモのアプリの Gemfile と Gemfile.lock をもとにした図です。

GEM の specs では、字下げが4つの行が選ばれた gem とそのバージョン、6つの行がその gem の依存の条件です。puma 8.0.2 は nio4r の 2.x を必要とし、選ばれた nio4r の行は別にあります。PLATFORMS はどの OS と CPU 向けに解決したかの一覧です。DEPENDENCIES は Gemfile の指定の写しで、Gemfile が変わったかを Bundler が判定するのに使います。CHECKSUMS には gem のファイルのハッシュ値が入り、ダウンロードした gem が記録と同じ内容かを確かめます。

アプリでは、開発・CI・配備で同じ組み合わせを使えるよう、Gemfile と Gemfile.lock の両方をリポジトリに入れます。ロックファイルが有効な状態で bundle install すると、新しいバージョンが公開されていても、ロック済みの組み合わせをインストールします。開発者のマシンが macOS の arm64、本番が Linux の x86_64 のように異なる場合は、PLATFORMS に両方があるかを確かめます。足りないときは bundle lock --add-platform x86_64-linux のように追加します。

ロックファイルで gem の組み合わせは固定できますが、それだけで Ruby 本体が同じになるわけではありません。.ruby-version（デモでは ruby-4.0.9）を読むバージョン管理ツールや、コンテナイメージの指定で Ruby をそろえます。C で書かれた拡張を含む gem では、ビルドに必要なライブラリの有無も配備の成否に関わります。bundle install の失敗を調べるときは、依存関係を解けない場合と、決めた gem を対象環境でインストールできない場合を区別します。

開発用やテスト用の gem は、本番で読み込む必要がないことがあります。グループを指定しても本番のインストールから外れるとは限りません。インストール時の without 設定（BUNDLE_WITHOUT=development:test など）と、起動時に Bundler.require(*Rails.groups) がどのグループを読み込むかの両方を確認します。

## バージョンの指定と ~>（versions）

gem のバージョンは 8.1.4.1 のように、点で区切った数字の並びです。多くの gem は先頭から順にメジャー・マイナー・パッチと呼ぶセマンティックバージョニングの考え方に沿って番号を付けます。互換性のない変更でメジャーを、機能の追加でマイナーを、不具合の修正でパッチを上げます。ただし、これは gem の作者の約束で、RubyGems が強制するものではありません。Rails のように4つ目の数字を使う gem もあります。

Gemfile の条件で最もよく使うのが ~> です。~> 8.1.4 は「8.1.4 以上、最後の数字を除いた 8.1 の次の 8.2 未満」を表し、悲観的なバージョン制約とも呼ばれます。デモのアプリで、4つの条件を7つのバージョンに当てはめました。

script/requirement.rb と実行結果

図 12-6 バージョンの条件が許す範囲上の実行結果を数直線に並べた図です。目盛りの間隔はバージョンの差の大きさを表しません。

~> 8.1 は数字が2つなので、最後の 1 を除いた 8 の次の 9.0 未満まで許し、8.2.0 も含みました。~> 8.1.4 は 8.2 未満なので、8.1 の範囲のパッチだけを受け入れます。rails new が書く "~> 8.1.4", ">= 8.1.4.1" は、2つの条件の両方を満たすバージョン、つまり 8.1.4.1 以上 8.2 未満です。~> 8.1.4.0 のように数字を1つ増やすと、範囲は 8.1.5 未満に狭まります。数字の個数で範囲が変わるので、~> を書くときは、最後の数字を除いた部分が上限を決めることを確かめます。

条件の書き方は、その gem のバージョンの付け方と、更新のときにどこまで確かめるかで決めます。Rails 本体のように、マイナーバージョンの更新で設定やアップグレードの作業が要るものは、~> 8.1.4 のようにマイナーまで固定します。条件を書かない gem や >= 5.0 だけの gem は、bundle update で大きく上がることがあります。次の節の実験では、">= 5.0" を指定した puma が、8.0 から 8.1 に上がりました。

## bundle install・update・outdated の違い（bundle-commands）

Bundler の主なコマンドは、ロックファイルを書き換えるかどうかで分かれます。bundle install は Gemfile.lock に記録された組み合わせをインストールし、Gemfile が変わった部分だけを解決し直します。bundle update は、指定した gem（指定しなければすべて）を、Gemfile の条件の範囲で新しいバージョンに解決し直します。bundle outdated は何も変えずに、新しいバージョンがある gem を一覧にします。

Gemfile に gem "faraday", "~> 2.14.0" を足して bundle install すると、faraday と、それが必要とする2つの gem がロックファイルに加わりました。ほかの gem のバージョンは変わっていません。

gem を1つ足した bundle install と、Gemfile.lock の差分（CHECKSUMS を省略）

CI や本番の配備では、ロックファイルを書き換えないことを保証したい場面があります。BUNDLE_FROZEN=true（または bundle config set frozen true）を設定すると、Gemfile とロックファイルが合わないときに Bundler は解決をせずに止まります。faraday を足した Gemfile を、元のロックファイルのまま試しました。

BUNDLE_FROZEN=true bundle install の出力

終了コードは 16 で、CI はここで失敗として止まります。ロックファイルの更新を忘れたまま Gemfile だけを変えたコミットを、配備の前に見つけられます。

次に、デモのアプリで更新できる gem を調べました。

bundle outdated と bundle outdated --only-explicit の出力（2026年11月27日に実行）

Requested の列に Gemfile の条件が出る puma は Gemfile に直接書いた gem で、ほかの3つは依存で入った gem です。--only-explicit を付けると、Gemfile に書いた gem だけに絞れます。古いものがあると終了コードは 1 になりました。続けて、bundle update の範囲の指定を変えて実行し、毎回ロックファイルを元に戻して差分を比べました。

コマンド | puma | nio4r | rack | marcel |

bundle install（Gemfile を変えない） | 8.0.2 | 2.7.4 | 3.2.8 | 1.2.1 |

bundle update --conservative puma | 8.1.3 | 2.7.4 | 3.2.8 | 1.2.1 |

bundle update puma | 8.1.3 | 2.7.5 | 3.2.8 | 1.2.1 |

bundle update --patch | 8.0.5 | 2.7.5 | 3.2.9 | 1.2.1 |

bundle update（すべて） | 8.1.3 | 2.7.5 | 3.2.9 | 1.2.1 |

図 12-7 bundle update の指定とロックファイルの変化デモのアプリで、同じ Gemfile.lock から始めて実行した結果です。

bundle update puma は puma だけでなく、puma が依存する nio4r も上げました。依存する gem も更新の対象にするためです。--conservative を付けると、名前を指定した gem だけを上げ、共有する依存は条件を満たす限り元のままにします。--patch はすべての gem をパッチの範囲だけで上げるので、puma は 8.1.3 ではなく 8.0.5 になりました。marcel は bundle outdated で 2.1.0 が出ていましたが、どの更新でも 1.2.1 のままでした。Gemfile.lock を見ると、activestorage 8.1.4.1 が marcel (~> 1.0) を必要としています。最新のバージョンが一覧に出ても、依存の条件が許さなければ更新されません。

更新の作業では、範囲を絞ったコマンドから使います。セキュリティの修正を取り込むだけなら、対象の gem を --conservative で上げ、差分がその gem だけであることを確かめます。まとめて上げるときは、ロックファイルの差分でバージョンが上がった gem を一覧にし、各 gem の変更履歴を読み、関連する機能のテストを実行します。bundle update を引数なしで実行すると多くの gem が同時に変わり、不具合が出たときに原因の gem を絞り込みにくくなります。

## 実際に適用された値を確かめる（verify）

「設定ファイルに値がある」と「実行中のプロセスがその値を使う」は別の事実です。設定の節で見た log_level のように、設定の値が変わっても、動いているオブジェクトに反映されないこともあります。本番の設定を変更するときは、どのプロセスに値を渡したか、起動時にだけ読む設定か、再起動や配備が済んだかを確かめます。アプリケーションサーバーとジョブの実行プロセスは別々に起動する場合があるので、どちらにも必要な設定を配ります。調査で値を表示する場合は、秘密の値の中身を表示する代わりに「設定あり」といった判定だけを記録できます。

依存関係と環境の確認

bundle check は Gemfile.lock の gem がすべてインストールされているかを調べます。デモでは The Gemfile's dependencies are satisfied と表示されました。rails runner は Rails を起動して短い Ruby コードを実行します。本番の実行と同じ設定を読んでいるかを調べる際は、別のシェルで値を確認するだけでなく、本番プロセスと同じ環境変数や実行ユーザーを使っているかも確認します。

環境名と接続先を別々に確認する

デモのアプリでテスト環境の接続設定を比べます。config/database.yml の test: は storage/test.sqlite3 を指しています。先頭のコマンドは実行するプロセスの環境から DATABASE_URL を外し、次のコマンドは別のファイルを指す URL を渡します。

環境名、アダプター、データベース名を表示する

どちらも環境名は test です。2つ目では DATABASE_URL に指定したファイルが接続先に選ばれました。この方法で分かるのは Active Record が選んだ設定で、実際に接続できるかは DB を使う処理を別に実行して確かめます。本番の調査で出力する項目も、接続パスワードなどを含まないものに絞ります。

この章で確かめた、設定の値が決まる順を図 12-8 にまとめます。段階 1〜6 は development で1回起動したときの順序で、段階を進めると各時点で4つの値がどう変わるかを確かめられます。段階 7・8 には秘密の値と接続先を読むときに探す候補とその順番を示しました。

load_defaults

application.rb

development.rb

ロガーを作る

initializers

after_initialize

credentials

環境変数

application.rb のクラス本体の先頭で config.load_defaults 8.1 を呼ぶと、5.0 から 8.1 までの各バージョンの既定値が古い順に適用されます。yjit は 7.2 の既定値で true になり、8.1 の既定値 !Rails.env.local? で false に変わります。log_level は Rails の初期値の :debug のままです。

前の段階1 / 8次の段階

図 12-8 設定の値が決まる順（段階送り）この章の実行結果（development の起動の順序と値、production の credentials、test の接続先）と、railties の credentials_defaults・secret_key_base、Active Support の EncryptedFile#key をもとにした概念モデルです。実際の起動ではこれらの段階の間に gem やフレームワークの初期化も多数実行されます。段階 7・8 で強調した候補はこの章の実行で使われたもので、渡した環境変数やファイルの有無によって変わります。

本番用の外部 API の URL をテストが使ってしまう事例では、テストでも読める本番の秘密を先に減らせます。環境別の credentials にすれば、test 環境は production の鍵を持たないので、本番の API キーを読めません。テスト環境では呼び出しを偽のクライアントに差し替え、少数の連携テストだけを専用環境で動かす方法があります。通信の境界を差し替える方法は 外部 API を使うコードの検証につながります。

設定を変えた後に動作を確かめる際は、配備のログでどの設定が適用されたかを追えるようにします。実行環境、アプリのバージョン、秘密を含まない接続先の識別名などがあると、同じ URL への要求が異なる結果を返す理由を調べられます。開発環境のログで設定を確認できても、別のプロセスの実行状態までは分かりません。

## 判断基準とトレードオフ（judgment）

設定値の置き場所は、値が秘密か、環境ごとに変わるか、誰がいつ変えるかで選びます。次の表はこの章で扱った置き場所を比べたものです。

値の例 | 置き場所 | 変える方法と代償 |

処理の既定値（タイムアウトの秒数など） | application.rb、config.x、config_for の shared | コードレビューして配備。変更履歴が残る |

環境ごとに違うが秘密でない値（開発用の URL など） | 環境設定のファイル、config_for の環境のキー | 同上。本番の値をリポジトリに書くと、検証用の環境と取り違えやすい |

配備先ごとに違う接続先 | 環境変数 | 配備基盤の設定を変えて再起動。値は文字列で、渡し忘れの検査が要る |

API キー・パスワード | credentials（環境別）、または配備基盤の秘密管理 | 新しいキーを配備し、古いキーを失効。credentials は鍵の管理が要る |

gem のバージョン | Gemfile と Gemfile.lock | bundle update と差分の確認。範囲を広げると更新の影響も広がる |

図 12-9 値の性質と置き場所一般的な目安です。暗号化したファイルを保存する場合も、復号の鍵の発行・配備・失効を管理します。

credentials と環境変数は、秘密の値の置き場所としてどちらも使えます。credentials は値がリポジトリに入るので、どの値をいつ変えたかがコミットの履歴に残り、配備基盤に渡すのは鍵1つで済みます。その代わり、値を変えるにはコミットと配備が必要で、鍵を持つ人は全部の値を読めます。環境変数や配備基盤の秘密管理は、コードを配備し直さずに値だけを入れ替えられ、値ごとに読める人を分けられます。その代わり、どの値がどこに設定されているかがリポジトリから見えないので、必須の値の一覧を README や起動時の検査で示します。

環境別の credentials は、開発者が本番の秘密を読めないようにしたいときに使います。共通の credentials だけなら鍵が1つで済みますが、その鍵を持つ開発者は本番の API キーも読めます。前の節で見たように、環境別にすると共通の値は読まれないので、production 用のファイルに必要な値をすべて書きます。

依存関係の更新は頻度と1回の幅のどちらを取るかの判断です。こまめに範囲を絞って更新すると1回の差分は小さく、原因を絞り込みやすくなりますが、更新する回数は増えます。まとめて更新すると作業の回数は減りますが、メジャーバージョンをまたぐ変更が重なり、Rails 本体のアップグレードのように load_defaults の見直しまで必要になることがあります。どちらの場合も、ロックファイルの差分をレビューの対象にし、CI では frozen の設定でロックファイルとの不一致を止めます。

## 関連する章（related）

この章では設定と依存関係の使い方と判断を扱いました。起動の内部や、秘密の値の扱いの詳細はほかの章にあります。

第13章「環境ごとの設定」：3つの環境で設定の値を実測し、並べて比べます。

第13章「gem と Bundler と require」：require と bundle exec が読み込みパスに何を加えるかを確かめます。

第13章「アプリケーションクラスの定義と load_defaults」：load_defaults が各バージョンの既定値を順に適用する仕組みを読みます。

第13章「設定ファイルが読まれる時点」と第13章「初期化処理の登録と並べ替え」：設定ファイルが初期化のどの時点で読まれるかを、railties のソースで追います。

第33章「secret_key_base と credentials」：secret_key_base から Cookie の暗号化の鍵を作る仕組みを扱います。

第30章「テストで相手の応答を制御する」：外部 API の接続先をテストで差し替えます。

付録A：Rails のバージョンごとの違いをまとめています。
