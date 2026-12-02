# Rails の起動と初期化

bin/rails server を実行してから、最初の記事を表示できるまでに何が準備されるのでしょうか。ファイルを読み込む順をたどり、自分の設定がいつアプリケーションに反映されるかを確かめます。

- 起動時に一度だけ行う準備と、要求のたびに動く処理を区別できる

- Gemfile.lock と環境別の設定ファイルが、それぞれ何を決めるかを説明できる

- gem とアプリが登録した初期化処理の順を追い、必要なクラスが読み込まれてから設定を適用できる

## bin/rails server を実行したときに起きること（boot-overview）

bin/rails server を実行してから、要求を受け付けられるようになるまでの間に、Rails は次の3つの準備をします。

使う gem（インストールして使う Ruby のライブラリ）の一覧を確かめる。

Rails 本体と gem のファイル、アプリケーションの設定のファイルを読み込む。

設定の値に沿って、ログの出力先、キャッシュの保存先、ミドルウェアの並びなどを用意する。

準備が終わると Puma が要求を待ち始め、要求が届くたびに Rails のコードを呼びます（第11章「Web サーバーが受け持つこと」）。どの要求の処理にも同じ準備が要るので、準備は起動時に1回だけ行い、要求ごとには繰り返しません。

準備が起動時に1回だけ行われることを確かめるため、デモのアプリケーションのコピーに、1行だけ表示する初期化ファイルを置いて起動しました。初期化ファイルは config/initializers ディレクトリに置く、起動時に実行される Ruby のファイルです（「環境ごとの設定」の節）。起動した後、curl で記事のページを2回要求しました。

config/initializers/basics07.rb（検証用）

bin/rails server の出力（Rails 8.1.4.1・Puma 8.0.2。SQL のログなどを省略）

[basics07] の行は、Puma が Listening on を表示して要求を受け付け始める前に1回だけ出ています。その後の2件の要求（Started GET から Completed まで）では出ていません。初期化ファイルは起動時に実行され、要求のたびには実行されないことが分かります。

次に、3つの準備にかかる時間を段階ごとに測りました。3つの準備は、それぞれ config/boot.rb、config/application.rb、Rails.application.initialize! が受け持ちます。次のスクリプトはこの3つを順に呼び、1つ終わるたびに経過時間と、読み込み済みのファイルの数を表示します。Puma は起動しません。$LOADED_FEATURES は、require で読み込んだファイルの一覧を入れた配列で、その要素の数で読み込んだファイルの数が分かります。

boot_steps07.rb（デモのアプリケーションのディレクトリに置いて ruby boot_steps07.rb で実行）

実行結果（開発環境。時間は実行のたびに変わる）

config/boot.rb では、Bundler という gem が、使う gem の一覧を確かめ、それらの gem のファイルを require で読み込めるようにします。config/application.rb では、Rails 本体と Gemfile に書いた gem のファイルを読み込みます。読み込んだファイルが約1000個増えた、いちばん大きな段階です。Rails.application.initialize! は、読み込んだ機能を設定の値に沿って使える状態にするメソッドです。ログの出力先やミドルウェアの並びはここで決まり、環境ごとの設定ファイルや初期化ファイルもここで読み込まれます（図 13-1）。bin/rails server はこの3つの段階の後に Puma を起動して要求を待ちます。次の節では、最初の2つの段階に関わる gem と Bundler を見ます。

図 13-1 起動から要求の受け付けまで上の2つの実行結果をもとにした図。秒と個数は開発環境での実測値。

## gem と Bundler と require（gems）

インストールした gem は gem とバージョンごとのディレクトリに置かれ、その中の lib ディレクトリに Ruby のファイルが入っています。デモで使う Rack 3.2.8 の場所は /work/gems/gems/rack-3.2.8 です。1台のコンピューターに、同じ gem の複数のバージョンがインストールされていることもあります。そこで Rails は起動時に、Gemfile.lock（Bundler が決めた gem とバージョンの一覧）に書かれたバージョンの gem だけを読み込めるようにします。Gemfile の指定と Gemfile.lock の管理は 第12章 で扱います。

Ruby のプログラムからライブラリを使うには require を呼びます。require "rack" は読み込みパス（$LOAD_PATHという配列に入ったディレクトリの一覧）から rack.rb を探して実行し、true を返します。同じファイルが読み込み済みなら、もう一度は実行せずに false を返します。require の戻り値と、読み込む前の $LOAD_PATH を確かめるため、次のスクリプトを、そのままの ruby と、Bundler の bundle exec を付けた場合とで実行しました。

require07.rb

実行結果（Ruby 4.0.9・Bundler 4.0.20）

どちらも、1回目の require が true、2回目が false を返し、読み込んだ後は Rack という定数（クラスやモジュールの名前）が使えるようになりました。違いは読み込む前の $LOAD_PATH です。ruby だけで実行したときは rack の lib ディレクトリが入っておらず、require の時点で RubyGems（Ruby に付属する gem の管理の仕組み）がインストール済みの gem から rack を探して加えました。bundle exec を付けると、実行を始める前から入っていました。

bundle exec が加えるディレクトリは、Gemfile と Gemfile.lock で決まります。Gemfile はアプリケーションが使う gem を書くファイルで、デモでは16個の gem を書いています。

Gemfile（デモ。先頭の一部）

Bundler は Gemfile の条件を満たすバージョンを選び、Gemfile.lock に記録します。字下げを見ると、どの gem が別の gem を必要とするかが分かります。

Gemfile.lock（デモ。一部を抜き出し）

字下げが1段の行が gem とそのバージョン、2段の行はその gem が依存する gem です。puma 8.0.2 は nio4r を、rails 8.1.4.1 は同じバージョンの actioncable や railties などを必要とします。Gemfile には16個しか書いていませんが、bundle list で数えると、依存する gem を含めて90個でした。

bundle exec は、この90個の gem について、Gemfile.lock に書かれたバージョンのディレクトリを $LOAD_PATH に加えてから、コマンドを実行します。Ruby のプログラムの中で require "bundler/setup" を呼んでも、同じ準備がされます。デモで $LOAD_PATH の要素を数えると、ruby だけでは8個、bundle exec では113個でした。

Gemfile.lock に無い gem は、インストールされていても使えません。Ruby 4.0 に付属する csv で確かめました。

Gemfile.lock に無い gem を require する（エラーの表示は一部を省略）

ruby だけで実行すると csv を読み込めましたが、bundle exec を付けると LoadError になりました。このように Bundler は、使える gem を Gemfile.lock に書かれた gem とバージョンに限ります（図 13-2）。Gemfile.lock を Git などで共有しておけば、開発者の手元でも本番のサーバーでも同じバージョンの gem が使われます。Rails では、config/boot.rb の require "bundler/setup" がこの準備をし、config/application.rb の Bundler.require(*Rails.groups) が Gemfile の gem をまとめて require します。そのため、アプリケーションのコードに require "sidekiq" のように書かなくても、Gemfile に書いた gem のクラスを使えます。どのファイルがどの順に読み込まれるかは「起動時に読み込まれるファイル」の節で見ます。

図 13-2 Gemfile から require までデモのアプリケーション（Bundler 4.0.20）での数をもとにした図。

## 環境ごとの設定（environments）

Rails は1つのアプリケーションを、目的に合わせて3つの環境で動かします。開発者が手元でコードを書きながら動かす development、自動テストを実行するときの test、利用者に使ってもらう本番の production です。今の環境は Rails.env で分かります。環境は環境変数（プログラムの外から渡す設定の値）の RAILS_ENV か、コマンドの -e で選び、bin/rails server の既定は development です。

環境によって何が変わるかを確かめるため、設定の値を表示するスクリプトを、bin/rails runner（アプリケーションを読み込んでから Ruby のコードを実行するコマンド）で3つの環境で実行しました。

env_values07.rb

設定 | development | test | production | 意味 |

enable_reloading | true | false | false | コードを変えたら、次の要求から反映する（第14章） |

eager_load | false | false | true | 起動時にアプリケーションのクラスをまとめて読み込む（第14章） |

consider_all_requests_local | true | true | false | 例外が起きたとき、詳しい内容をエラーの画面に出す |

log_level | debug | debug | info | ログに出す内容の細かさ。debug は SQL なども出す |

force_ssl | false | false | true | HTTP の要求を HTTPS（暗号化した HTTP）へ移動させる（第11章「Rails のミドルウェアスタック」） |

開発中はコードを書き換えてすぐに試せるように、本番では速く安全に動くように、値が分けられています。これらの値は次の3か所で決めます。

config/application.rb：すべての環境に共通の設定。

config/environments/development.rb・test.rb・production.rb：その環境だけの設定。選んだ環境の名前のファイルだけが読み込まれ、application.rb と同じ設定を書いた場合はこちらが優先されます。

config/initializers/*.rb：起動時に1回実行する初期化ファイル。すべての環境で実行されます。gem ごとの設定などをファイルに分けて置きます。

rails new が作る production.rb の先頭は次のとおりです。コメントにも、application.rb の設定より優先されることが書かれています。

config/environments/production.rb（デモ。先頭の一部）

「bin/rails server を実行したときに起きること」の節の basics07.rb は、test と production で runner を実行したときにも [basics07] … （環境: test）、（環境: production） と表示され、どの環境でも実行されることを確かめられました（図 13-3）。

図 13-3 環境ごとに使われる設定ファイルデモのアプリケーション（Rails 8.1.4.1）での値。test の eager_load は、環境変数 CI があると true になる。

ここまでで、起動の3つの段階と、そこで読み込まれる設定ファイルの役割を見ました。次の節からは、起動したときにどのファイルがどの順に読み込まれ、初期化の処理がどう並べられるかを、Rails のソースコードとともに追います。

## 起動時に読み込まれるファイル（boot-files）

「bin/rails server を実行したときに起きること」の節で見た3つの段階は、それぞれ決まったファイルで行われます。 config/boot.rb が Bundler を準備し、config/application.rb が gem を読み込み、config/environment.rb が Rails.application.initialize! を呼びます。 この節では、Puma が起動するときに、これらのファイルがどの順に読み込まれるかを追います。 起動中に例外が出たときや、gem のクラスが本番環境でだけ見つからないときは、この順を知っていれば、どのファイルのどの段階で問題が起きたかを絞り込めます。

本番環境では、Puma を bin/rails server からではなく、bundle exec puma -C config/puma.rb のように直接起動することがあります。bundle exec は「gem と Bundler と require」の節で見たとおり、Gemfile.lock の gem だけを使える状態でコマンドを実行します。-C は Puma の設定ファイルを指定するオプションです。config.ru は、Web サーバーが起動時に読み込み、どの Rack アプリケーションを動かすかを決める Ruby のファイルです（第11章「Rack の取り決め」）。

このように Puma を直接起動すると、Puma は設定ファイルを読んだ後に config.ru を評価（Ruby のコードとして実行）します（第11章）。そこから Rails のファイルが図 13-4 の順に読み込まれます。

図 13-4 起動時のファイルの読み込み順Rails 8.1.4.1 の rails new が生成するファイルに沿った順。1と9は Puma が評価する config.ru の中、8が初期化処理の本体。

生成されるファイルの中身は次のとおりです（コメントを除く）。図 13-4 の番号と見比べながら、config.ru から順に読みます。

config.ru

config/environment.rb

config/boot.rb

config/application.rb（デモ）

require_relative は、その行を書いたファイルの場所を起点にした相対パスでファイルを読み込むメソッドです。require と同じく、読み込み済みのファイルはもう一度実行しません。config.ru の1行目が environment.rb を、environment.rb の1行目が application.rb を、application.rb の1行目が boot.rb を読み込みます。3つのファイルは1行目で次のファイルを読み込み、その読み込みが終わってから2行目に進みます。そのため、2行目以降が実行される順は boot.rb、application.rb、environment.rb、config.ru です。図 13-4 の4番から9番がこの順に当たります。

boot.rb の1行目は、環境変数 BUNDLE_GEMFILE が設定されていないときに、アプリケーションの Gemfile の絶対パスを入れます（||= は、左辺が nil か false のときだけ代入する書き方です）。Bundler は、この環境変数に書かれたパスの Gemfile を使います。

bundler/setup は Gemfile.lock に書かれたバージョンの gem だけが require できるように読み込みパス（$LOAD_PATH）を設定します。bootsnap/setup はファイルの検索結果やコンパイル結果をキャッシュ（一度求めた結果を保存して、次から使い回すこと）して起動を速くします。

application.rb は、boot.rb を読み込んだ後に Rails のフレームワークを読み込みます。フレームワークは、ActiveRecord（DB を扱う）や ActionController（コントローラーを動かす）のように、Rails を機能ごとに分けた gem です（第2章「Rails を構成する gem」）。rails new の既定の application.rb には require "rails/all" と書かれ、ActiveRecord・ActiveStorage・ActionController・ActionView・ActionMailer・ActiveJob・ActionCable などの Railtie や Engine を定義するファイルを順に require します。Railtie と Engine は、フレームワークや gem が起動時の処理と設定を Rails に登録するためのクラスで、次の節で説明します。デモのアプリケーションは Rails のフレームワークの一部を外して作ったので（第2章「基準バージョンと Rails 7.2 との違いの示し方」）、使うフレームワークのファイルを1つずつ require しています。

続く Bundler.require(*Rails.groups) は、Gemfile のうち default グループと現在の環境のグループの gem を require します。sidekiq のような gem が自分の Railtie を定義するのはこの時点です。

グループは Gemfile の中で gem をどの環境で使うかを分ける書き方です。Rails.groups は、development で起動したときは [:default, "development"] を返します（railties/lib/rails.rb の 113〜122 行目）。次の Gemfile では、puma はどの環境でも require され、debug は development と test でだけ require されます。require: false を付けた gem は、どの環境でも Bundler.require の対象になりません。

Gemfile のグループの例（説明用）

手元では動くコードが、本番で NameError: uninitialized constant になることがあります。そのときは、使っている gem が Gemfile の group :development の中に入っていないか、require: false が付いていないかを確かめます。production で起動すると Rails.groups に development が入らないので、その gem は require されず、gem のクラスの定数が定義されません。

application.rb の class Application の中の3行は設定です。load_defaults は「アプリケーションクラスの定義と load_defaults」の節で扱います。autoload_lib は lib ディレクトリのクラスを自動で読み込む対象に加える設定です（第14章）。config.generators.system_tests = nil は、bin/rails generate がシステムテストのファイルを作らないようにします。

bin/rails server で起動した場合は、ファイルを読み込む順が少し違います。まず bin/rails が config/boot.rb を読み込みます。次に、サーバーを起動するコマンドが Rails::Server のオブジェクトを作り、config/application.rb を require してからサーバーを起動します。Rails::Server は Rack アプリケーションを Web サーバーで起動する Rackup::Server（rackup gem のクラス）のサブクラスです。サーバーが config.ru を評価した後は図 13-4 の2番に進みます。boot.rb と application.rb は読み込み済みなので、environment.rb の1行目の require_relative はファイルを実行せずに戻り、8番の initialize! に進みます。

## Railtie・Engine・Application（railtie）

Rails のフレームワークや、Gemfile に追加した gem の多くは、起動時に実行したい処理を持っています。 たとえば DB を扱う ActiveRecord は、アプリケーションが config.active_record に書いた設定を、ActiveRecord::Base に渡す処理を持っています。 こうした処理をアプリケーションのコードから1つずつ呼ぶ方式にすると、gem を追加するたびに起動のコードも書き足す必要があります。 Rails では、gem の側が Railtie というクラスを使って、自分の設定や起動時の処理を Rails に登録できます。 アプリケーションの側は gem を Gemfile に追加するだけで、登録された処理が起動時に実行されます。

Railtie は、gem やフレームワークが Rails の初期化に処理を追加するためのクラスです。Railtie のサブクラスは、起動時に実行する処理を、名前を付けて登録できます。これを初期化処理（initializer）と呼びます。このほか、設定の項目（config）、rake タスク（bin/rails db:migrate のようにコマンドで実行する処理）、ジェネレーター（bin/rails generate でファイルを作る機能）、コンソールやサーバーの起動時に実行するブロックも登録できます。

Engine は Railtie のサブクラスで、Railtie の機能に加えて、アプリケーションと同じように app/ や config/routes.rb を持てます。gem の中にコントローラーやビュー、ルートを入れて配るときに使います。アプリケーション本体の Rails::Application も Engine のサブクラスです。3つは継承の関係にあるので、初期化処理を登録して実行する仕組みを共有しています。

Railtie という名前を知らなくても、次の所ですでに Railtie を使っています。

config/application.rb の require "rails/all"（デモでは require "active_record/railtie" などの8行）は、各フレームワークの Railtie や Engine を定義するファイルを読み込みます。

config/application.rb や config/environments のファイルに書く config.active_record.… や config.action_mailer.… は、それぞれのフレームワークの Railtie が用意した設定です。

Gemfile に gem を足すだけで、その gem の設定や rake タスクが使えるようになるのは、gem が Railtie を定義していて、Bundler.require のときにそのファイルが読み込まれるためです。

config/application.rb の class Application < Rails::Application は、アプリケーション自身を Engine の一種として定義しています。アプリケーションの app/ や config/routes.rb は、Engine から継承した仕組みで読み込まれます。

gem が Railtie を定義するコードは、次のような形です。クラス本体に書いた config.… の行はファイルを require した時点で実行され、initializer と rake_tasks に渡したブロックは、登録だけされて後で実行されます。

gem が定義する Railtie の例（説明用。my_gem という架空の gem）

アプリケーションの側では、config/application.rb か config/environments のファイルに config.my_gem.enabled = false と書くと、この gem の設定を変えられます。gem の初期化メソッドをアプリケーションのコードから呼ぶ行は要りません。config/initializers のファイルに書いた場合にこの例で反映されない理由は、「設定ファイルが読まれる時点」の節で説明します。Engine の例として、Rails ガイドは認証の機能を提供する Devise を挙げています。Engine の gem の app/controllers や app/views に入っているコントローラーやビューは、アプリケーションのものと同じように使えます。

図 13-5 Railtie・Engine・Application のクラス階層デモのアプリケーション（rails/all のうち ActionMailbox・ActionText などを除いたものと propshaft を読み込む構成）で読み込まれた Railtie の一部。ActionView::Railtie は名前に反して Engine のサブクラスである。

Railtie のクラスメソッドのうち、インスタンスの作り方と並び順に関わる部分を引用します。確かめるのは、Railtie がいくつも読み込まれたときに、どの順に並ぶかです。この並び順は、後の節で見る初期化処理の実行順に関わります。

railties/lib/rails/railtie.rb（182〜200行目）

引用した4つのメソッドは class << self の中に書かれたクラスメソッドです（第5章「クラスメソッドの実体」）。ActiveRecord::Railtie.instance のように、クラスに対して呼びます。

@instance ||= new は、@instance が nil なら new でインスタンスを作って入れ、2回目からは入っているものを返します。

configure は、インスタンスの側の configure（同じファイルの 254〜256 行目）にブロックを渡します。インスタンスの側は、ブロックを自分の上で instance_eval します（第6章「self を切り替えてブロックを実行する」）。config/environments/production.rb の Rails.application.configure do ... end の中で config と書くとアプリケーションの config を指すのは、ブロックの中の self がアプリケーションのインスタンスになるためです。

inherited(subclass) は、class Railtie < Rails::Railtie のようにサブクラスが定義されたときに Ruby が呼ぶメソッドです。increment_load_index（同じファイルの 205〜208 行目）は、すべての Railtie で共有するカウンターを1増やし、その値をサブクラスの @load_index に入れます。

<=> は、並べ替えのときに2つの要素のどちらが前かを決めるメソッドです。load_index の小さいほう、つまり先に定義された Railtie が前になります。

Railtie の new は private で、各クラスのインスタンスは instance で作られる1つだけです。inherited フック（第5章）でサブクラスが定義された順に番号を振り、<=> でその番号を比べます。Rails::Railtie.subclasses はこの順に並ぶので、Railtie の並び順は「Railtie を定義するファイルが require された順」になります。デモのアプリケーションでは、Rails.application.railties は I18n::Railtie、ActiveSupport::Railtie、ActionDispatch::Railtie、ActiveModel::Railtie、GlobalID::Railtie、ActiveJob::Railtie、ActionController::Railtie、ActiveRecord::Railtie、ActionMailer::Railtie、Propshaft::Railtie、ActionView::Railtie、ActiveStorage::Engine、ActionCable::Engine の順でした。

MyGem::Railtie は config.my_gem という設定の項目を作っていました。Rails 本体は my_gem という名前を前もって知りません。それでも代入できるのは、config が知らない名前の呼び出しを method_missing（呼ばれたメソッドが見つからないときに Ruby が呼ぶメソッド。第4章「メソッドが見つからなかったとき」）で受け取るからです。各 Railtie の config は Railtie::Configuration のインスタンスで、メソッドが定義されていない名前の代入と参照をこの method_missing で扱います。次の引用で、config.my_gem = ... のように、Rails が知らない名前に代入したときに何が起きるかを確かめます。

railties/lib/rails/railtie/configuration.rb（99〜111行目）

Ruby では、config.my_gem = 値 は my_gem= という名前のメソッドの呼び出しです。config にこの名前のメソッドは無いので、method_missing が name に :my_gem=、args に値の配列を受け取ります。

name.end_with?("=") が真なら代入です。name[0..-2] で末尾の = を除いた :my_gem をキーにして、@@options というハッシュに値を保存します。

actual_method?(key) は、after_initialize のように config に実際に定義されたメソッドと同じ名前かを調べます。同じ名前なら、代入させずに NoMethodError にします。

elsif の行は参照です。config.my_gem のように = の無い名前で呼ばれ、その名前が @@options に保存されていれば、値を返します。

どちらでもなければ super を呼び、通常の NoMethodError になります。

この実装から、設定の名前を打ち間違えたときの動作が分かります。代入はどんな名前でも保存されるので、config.force_sll = true のように名前を間違えてもエラーになりません。どこからも読まれない値が保存されるだけで、force_ssl は変わりません。設定を書いたのに動作が変わらないときは、まず名前の綴りを確かめます。保存されていない名前を参照したときは NoMethodError になります。

値の保存先 @@options はクラス変数（@@ で始まり、そのクラスとサブクラスで共有される変数）なので、すべての Railtie とアプリケーションの config が同じハッシュを共有します。そのため、アプリケーションが自分の config に書いた値を、gem の Railtie が自分の config から読めます。ActiveRecord::Railtie はクラス本体で config.active_record = ActiveSupport::OrderedOptions.new を実行しています。OrderedOptions は、ハッシュのように値を入れ、.xxx の形のメソッドで読み書きできるオブジェクトです。アプリケーションの config.active_record.xxx = ... はこのオブジェクトに値を書き込みます。

次の図は、config.名前 の呼び出しが method_missing のどの分岐に進むかを、上から順にたどれるようにしたものです。下の段の4つの箱には、この節に出てきた呼び出しの例を、進む分岐ごとに書いています。

config.名前 の呼び出しと method_missing の分岐上の引用（configuration.rb の 99〜111 行目）を図にしたもの。実線の矢印は判定の流れ、破線の矢印は @@options への保存と参照を表す。

## アプリケーションクラスの定義と load_defaults（app-class）

この節では、config/application.rb の class Application < Rails::Application の行と、その中の config.load_defaults 8.1 の行が実行されたときに何が起きるかを見ます。どちらも rails new が書く行で、Rails のバージョンを上げる作業では load_defaults の数字を変えるかどうかを判断することになります。

class Application < Rails::Application を実行した時点で、Rails::Application の inherited が呼ばれます。inherited は、サブクラスが定義されたときに Ruby が親クラスに対して呼ぶメソッドで、引数の base には定義されたサブクラス（デモでは Demo::Application）が入ります（第5章「フック：組み込まれたとき・継承されたときの処理」）。

railties/lib/rails/application.rb（69〜76行目）

このメソッドは3つのことをします。定義されたクラスを Rails.app_class に記録します。アプリケーションの lib/ を $LOAD_PATH に加えます。before_configuration のフック（決まった時点で呼ばれるように登録しておく処理）を実行します。この後でクラス本体が評価されます。Rails.application は app_class.instance を返すメソッドです（railties/lib/rails.rb の 44〜46 行目）。instance は「Railtie・Engine・Application」の節で見たとおり、インスタンスを1つだけ作って返します。config/environment.rb の Rails.application.initialize! や config.ru の run Rails.application が、クラス名の Demo::Application を書かずにアプリケーションを指せるのは、inherited が Rails.app_class にクラスを記録しているためです。

クラス本体の config.load_defaults 8.1 は、Rails の各バージョンで変わった設定の既定値をまとめて設定するメソッドです。Rails は新しいバージョンで設定の既定値を変えることがあります。どのバージョンの既定値を使うかを数字で指定できるので、Rails 本体を上げた後も、アプリケーションを古いバージョンの既定値のまま動かせます。バージョンごとの when 節が1つ前のバージョンの load_defaults を呼ぶので、8.1 を指定すると 5.0 から 8.1 までの既定値が古い順に適用されます。次の引用は、case target_version.to_s で始まる分岐のうち、8.1 を指定したときに実行される部分です。8.1 で何の値が変わるかを確かめます。

railties/lib/rails/application/configuration.rb（343〜367行目）

load_defaults "8.0" が、1つ前のバージョンの分岐を先に実行する行です。8.0 の分岐も先頭で 7.2 を呼ぶので、古いバージョンの既定値から順に書き込まれます。

このメソッドは config のメソッドなので、self.yjit = ... は config.yjit = ... と書くのと同じです。action_controller.escape_json_responses = false は config.action_controller.escape_json_responses = false と同じです。

if respond_to?(:action_controller) のような条件は、そのフレームワークを読み込んだアプリケーションでだけ値を書くためのものです。

load_defaults は config に値を書くだけで、フレームワークのクラスには触れません。respond_to?(:active_record) は、ActiveRecord::Railtie が読み込まれて config.active_record が定義されているかを確かめています。書いた値が実際のクラスに反映されるのは、後で説明する初期化処理と on_load のときです。

load_defaults は呼ばれた時点で値を代入するだけなので、同じ設定を後から代入すれば上書きできます。application.rb のクラス本体で load_defaults の行より後に書いた設定、config/environments のファイル、config/initializers のファイルに書いた設定は、どれも load_defaults より後に実行されるので、そちらの値が残ります。逆に、load_defaults の行より前に書いた設定は、load_defaults が同じ設定を持っていれば上書きされます。rails new が生成する application.rb では、load_defaults の行がクラス本体の先頭にあります。レビューでは、追加した設定がその行より後にあるかを確かめます。

補足

業務のアプリケーションの load_defaults の値が Rails 本体のバージョンより古いことがあります。その場合は、新しいバージョンで変わった既定値が適用されていません。Rails ガイドの設定の章には、バージョンごとに load_defaults で変わる値の一覧があります。

Rails のバージョンを上げるときに bin/rails app:update を実行すると、config/initializers/new_framework_defaults_8_1.rb のような名前のファイルが作られます。新しい既定値が1つずつコメントにして書かれたファイルで、コメントを外した設定だけが新しい値になります。すべての設定を新しい値で動かせると確かめてから、このファイルを消して load_defaults の数字を上げます（ファイルの先頭のコメントにこの手順が書かれています）。

## 初期化処理の登録と並べ替え（initializers）

Rails.application.initialize! は、Railtie や Engine が登録した初期化処理を、1つずつ順に実行するメソッドです。 初期化処理は Railtie のクラス本体に initializer "名前" do ... end と書いて登録します。 登録した時点ではブロックは実行されず、initialize! が呼ばれたときに実行されます。

実行する順には決まりが必要です。 たとえば、ログを書き出すオブジェクト（ロガー）を使う処理は、ロガーを作る処理より後に実行しなければ失敗します。 ところが初期化処理は、Rails のフレームワークや多くの gem が、それぞれ自分のファイルで登録します。 そのため、どのファイルの何行目に書かれているかだけでは、全体の順が決まりません。 そこで initializer には before: や after: で、ほかの名前の初期化処理との前後関係を指定できます。 Rails はすべての登録を集めた後で、この前後関係を満たす順に並べ替えてから実行します。

「Railtie・Engine・Application」の節の MyGem::Railtie では、initializer "my_gem.setup" do |app| ... end が初期化処理の登録に当たります。

ここでいう初期化処理は、config/initializers ディレクトリのファイルとは別のものです。初期化処理は Railtie のクラスに登録された名前付きのブロックで、デモのアプリケーションには184個あります。config/initializers のファイルは、そのうちの1つである load_config_initializers という初期化処理の中で読み込まれます（次の節）。この節では、184個がどの順に実行されるかを見ます。業務では、gem の設定が効かないときや、起動中の例外のバックトレースに初期化処理の名前が出たときに、その処理が config/initializers のファイルより前か後かを調べるために使います。

登録するメソッドは次のとおりです。引数の before と after がどう扱われるかを確かめます。

railties/lib/rails/initializable.rb（130〜136行目）

name は初期化処理の名前、opts は before: :別の名前 や after: :別の名前 を受け取るハッシュ、&blk は do ... end で渡したブロックです（第6章「ブロックと Proc を受け渡す」）。

initializers は、このクラスに登録済みの初期化処理の一覧です。initializers.last&.name は、一覧の最後の要素の名前を返します。&. は、一覧が空で last が nil のときに、エラーにせず nil を返す書き方です。

3行目は after の指定が無いときに、直前に登録した初期化処理の名前を after に入れます。ただし、before に同じクラスの登録済みの名前が指定されているときは入れません。

最後に、名前・before・after・ブロックをまとめた Initializer のオブジェクトを作り、一覧に加えます。ブロックはこの時点では実行されません。

各初期化処理は名前、ブロック、before・after を持ちます。after を指定しなければ、同じクラスで直前に登録した初期化処理の名前が入ります。つまり、1つのクラスの中では書いた順に実行され、別のクラスの初期化処理との前後関係は before:・after: で指定します。

次に、config/environment.rb が呼ぶ initialize! の本体を読みます。確かめるのは、実行する初期化処理の一覧をどこから集めているかです。一覧は、次のように3つをつないだものです。

railties/lib/rails/application.rb（436〜447行目）

initialize! の1行目は、2回呼ばれたときに例外を出します。初期化はプロセスの中で1回だけです。

run_initializers(group, self) の self はアプリケーションのインスタンスです。この値が、初期化処理のブロックの引数（do |app| の app）になります。

initializers の + は一覧をつなぐ演算で、書いた順に Bootstrap、Railtie、Finisher と並びます。super は Engine から継承した、アプリケーション自身の初期化処理の一覧です。

Bootstrap は最初に行う準備で、ロガー、キャッシュ、オートローダー（クラスのファイルを自動で読み込む仕組み。第14章）などを用意します。railties_initializers は各 Railtie と Engine、アプリケーション自身の初期化処理です。Finisher は最後にまとめて行う処理です。railties_initializers（同じファイルの 612〜622 行目）は、読み込まれた Railtie と Engine の初期化処理を並び順につなぎ、既定ではアプリケーション自身の初期化処理を最後に置きます。この一覧を run_initializers が並べ替えて実行します。

railties/lib/rails/initializable.rb（100〜106行目）

initializers が返すのは Collection（Rails::Initializable::Collection）のオブジェクトです。Collection は初期化処理の一覧を持つクラスで、同じファイルの 37〜98 行目に定義されています。

tsort_each は、並べ替えた順に初期化処理を1つずつブロックに渡します。

belongs_to?(group) は、その初期化処理を今回の initialize! で実行するかを調べます。initializer に group: を付けなければ :default になり、initialize! も既定では :default を渡すので、通常はすべて実行されます。group: :all は、どの group を渡されても実行するという指定です（同じファイルの 19〜21 行目）。

tsort_each は Ruby の tsort ライブラリのメソッドです。tsort はトポロジカルソート（topological sort）という並べ替えを行います。トポロジカルソートは、「A は B より後」という前後関係の集まりから、すべての関係を満たす1列の順を作る並べ替えです。tsort_each は一覧を前から順にたどり、ある処理を出す前に、それより先に実行すべき処理を先に出します。

tsort の動作を、Rails を使わない小さなプログラムで確かめます。Collection と同じく、TSort を include して2つのメソッドを定義します。3つの処理を、実行したい順とは違う順に登録しました。

tsort07.rb

実行結果（Ruby 4.0.9）

tsort_each は、登録順で先頭の「ミドルウェアを組み立てる」から始めます。その前に実行する「設定ファイルを読む」を先に出そうとし、さらにその前の「ロガーを作る」を先に出します。その結果、登録した順とは逆の順で出力されました。Rails の Collection では、tsort_each_node が登録された初期化処理を順に渡し、tsort_each_child が before・after で決まる「先に実行する初期化処理」を渡します。

Rails 8.1 の Collection は before・after に書かれた名前で依存先を探します（同じファイルの 63〜79 行目）。そのため、同じ名前の初期化処理が複数あると、依存先の指定はその全部を指します。たとえば set_load_path は各 Engine が持つ初期化処理で、Engine の数だけあります。set_load_path の後に実行すると指定された処理は、すべての Engine の set_load_path の後になります。その結果、同じ名前の初期化処理は続けて実行されます。後で見るデモの一覧でも、各 Engine とアプリケーションの load_environment_config が 10〜13 番に続けて並んでいます。

initializer.run はブロックを Railtie のインスタンスの上で instance_exec（ブロックの中の self を指定したオブジェクトにして実行するメソッド）します（第6章「self を切り替えてブロックを実行する」）。初期化処理のブロックの中で config や paths と書くと、そのブロックを登録した Railtie や Engine のメソッドが呼ばれるのはこのためです。

デモのアプリケーションで、実行順に並べた初期化処理を数えると184個でした。主なものの位置は次のとおりです。

1行目の tsort_each.to_a は、並べ替えた後の初期化処理を配列にします。コメントの番号はこの配列の添字（0 から始まる位置）で、小さいほど先に実行されます。図 13-6 は、この184個を上の帯に左から右へ並べ、4つの区間に分けたものです。下の4つの箱が各区間の主な処理で、帯の 136 の位置の矢印が、config/initializers のファイルを読み込む load_config_initializers です。

自分のアプリケーションでは、bin/rails initializers で同じ順の一覧を表示できます。1行が「初期化処理を持つクラス.初期化処理の名前」の形で、実行される順に並びます。gem の初期化処理の行が、アプリケーションのクラスの load_config_initializers の行より上にあれば、その処理は config/initializers のファイルより前に実行されます。

図 13-6 initialize! で実行される初期化処理デモのアプリケーション（Rails 8.1.4.1）で tsort_each の順に並べた184個を、4つの区間に分けた図。区間の名前は本書によるもの。番号は読み込む gem によって変わる。

Rails 7.2 との違い

Rails 7.2.4 の Collection は Array のサブクラスで、依存先を毎回 select で探していました。並べ替えの規則は同じです。Bootstrap には、8.1 で追加された initialize_event_reporter がありません。

## 設定ファイルが読まれる時点（config-files）

「環境ごとの設定」の節で見たとおり、config/application.rb はすべての環境に共通の設定、config/environments の環境名のファイルはその環境だけの設定、config/initializers/*.rb は起動時に1回実行する初期化ファイルです。 この節では、それぞれが初期化のどの時点で読み込まれるかを見ます。

config に値を書いても、その値を読む初期化処理がすでに実行し終わっていれば、書いた値は使われません。 前の節で見たとおり、デモのアプリケーションでは、config/initializers のファイルは 136 番の初期化処理の中で読み込まれます。 それより前に実行される初期化処理は、config/initializers に書いた値を読めません。 そのため、設定が効くかどうかは、どのファイルに書いたかで変わります。

アプリケーションの設定ファイルは、それぞれ決まった初期化処理の中で読み込まれます。config/environments/production.rb などは Engine の load_environment_config で、config/initializers/*.rb は load_config_initializers で読み込まれます。次の引用で、2つの初期化処理がどのファイルをどの順に読み込むかを確かめます。

railties/lib/rails/engine.rb（564〜568行目、643〜647行目）

どちらも Rails::Engine のクラス本体に書かれた初期化処理です。Rails::Application は Engine を継承しているので、アプリケーションもこの2つを持ちます。

paths["config/environments"] は、アプリケーションでは config/environments ディレクトリの、現在の環境の名前のファイル（production なら production.rb）を指します（railties/lib/rails/engine/configuration.rb の 96 行目）。existent は実際に存在するファイルだけを配列で返し、それを require します。

config.paths["config/initializers"] は、config/initializers 以下の拡張子が .rb のファイルすべてを指します。サブディレクトリの中のファイルも含みます（同じファイルの 97 行目）。

load_config_initializer（engine.rb の 690〜694 行目）は、渡されたファイルを load で実行します。

load_environment_hook は Bootstrap の最初の初期化処理です。load_environment_config は before: :load_environment_hook を指定しているので、Bootstrap より前に実行されます。ロガーやキャッシュの設定を環境別ファイルに書けるのはこのためです。Bootstrap の initialize_logger は config.logger と config.log_level を読んで Rails.logger を用意し、initialize_cache は config.cache_store を読んで Rails.cache を作ります（railties/lib/rails/application/bootstrap.rb の 34〜64 行目、80〜91 行目）。環境別のファイルがその前に読み込まれているので、production.rb に書いた値がここで使われます。

config/initializers のファイルは、パスを sort した順（ファイル名の辞書順）に load（require と違い、呼ぶたびにファイルを実行するメソッド）されます。Rails ガイドは、初期化ファイルの間に依存がある場合は1つのファイルにまとめることを勧めています。

読み込まれる時点が違うので、同じ config への代入でも、書くファイルによって反映されるかどうかが変わります。デモのアプリケーションの番号で並べると次のとおりです。

書く場所 | 実行される時点 | 書いた値を読める初期化処理 |

config/application.rb のクラス本体 | initialize! より前 | すべて |

config/environments の環境名のファイル | 10〜13 番 | 14 番の Bootstrap 以降のすべて |

config/initializers のファイル | 136 番 | 137 番以降（ミドルウェアの組み立て、一括読み込み、after_initialize など） |

たとえば、config/initializers のファイルに Rails.application.config.cache_store = :memory_store と書いても、Rails.cache は変わりません。Rails.cache を作る initialize_cache は Bootstrap（14〜41 番）の中にあり、136 番の時点では実行が終わっているためです。config.log_level も同じです。この2つは config/application.rb か config/environments のファイルに書きます。一方、config.middleware.use でミドルウェアを足す行（第11章「スタックの変更」）は config/initializers に書いても反映されます。ミドルウェアを組み立てる build_middleware_stack が 173 番で、136 番より後だからです。

「Railtie・Engine・Application」の節の MyGem::Railtie も同じ理由で説明できます。my_gem.setup は Engine でない Railtie の初期化処理で、before・after の指定がありません。Engine でない Railtie の初期化処理は、一覧の中でアプリケーションの初期化処理より前に並ぶので、my_gem.setup はアプリケーションの load_config_initializers より前に実行されます。config/initializers のファイルで config.my_gem.enabled を変えても、my_gem.setup はすでに元の値を読み終えています。gem の設定を config/initializers に書いても効かないときは、bin/rails initializers でその gem の初期化処理の位置を確かめます。gem の側は、設定の値を読む処理を after_initialize や on_load のブロックの中に書けば、config/initializers のファイルより後に値を読めます。ActiveRecord::Railtie の active_record.set_configs がこの形です（次の節）。

次の図は、デモのアプリケーションの番号の順に、config に値を書くファイル（左の列）と、その値を読む初期化処理（右の列）を上から並べたものです。136 番の config/initializers より上にある処理は、config/initializers で書いた値を読みません。

config に書く時点と、値を読む初期化処理番号はデモのアプリケーションのもの。my_gem.setup は架空の gem の初期化処理で、Engine でない Railtie の初期化処理が並ぶ範囲に置いた。読む処理は本文で挙げたものだけを載せた。

初期化処理の順を調べなくても、決まった時点で自分の処理を実行させる方法があります。Rails には、初期化の途中に処理を差し込むための5つのイベントがあります。イベントにブロックを登録すると、そのイベントの時点でブロックが実行されます。config.after_initialize do ... end のように、config のイベントと同じ名前のメソッドにブロックを渡して登録します。config/application.rb のクラス本体、config/environments のファイル、Railtie のクラス本体に書けます。config/initializers のファイルでは Rails.application.config.after_initialize do ... end と書きます。デモのアプリケーションでの位置と合わせて表にまとめます。

イベント | 実行される時点 | 位置（番号） |

before_configuration | Application クラスを定義した直後、クラス本体の評価より前 | initialize! より前 |

before_initialize | Bootstrap の最後の bootstrap_hook | 41 |

to_prepare | 全 Railtie の初期化処理とミドルウェアの組み立ての後。開発環境ではコードを再読み込みするたびにも実行 | 176（run_prepare_callbacks） |

before_eager_load | 一括読み込みの直前（eager_load が有効な場合のみ） | 177（eager_load!） |

after_initialize | Finisher の finisher_hook（この後にルートの準備などの5つが続く） | 178 |

config.after_initialize do ... end に書いた処理は、config/initializers のファイルがすべて読み込まれ、production では一括読み込みも終わった後に実行されます。

## ActiveSupport.on_load（on-load）

config/initializers のファイルが実行される時点では、ActiveRecord::Base のようなフレームワークのクラスは、まだ読み込まれていません。 ActiveRecord::Base はコードの中で初めて参照されたときに読み込まれます。 初期化ファイルの中で ActiveRecord::Base を参照すると、その場で読み込みが始まり、Rails が想定するより早い時点でクラスが用意されます。 その結果、後で書いた設定がクラスに反映されないことがあります（この節の後半で実験します）。 そこで Rails には、クラスに対する処理を先に登録しておき、そのクラスの読み込みが終わった時点で実行する仕組みがあります。

ActiveSupport.on_load(:active_record) { ... } は、「ActiveRecord::Base の読み込みが終わったらこのブロックを実行する」という予約です。既存のアプリケーションの config/initializers のファイルや、gem の導入手順に載っているコードに出てきます。すべてのモデルにモジュールを include する処理を例にして、直接参照する書き方と on_load を使う書き方を並べます。

config/initializers/my_extension.rb（説明用。MyExtension は架空のモジュール）

on_load のブロックの中では self が ActiveRecord::Base になるので、include MyExtension は ActiveRecord::Base.include(MyExtension) と同じ結果になります。違いは実行される時点です。:active_record はフックの名前で、どのクラスの読み込みに対応するかは Rails の側で決まっています。

実装は ActiveSupport::LazyLoadHooks にあります。次の引用で、ブロックがどこに保存され、いつ、どのオブジェクトを self にして実行されるかを確かめます。

activesupport/lib/active_support/lazy_load_hooks.rb（60〜80行目）

@load_hooks と @loaded は、:active_record のような名前をキーにしたハッシュで、値は配列です（同じファイルの 46〜47 行目）。@load_hooks[name] には登録されたブロックが、@loaded[name] にはその名前で読み込みが終わったクラスが入ります。

on_load の最初の3行は、読み込みが終わったクラスがすでにあれば、そのクラスに対してブロックをすぐに実行します。まだ無ければ @loaded[name] は空の配列なので、何も実行しません。最後の行でブロックを保存します。

run_load_hooks は、読み込みが終わったクラス（base）を @loaded に記録してから、保存されているブロックを登録順に実行します。

execute_hook（同じファイルの 91〜103 行目）は、base がクラスかモジュールなら base.class_eval(&block) でブロックを実行します。class_eval はブロックの中の self をそのクラスにするメソッドです（第6章「self を切り替えてブロックを実行する」）。

on_load はブロックを名前ごとの配列に保存し、すでにその名前の読み込みが終わっていればすぐに実行します。run_load_hooks は、保存されたブロックを base の上で class_eval して実行します（同じファイルの 91〜103 行目）。ActiveRecord::Base を定義するファイルの最後の行は ActiveSupport.run_load_hooks(:active_record, Base) です（active_record/base.rb の 336 行目）。ActionController::Base にも同じ形の :action_controller フックがあります。

Rails のフレームワーク自身も、設定の反映にこの仕組みを使っています。ActiveRecord::Railtie の active_record.set_configs は、config.active_record の各値を on_load(:active_record) のブロックの中で ActiveRecord::Base の setter に渡します。実行される時点を確かめるため、デモのアプリケーションに次の初期化ファイルを置き、config/environment.rb を読み込んでから Article.first を実行するスクリプトを動かしました。

config/initializers/zz_onload.rb（検証用）

1行目の -> { ... } は、後で呼ぶ処理を変数に入れる書き方（lambda。第6章「Proc と lambda の違い」）で、loaded.call で実行します。中身は、読み込み済みのファイルの一覧 $LOADED_FEATURES に active_record/base.rb があるか、つまり ActiveRecord::Base を定義するファイルが読み込み済みかを true か false で返します。

2行目はこの初期化ファイルが実行された時点で ActiveRecord::Base が読み込み済みかを表示します。

3行目は self を表示するブロックを on_load で登録します。[on_load] の行が出た位置が、ブロックが実行された時点です。

4行目は after_initialize の時点で ActiveRecord::Base が読み込み済みかを表示します。

出力のうち [script] で始まる2行はスクリプトが表示した行で、initialize! が終わった直後と、Article.first を実行した直後を示します。development と production で、[on_load] の行の位置を比べます。

実行結果（== の行は環境の名前）

図 13-7 on_load のブロックが実行される時点上の実行結果を図にしたもの。development では最初にモデルを参照したとき、production では初期化中の一括読み込みのときに ActiveRecord::Base が読み込まれる。

どちらの環境でも、1行目の [initializer] は false です。config/initializers のファイルが実行される時点では、ActiveRecord::Base はまだ読み込まれていません。[on_load] self=ActiveRecord::Base の行から、ブロックの中の self が ActiveRecord::Base であることも確かめられます。

development では、初期化が終わっても ActiveRecord::Base は読み込まれておらず、Article を初めて参照したときにブロックが実行されました。production では、Finisher の eager_load! がアプリケーションのモデルを読み込む過程で ActiveRecord::Base も読み込まれ、after_initialize より前にブロックが実行されました。

初期化ファイルの中で ActiveRecord::Base を直接参照すると、その時点で ActiveRecord::Base が読み込まれ、:active_record のフックがその場で実行されます。すると、それより後に読み込まれる初期化ファイルで config.active_record に書いた値は、フックの実行に間に合いません。次の2つの初期化ファイルで確かめました。

table_name_prefix は、モデルに対応するテーブル名の前に付ける文字列の設定です。コメントの最後の2行が結果です。zz1_touch.rb があると、zz2_conf.rb が "app_" を書く前に ActiveRecord::Base が読み込まれます。active_record.set_configs が登録したブロックは、その時点の config.active_record の値を ActiveRecord::Base に渡します。後から書いた "app_" は渡されず、既定値の空文字列のままになりました。zz1_touch.rb を置かなければ、ブロックは config/initializers のファイルをすべて読み込んだ後に実行されるので、"app_" が渡されます。

次の図は、zz1_touch.rb がある場合（上の段）と無い場合（下の段）を、左から時間の順に並べたものです。中央の枠が 136 番の load_config_initializers です。set_configs のブロックは、上の段では枠の中で zz2_conf.rb より前に、下の段では枠の後に実行されます。

ActiveRecord::Base を先に参照した場合の table_name_prefix上の実験の結果を図にしたもの。config/initializers のファイルは辞書順に読み込まれる。zz1_touch.rb が無い場合に ActiveRecord::Base が読み込まれる時点は、図 13-7 のとおり環境によって変わる。

Rails ガイドは、クラスに直接設定したい場合は初期化ファイルの中で on_load を使い、初期化が終わる前にクラスをオートロードしないように求めています。理由は対象によって違います。ActiveRecord::Base のようなフレームワークのクラスは、早く読み込むと上の実験のように後の設定が反映されず、起動も遅くなります。ApplicationRecord や ApplicationController のようなアプリケーションのクラスは再読み込みの対象で、初期化中に参照すると再読み込みと両立しません（第14章「開発環境の再読み込み」）。業務のアプリケーションで gem の設定ファイルがフレームワークのクラスを直接参照していたら、on_load で囲めるかを確認します。

## Finisher と一括読み込み（finisher）

Finisher は、initialize! の一覧の最後につながれる初期化処理のまとまりです（デモでは 170〜183 番）。config/initializers のファイルまで読み込んだ後の設定を使って、ミドルウェアを組み立て、必要ならアプリケーションのクラスをまとめて読み込み、after_initialize のブロックを実行します。「環境ごとの設定」の節で見た production.rb の config.eager_load = true が使われるのはここです。

Finisher の初期化処理のうち、一括読み込みと after_initialize の部分を引用します。config.eager_load の値で何が変わるかと、after_initialize がどの時点で実行されるかを確かめます。

railties/lib/rails/application/finisher.rb（76〜94行目）

initializer :eager_load! do |app| の app はアプリケーションのインスタンスです。if config.eager_load が偽なら、この初期化処理は何もしません。development でモデルが最初に参照されるまで読み込まれないのはこのためです。

ActiveSupport.run_load_hooks(:before_eager_load, self) は、前の節で見た run_load_hooks です。config.before_eager_load で登録されたブロックをここで実行します。

Zeitwerk::Loader.eager_load_all の Zeitwerk は、Rails がクラスのファイルを自動で読み込むために使う gem です（第14章）。この行が、app/models や app/controllers などのファイルをすべて読み込みます。

Rails.eager_load! は、Rails モジュールが持つクラスのうち、使うときまで読み込まない指定になっているもの（Rails::HealthController など）を読み込みます。

config.eager_load_namespaces.each(&:eager_load!) は、配列の各要素に対して eager_load! を呼びます。eager_load_namespaces に入っているのは、ActiveRecord のようなフレームワークのモジュールと Engine です。ActiveRecord::Railtie のクラス本体には config.eager_load_namespaces << ActiveRecord の行があります。

if config.reloading_enabled? の部分は、一括読み込みとコードの再読み込みの両方を有効にした場合に、再読み込みのたびに一括読み込みをやり直すためのものです。

finisher_hook は :after_initialize の名前で run_load_hooks を呼びます。config.after_initialize で登録されたブロックは、ここで実行されます。eager_load! の次に登録されているので、一括読み込みより後です。

config.eager_load が true（production の既定）のとき、Zeitwerk::Loader.eager_load_all が app/ 以下などのファイルをすべて読み込みます。リクエストを受ける前に全部のクラスを読み込んでおくことには、次の利点があります。

リクエストの処理中にファイルを読み込まないので、複数のスレッドが同時に同じ定数を読み込む状況が起きない。スレッドは1つのプロセスの中で並行して進む処理の単位で（第10章「プロセス、スレッド、Fiber の単位」）、Puma は複数のスレッドでリクエストを同時に処理する（第39章「スレッドと同時に進む処理」）。

ファイル名と定数名の食い違いなどの誤りが、起動時に例外として見つかる（第14章）。

Puma のクラスタモード（アプリケーションのプロセスを複数動かす設定）で親プロセスが読み込んでから fork（実行中のプロセスを複製して子プロセスを作ること）すると、読み込んだコードのメモリーを子プロセスと共有できる（第39章）。

2つ目の利点はエラーの調査で使います。手元の development では起動できるのに、production や CI（図 13-3 のとおり、環境変数 CI があると test でも eager_load が true になります）でだけ起動時に例外が出ることがあります。そのときは、一括読み込みで初めて読み込まれたファイルが原因かを疑います。例外のバックトレースに railties/lib/rails/application/finisher.rb の 79 行目前後（上の引用の eager_load! のブロックの中）が含まれていれば、この初期化処理の中で起きた例外です。

Finisher には、このほかに build_middleware_stack（第11章）、ルートを読み込む準備をする set_routes_reloader_hook（第15章）、開発環境の再読み込みに関わる set_clear_dependencies_hook（第14章）などがあります。最後の enable_yjit は、config.yjit が true なら YJIT（実行中の Ruby のコードを機械語に変換して速くする、Ruby に組み込まれた仕組み）を有効にします。load_defaults 8.1 では、development と test 以外の環境（Rails.env.local? が false の環境）で true になります。

initialize! が終わると config/environment.rb の実行が終わり、config.ru に戻って run Rails.application が実行されます。続く Rails.application.load_server は、Railtie が server do ... end で登録した、サーバーとして起動するときだけ必要な処理を実行します。

## まとめ（summary）

bin/rails server は、Bundler の準備、gem の読み込み、initialize! の3つの段階を起動時に1回だけ行い、その後は要求のたびに Rails のコードを呼びます。

require は $LOAD_PATH からファイルを探して1回だけ実行します。Bundler は Gemfile.lock に書かれたバージョンの gem だけを $LOAD_PATH に加え、Bundler.require が Gemfile の gem をまとめて require します。

環境は development・test・production の3つで、config/application.rb が共通の設定、config/environments の環境名のファイルがその環境だけの設定、config/initializers が起動時に1回実行する初期化ファイルです。

Puma が評価する config.ru から、environment.rb → application.rb → boot.rb の順に読み込まれ、environment.rb の initialize! で初期化が行われます。

Rails::Railtie を Engine が、Engine を Application が継承します。各 Railtie のインスタンスは1つで、config の値はクラス変数で共有されます。

load_defaults はクラス本体の評価中に config へ既定値を書くだけで、実際のクラスへの反映は初期化処理と on_load で行われます。

初期化処理は Bootstrap・各 Railtie・Finisher の順につながれ、before・after と tsort で並べ替えられて実行されます。

config/environments は Bootstrap より前に、config/initializers は各 Railtie の初期化処理の中で辞書順に、after_initialize は Finisher の終わり近く（finisher_hook）で実行されます。

on_load は、クラスの読み込みが終わったときに実行するブロックを予約します。初期化中に ActiveRecord::Base などを直接参照すると、後の設定が反映されなくなります。
