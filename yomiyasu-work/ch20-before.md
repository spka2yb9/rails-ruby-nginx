# テスト（RSpec 中心）

「タイトルが空の記事は保存できない」という仕様を RSpec で確かめます。テストをわざと失敗させて出力を読み、モデルだけで調べることと、フォームを送って初めて分かることを区別します。

- 入力・実行する操作・期待する結果を1件のテストに書き、失敗した行を見つけられる

- モデル、HTTP の要求、ブラウザー操作のうち、確かめたい動作が通る範囲を選べる

- テストが使うデータの作成時点と、各テストの後に DB の変更が戻る条件を説明できる

## 期待する結果と実際の結果をプログラムで比べる（why-test）

プログラムを書き換えたときは、前から動いていた機能が変わっていないかを確かめる必要があります。ブラウザーで画面を開いて確かめる方法では、機能が増えるほど時間がかかり、確かめ忘れも起きます。テストは「この入力ならこの結果になるはず」という期待する結果と、実際にプログラムを動かした結果を、プログラムで比べるコードです。一度書けば、同じ確認を何度でも短い時間で繰り返せます。

一覧のページで長いタイトルを短くして表示するメソッドを例にします。

short_title.rb

このメソッドを確かめるプログラムを、Ruby だけで書きました。check は期待する結果と実際の結果を == で比べ、等しければ OK を、違えば NG と両方の値を表示します。

check_short_title.rb

実行結果（Ruby 4.0.9）

後で誰かが short_title を書き換え、10文字ではなく9文字で切るようにしてしまったとします（title[0, max] を title[0, max - 1] に変更）。同じプログラムを実行すると、2つ目の確認が NG になりました。

書き換えた後の実行結果

確認をプログラムにしておくと、変更で動作が変わったことに、実行するだけで気付けます（図 31-1）。確認が数百、数千と増えると、どの確認が失敗したか、期待した値と実際の値は何か、どのファイルの何行目かを見やすく表示する仕組みが欲しくなります。これをまとめた道具がテストのフレームワークで、Ruby のテストフレームワークには RSpec などがあります。同じ確認を RSpec で書きました。

short_title_spec.rb

RSpec.describe は確認をまとめるグループ、it は1つの確認（RSpec では例と呼びます）です。expect(実際の値).to eq(期待する値) は、check と同じく == で比べます。rspec コマンドにファイルを渡して実行しました。

rspec short_title_spec.rb の出力（rspec-core 3.13.7）

. は成功した例が1つあるごとに1文字表示されます。2 examples, 0 failures は、2つの例を実行して失敗が0件だったことを表します。9文字で切るように書き換えたコードで実行すると、次のようになりました。

書き換えた後の rspec の出力

失敗した例は F で表示され、その後に、失敗した expect の行、期待した値（expected）と実際の値（got）、失敗した行の番号（short_title_spec.rb の9行目）が並びます。自分で書いた check と同じ内容を、RSpec が決まった形で表示しています。表示の読み方は「RSpec で最初のテストを書く」の節でも確かめます。

図 31-1 期待する結果と実際の結果を比べるshort_title の例（Ruby 4.0.9・rspec-core 3.13.7 で実行）をもとにした模式図。

## テスト用の環境とデータベース（test-db）

Rails のアプリケーションのテストでは、モデルを保存したり記事を数えたりと、データベースを使う確認が多くなります。開発中に使っているデータベースでテストをすると、テストが作ったり消したりした記事が開発用のデータに混ざります。逆に、開発用のデータが残っているせいで、記事の数を数えるテストの結果が変わることもあります。そのため、Rails はテスト専用のデータベースを使います。

Rails には、development（開発）、test（テスト）、production（本番）の3つの環境があります。環境は同じアプリケーションを目的に合わせた設定で動かすための区別です。どの環境で動かすかは環境変数（プログラムの外から渡す設定の値）の RAILS_ENV で決まり、テストは test の環境で動きます。環境ごとの設定は config/environments/ の development.rb・test.rb・production.rb に、環境ごとの接続先のデータベースは config/database.yml に書きます。rails new demo -d mysql で作ったアプリケーションの database.yml は次のとおりです。

config/database.yml（rails new demo -d mysql で作ったもの。一部を省略）

開発用は demo_development、テスト用は demo_test という別のデータベースです。test の上のコメントには、test のデータベースは rake を実行したときに消して作り直されるので、開発用や本番用と同じデータベースにしてはいけないと書かれています。

デモのアプリケーションで、2つの環境の接続先と記事の数を確かめました（デモでは、同じ名前のデータベースを環境変数 DATABASE_URL で指定しています）。bin/rails runner はアプリケーションを読み込んで Ruby のコードを実行するコマンドで、RAILS_ENV=test を付けるとテスト環境で動きます。

bin/rails runner で環境・データベース・記事の数を表示した結果

次に、記事を3件作る例と、その後で記事を数える例を書き、テスト環境で実行しました。

spec/models/basics20_spec.rb（デモ）

bundle exec rspec spec/models/basics20_spec.rb --format documentation の出力

テストは demo_test で動き、1つ目の例で作った3件の記事は、2つ目の例では0件に戻っていました。実行した後も、テスト用のデータベースの記事は0件、開発用のデータベースの記事は 10004 件のままでした。rspec-rails が作る rails_helper.rb には、例が終わるたびにデータベースの変更を取り消す設定が入っているので、どの例も同じ状態のデータベースから始まります。この仕組みは「トランザクションによる巻き戻し」の節で扱います。

テスト環境の設定ファイルにはテストのための設定も入っています。

config/environments/test.rb（rails new demo -d mysql で作ったもの。一部を省略）

delivery_method = :test はメールを実際には送らずに ActionMailer::Base.deliveries という配列に入れる設定です。cache_store = :null_store はキャッシュに何も保存しない設定で、active_storage.service = :test は添付したファイルを一時的なディレクトリに保存する設定です。テストの結果が、メールの送信先や、前のテストが残したキャッシュやファイルに左右されないようにしています（図 31-2）。

次の節では Rails のアプリケーションに RSpec を入れて、テスト環境で Article のモデルを確かめるテストを書きます。

図 31-2 環境ごとの設定とデータベースrails new demo -d mysql（Rails 8.1.4.1）が作る database.yml・config/environments と、デモでの実測をもとにした模式図。

## RSpec で最初のテストを書く（first-spec）

モデルの具体例として、第21章「基本操作と使い分け」で使った「タイトルが空なら保存しない」検証を取り上げます。RSpec で入力と期待値を記述して実行すると、失敗した場合は実際の値との差も表示されます。

準備

Rails で RSpec を使うには、Gemfile の development と test のグループに rspec-rails を入れ、bin/rails generate rspec:install を実行します。このコマンドは .rspec、spec/spec_helper.rb、spec/rails_helper.rb を作ります。

Gemfile（抜粋）

rails_helper.rb は、テスト用の環境（RAILS_ENV=test）で Rails を読み込みます。テストのデータベースの構造が古ければ db/schema.rb から作り直す処理と、例ごとにデータを巻き戻す設定（この章の「トランザクションによる巻き戻し」）も入っています。モデルのテストは spec/models/ に置きます。bin/rails generate rspec:model Article を実行すると、中身が pending（未実装の印）だけの spec/models/article_spec.rb が作られます。

テストを書く

Article に validates :title, presence: true がある状態で、次のテストを書きました。

spec/models/article_spec.rb

require "rails_helper" は、準備で作ったファイルを読み込み、Rails とテストのデータベースを使えるようにします。

RSpec.describe Article, type: :model do ... end は、Article についてのテストをまとめるグループです。type: :model は model spec であることを表し、rspec-rails がモデルのテスト用の機能を組み込みます。

内側の describe "#valid?" は、さらに細かいグループです。# を付けて「インスタンスメソッドの valid? について」を表す書き方がよく使われます。

it "..." do ... end が1つの例（example）で、文字列には確かめる動作を書きます。1つの例が1つのテストの単位です。

各例の中は、空行で「準備（オブジェクトを作る）」「実行（調べたいメソッドを呼ぶ）」「確認（結果を期待と比べる）」の3つに分けています。

expect(result).to be(true) は「result が true であること」を確かめます。to の後ろの be(true) や include(...) をマッチャー（matcher）と呼びます。be は同じオブジェクトか（equal?）、eq は == で等しいかを調べます。article.errors[:title] は title のエラーメッセージの配列で、include はその中に指定した文字列があるかを調べます。

実行する

--format documentation を付けると、describe と it の文字列が入れ子で表示されます。付けなければ、成功した例は .、失敗した例は F の1文字で表示されます。2 examples, 0 failures は、2つの例を実行して失敗が0件だったことを表します。

失敗したときの表示を読む

テストが本当に検証を確かめているかを知るには、意図的にコードを変更して期待した動作をしない状態にし、テストを失敗させてみます。モデルから validates :title, presence: true を消して実行しました。

(FAILED - 1) が付いた例が失敗しました。番号は、下の Failures: の一覧の番号です。

Failure/Error: の行は、失敗した expect です。expected false と got true は「false を期待したが、実際は true だった」という意味です。検証が無いので、空のタイトルでも valid? が true を返しました。

# ./spec/models/article_spec.rb:18 は、失敗した expect の行です。

最後の rspec ./spec/models/article_spec.rb:13 は、失敗した例だけを実行し直すコマンドです。13 は、その例の it の行番号です。

次の図はこの節の spec に行番号を付けたもの（図の上）と、失敗したときの出力（図の下）を並べたものです。出力の右に書いた説明を上から読み、色を付けた2つの行が spec のどの行を指すかを左の破線でたどってください。

失敗の出力と spec の行の対応この節の article_spec.rb と、検証を消して実行した出力をもとにした図。spec は 3・4・13・14・16・18 行目だけを載せ、出力は前後の行と行末を省略した。破線の矢印は出力の行番号が指す spec の行を表す。

1つ目の例（タイトルがあれば有効）は、検証を消しても成功しました。成功する入力だけを確かめるテストでは、検証が無くなっても気付けません。失敗するはずの入力の例も書くのは、このためです。確かめたら検証を元に戻し、もう一度実行して 0 failures になることを確認します。

フォームの送信を確かめる request spec

第27章「フォームから保存まで」の create アクションは、要求を送って応答を確かめる request spec でテストできます。post で要求を送ると、response に応答が入ります。

spec/requests/articles_spec.rb

have_http_status は応答のステータスコードを、redirect_to はリダイレクト先を確かめるマッチャーです。デモで実行すると、2つとも成功しました。eq のマッチャーが失敗したときは、たとえば eq(0) を eq(1) に変えると、expected: 1、got: 0、(compared using ==) と表示されます。request spec がミドルウェアからビューまでのどこを通るかは、この章の「テストの種類と通る層」で扱います。

## RSpec の DSL をクラスとメソッドとして読む（dsl）

Ruby のメソッドは引数のほかに do … end のブロックを受け取れます。describe "…" do … end や it "…" do … end も、文字列とブロックを受け取るメソッドの呼び出しです（第6章「ブロックと yield」）。 RSpec はファイルを読む段階で、describe のブロックを実行して例を登録し、それぞれの例のブロックは後でまとめて実行します。 この節では、その登録で作られるものが、Ruby のクラスとメソッドであることを確かめます。

let は値を作るメソッドを定義します。作った値を覚えておき、2回目からは同じ値を返す書き方をメモ化と呼びます。Ruby では @変数 ||= … でよく書きます。

メモ化の例（Ruby 4.0.9 で実行）

同じインスタンスで2回呼ぶと「記事を作る」は1回だけ表示され、別のインスタンスではもう一度表示されました。let の値も1つの例の中では最初に作った値を返し、別の例では作り直されます。 出力の ancestors は、クラスが継承している親のクラスと include したモジュールを、メソッドを探す順に並べた配列です。

前の節で使った describe・it と、let は、第6章で見た「ブロックを受け取るメソッド」です。次の spec で、何が作られるかを表示しました。

spec/models/dsl_spec.rb（デモ、抜粋）

describe は ExampleGroup の子クラスを作り、ブロックをそのクラスの本体として module_exec で評価します。入れ子の describe は、外側のクラスの子クラスになります。外側の let や before が内側でも使えるのは、継承しているからです。

rspec-core: lib/rspec/core/example_group.rb（402〜414行目）

let(:article) は、LetDefinitions モジュールにブロックをそのままメソッドとして定義し、クラスにはその結果を __memoized に保存するメソッドを定義します。1つの例の中で何度呼んでも同じオブジェクト（equal? が true）になるのはこのためです。

rspec-core: lib/rspec/core/memoized_helpers.rb（317〜344行目から抜粋）

it はブロックを Example のオブジェクトに保存するだけで、実行はしません。実行するときは、例ごとにクラスの新しいインスタンスを作り、そのインスタンスを self として before とブロックを実行します（上の出力の object_id が例ごとに違う）。そのため、ある例で代入したインスタンス変数や let の値は、次の例には残りません（図 31-3）。

rspec-core: lib/rspec/core/example_group.rb（648〜659行目）

図 31-3 RSpec の DSL が作るものrspec-core 3.13.7 の example_group.rb・memoized_helpers.rb を読み、デモの出力で確かめてまとめた模式図。

## テストをどの層に置くか（test-strategy）

「空のタイトルを保存できない」という規則なら、モデルに値を渡して valid? を呼べば確かめられます。「保存に失敗したら入力画面を返す」まで調べるには、フォームと同じ値を post で送り、返った応答を調べます。ボタンを押すと JavaScript で入力欄が増える仕様なら、ブラウザーでボタンを押すテストが必要です。

小さい範囲のテストを多めにし、ブラウザーを動かす時間のかかるテストを代表的な操作に絞る考え方をテストピラミッドと呼びます。どの層で失敗したら何が分かるかを基準に、確かめる場所を選びます。

公開済みの記事だけが一覧に出るなら、モデルのスコープを公開・下書き両方のデータで確かめます。編集権限まで必要なら、request spec で所有者か他人かを変え、ステータスだけでなく「他人のデータが更新されない」ことも確認します。テスト名は対象のメソッド名だけでなく、満たすべき振る舞いがわかる形にします。

TDD（テスト駆動開発）では、期待する振る舞いを失敗するテストで表し、必要な実装で成功させてから整理します。既存の不具合では先に再現テストを追加すると修正の有無がわかります。仕様もまだ探索中の画面では、小さな試作で振る舞いを決め、確定した部分をテストに残す進め方もあります。

## テストの種類と通る層（types）

「テスト用の環境とデータベース」の節の例は、モデルのメソッドを直接呼んで確かめるテストでした。テストには、アプリケーションをどこから呼び出して確かめるかによっていくつかの種類があります。 Rails のアプリケーションは、Puma のような HTTP サーバーが受け取った要求を、Rack という決まった形のメソッドの呼び出し（call(env)）で受け取ります。 要求はまずミドルウェア（Cookie やセッションの処理など、要求の前後に処理を挟む部品）を順に通り、ルーティングでコントローラーのアクションに渡されます（第11章「ミドルウェアの形」）。

request spec は HTTP サーバーを使わずに、この Rack の呼び出しをテストの中から直接行います。 system spec は Capybara という道具でブラウザーを操作し、テストの中で起動した Puma に要求を送ります。既定のブラウザーは headless の Chrome（画面に表示せずに動く Chrome）です。type: の指定で、それぞれの呼び出し方に必要なメソッドを持つモジュールが include されます。

rspec-rails は、spec の type:（model・request・system など）に応じて、Rails のテスト用のモジュールを include します。どのモジュールを include するかで、テストがアプリケーションのどの層から処理を呼び出すかが決まります（図 31-4）。

model spec：モデルのクラスを直接呼ぶ。コントローラーやルーティングは通らない

request spec：get・post が Rails.application を Rack のアプリケーションとして呼ぶ。HTTP サーバーは通らない

system spec で Selenium を使うと、Capybara が Chrome などのブラウザーを操作する。ブラウザーはテスト用の Puma に HTTP で要求を送り、受け取った画面の JavaScript も実行する

rspec-rails: lib/rspec/rails/example/request_example_group.rb（コメントを除く）

request spec は Rails 自身の結合テスト（ActionDispatch::IntegrationTest）と同じ仕組みです。記事を表示する要求なら、存在する記事には 200、存在しない記事には 404 が返ることを確かめられます。

spec/requests/articles_spec.rb の例

このテストはルーティングからビューまでを通った結果を確認します。存在しない記事の要求で RecordNotFound が発生した場合、テスト環境の設定ファイルに config.action_dispatch.show_exceptions = :rescuable があれば、ミドルウェアの ShowExceptions が例外を 404 の応答に変えます（第16章「例外がエラー応答になるまで」）。一方、HTTP サーバーを通らないので、Puma の設定や Nginx は request spec では確かめられません。

図 31-4 テストの種類と通る層rspec-rails 8.1.0 の example グループのモジュールと、Testing Rails Applications（ガイド）をもとにまとめた図。

## トランザクションによる巻き戻し（transaction）

「テスト用の環境とデータベース」の節では、1つ目の例で作った記事が、2つ目の例では0件に戻っていました。これはデータベースのトランザクションを使っています。 トランザクションは複数の SQL の変更をまとめて扱う仕組みで、BEGIN で始め、COMMIT で変更を確定し、ROLLBACK で BEGIN からの変更をすべて取り消します（第20章「Transaction：まとめて確定し、まとめて取り消す」）。 テスト環境で、記事を作った後に ROLLBACK しました。

RAILS_ENV=test bin/rails runner で実行（SQL のログを表示）

出力（INSERT の列を省略）

SAVEPOINT はトランザクションの途中に付ける印で、ROLLBACK TO SAVEPOINT でその印まで戻せます（第25章「入れ子のトランザクション」）。 after_commit は COMMIT の後に自動で呼ばれるコールバックです（第24章「after_save と after_commit」）。 接続は Rails と MySQL の間の通信路で、ActiveRecord は接続プールから1本ずつスレッドに貸し出します（第25章「接続プール」）。

rails_helper.rb の config.use_transactional_fixtures = true は、各例をデータベースのトランザクションで包み、例が終わったらロールバックする設定です。テストのログを見ると、次の順に SQL が実行されていました。

例の中の create! は、外側にテストのトランザクションがあるので SAVEPOINT になります（第25章「入れ子のトランザクション」）。テストのトランザクションを始めるのは、test_fixtures.rb から呼ばれる接続プールの pin_connection! です。

activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb（368〜382行目）

読み取れることが2つあります。1つ目は、接続が1本に固定（pin）されることです。同じプロセスの別のスレッドが接続を求めても、この接続が渡されます。2つ目は、トランザクションが joinable: false で始まることです。Rails の begin_transaction は、外側が参加不可（joinable でない）のときに、内側のトランザクションの終わりで after_commit を実行するように作られています（transaction.rb の run_commit_callbacks = !current_transaction.joinable?）。デモで確かめました。

実際には COMMIT されていませんが、after_commit は実行されました。別のスレッドからも作成した行が見えたのは、固定された接続を共有しているからです。system spec でテストのスレッドと Puma のスレッドが同じデータを見られるのも、この仕組みによります（図 31-5）。

図 31-5 テストのトランザクションRails 8.1.4.1 の test_fixtures.rb・connection_pool.rb・transaction.rb を読み、デモのテストのログで確かめてまとめた模式図。

トランザクションによる巻き戻しが適用されない、または期待どおりに動かない場合があります。

別のプロセス：Sidekiq のプロセスや、別に起動したサーバーは別の接続を使うので、COMMIT されていない行は見えません（第28章「トランザクションと投入の時刻」）。テストではジョブをテスト用のアダプターに入れ、同じプロセスで実行します（ジョブとメールのテスト）

並行するトランザクション：第24章「一意性の検証と競合」の一意性の競合のように、複数のスレッドが別々のトランザクションで動く処理は、1本の接続を共有するので再現できません。ガイドは、そのテストのクラスでトランザクションを無効にし（self.use_transactional_tests = false）、作ったデータを自分で消すよう説明しています

## fixtures と FactoryBot（data）

テストで使うデータを用意する方法には、fixtures と FactoryBot があります。 fixtures はテーブルの行を名前付きで YAML（字下げで階層を表すデータの書き方）のファイルに並べます。 FactoryBot はレコードの作り方（ファクトリー）を Ruby で定義しておき、例の中で create を呼んで作ります。

spec/fixtures/authors.yml（デモ）

spec/factories/authors.rb（デモ）

fixtures の alice は authors テーブルの1行になり、例の中では authors(:alice) で読めます。 ファクトリーの sequence は作るたびに番号を変えた値（著者1、著者2…）を作ります。article のファクトリーの author の行は、記事を作るときに著者も作ることを表します。

テストのデータの用意には、YAML で書く フィクスチャー（fixtures）と、Ruby で書く FactoryBot がよく使われます。前節のログのとおり、fixtures は実行の最初に1回だけ投入されて COMMIT され、各例はそれを前提に始まります。id はラベル（alice）から計算された値（663665735）になります。FactoryBot の create は、例の中で毎回 INSERT します。

create(:article) は、ファクトリーの author の行に従って著者も作りました。関連の多いファクトリーでは、1つの create が多数の INSERT になり、テストが遅くなる主な原因になります。build_stubbed は SQL を実行せずに、id を持ち保存済みに見えるオブジェクトを作ります。データベースを使わない処理のテストに向いています。

項目 | fixtures | FactoryBot |

投入の時点 | 実行の最初に1回（全例で共有） | 例の中で create を呼ぶたび |

速さ | 例の数が増えても投入は1回 | 関連を含めて毎回 INSERT |

データの見通し | 全例に同じデータがあるので、件数を数えるテストで前提がずれやすい | 例ごとに必要なデータだけを作る |

## テストデータの作成範囲と副作用を選ぶ（test-fixture-boundaries）

たとえば記事一覧が新しい記事を表示するかを試すとします。let(:article) { create(:article) } は、article を初めて参照した時点で記事を保存します。同じ例の中で2回目に参照すると、最初に作った記事が返ります。

記事に触れる前に get articles_path を呼ぶと、その応答を作った時点では記事はまだ DB にありません。比較のために後から article.title を読んでも、すでに受け取った一覧の内容は変わりません。要求の前に明示的に記事を作るか、各例の開始時に作成する let! を使います。before には各例に共通の準備を置きます。

次の図は同じ例を let（左）と let!（右）で書いた場合に、例の中で何が起きるかを上から時間の順に並べたものです。左端の列は例の中で実行するコードです。真ん中の get articles_path の行で、2つの列の結果が分かれます。

let と let! で記事を作る時点本文の記事一覧の例をもとにした模式図。上の行は spec に書く定義、左端の列は例の中で実行する順のコード。赤い文字は一覧に記事が出ない結果を表す。

FactoryBot の trait :published のような名前付きの変化を使うと、基本の factory を小さく保ち、記事の公開や付随するデータを各例が選べます。build、build_stubbed、create の選び方に加え、factory 内の関連が実際に何件 INSERT するかも見ます。作るだけで大量の関連を作る定義を避けると、テストの前提と時間を把握しやすくなります。

スタブは依存先の戻り値を差し替え、モックは依存先が決めた約束どおり呼ばれたかを確かめる方法です。HTTP/API などアプリの外との境界に使うと、通信に依存せずに成功・タイムアウト・エラーの経路を再現できます。アプリ内部では、メソッドの呼び順を全て固定するより、保存結果や応答のような外から見える変化を確認すると、仕様が同じまま実装を整理できます。

外部の HTTP 応答をテスト内で返す例

テスト全体で外部通信を止める場合は、ブラウザードライバーが使うローカルの接続を許可するなど、スイートが必要とする経路を確認します。記録済み通信を再生するツールを使う場合も、記録にトークンや個人情報が入らないようにします。

## ジョブとメールのテスト（jobs-mail）

ジョブは後で実行する処理の単位で、キューに入れておき、Sidekiq などの別のプロセスが取り出して実行します（第28章「ジョブが投入されて実行されるまで」）。 ジョブをキューに入れる部品をアダプターと呼び、テスト環境ではジョブを実行せずに記録するだけのテスト用のアダプターを使います。 「ジョブを登録した」ことと「ジョブの処理が成功した」ことは別なので、登録したクラスと引数を確かめ、必要ならジョブを実行して結果も確かめます。

メールは「テスト用の環境とデータベース」の節で見た delivery_method = :test により、送らずに ActionMailer::Base.deliveries の配列に入ります。deliver_later はメールを送るジョブを登録するだけなので（第29章「deliver_now と deliver_later」）、登録したことと、ジョブを実行して配列にメールが入ったことを分けて確かめます。

テスト環境では、ActiveJob のアダプターの既定値が :test です（activejob の railtie.rb に Rails.env.test? ? :test : :async）。デモでも、テスト環境の設定ファイルにアダプターを書いていませんが、TestAdapter になっていました。TestAdapter はジョブを実行せず、投入されたジョブを配列に記録します。

spec/jobs/mail_spec.rb（デモ、抜粋）

deliver_later の時点ではメールは送られず、perform_enqueued_jobs で記録されたジョブを同じプロセスで実行すると、テスト用の配送方法（delivery_method = :test）の deliveries に入りました。rspec-rails は、Rails 用のすべての例に ActiveJob::TestHelper を include しています。

次の図は上のコードでジョブとメールがどこに入るかを、2つの時点に分けて並べたものです。上の段を左から右へ、右端の矢印で下の段へ移り、下の段を右から左へ読んでください。記録したジョブの配列と deliveries の配列は別のものです。

deliver_later から deliveries に入るまでこの節の mail_spec.rb の実行結果をもとにした模式図。緑の箱はデータを入れる配列、実線の矢印は処理の流れを表す。TestAdapter はテスト環境の ActiveJob のアダプターの既定値。

Sidekiq::Job を直接使うジョブ（第28章「ActiveJob 経由と Sidekiq の直接利用」）は ActiveJob を通らないので、これらのマッチャーでは確かめられません。Sidekiq の gem の Sidekiq::Testing を使い、fake（配列に記録）か inline（その場で実行）を選びます。

## リクエスト・ブラウザー・CI の実行条件を揃える（integration-ci）

Devise を使う構成では request spec に Devise::Test::IntegrationHelpers を組み込んで sign_in(user) で認証済みの条件を作れます。ログインそのものを試す目的なら、フォームやログインのリクエストを経由して、セッション成立を別のテストで確認します。

system spec では Capybara を使ってフォームに入力し、ボタンを押せます。driven_by で選ぶドライバーによって動かし方が変わります。:rack_test は Ruby からアプリを呼びます。JavaScript で入力欄が増えるところも試すなら、Selenium などのドライバーで実際のブラウザーを使います。画面のラベルやボタンの名前で操作対象を探せば、Capybara が対象の表示を待てます。

CI（継続的インテグレーション）では、PR と更新を契機に同じ設定でテストを実行します。GitHub Actions で Ruby を用意するなら ruby/setup-ruby の bundler-cache: true を使えます。MySQL や PostgreSQL を使うスイートならサービスと接続用のテスト設定を用意し、RAILS_ENV=test bin/rails db:prepare でスキーマを揃えてから bundle exec rspec を実行します。ブラウザーの失敗時にはスクリーンショットを成果物として残せます。デプロイへ進む条件とテスト環境の設定をリポジトリで共有しておくと、手作業での確認漏れを減らせます。

## 外部サービスをスタブに替えてテストする（test-doubles）

送料の見積もりが外部サービスに依存していると、テストを実行するたびにネットワークやサービスの状態の影響を受けます。通常の戻り値やタイムアウト時の表示を確かめるテストでは、外部サービスを呼ぶクライアントをテスト用の代役に替えられます。

allow は、指定したメソッドが決めた値を返すか、例外を発生させるように差し替えます。この代役をスタブと呼びます。expect(...).to receive は呼び出し自体を確認します。外部サービスへの依頼が一度だけ送られることが仕様なら、呼び出し回数を確認します。画面に表示する値が仕様なら、内部の呼び出し順や回数まで固定するとテストを保ちにくくなります。

RSpec でクライアントの代役を使う例

instance_double(ShippingClient) を使うと、実際のクラスにないメソッドや合わない引数を指定したときに RSpec が検出します。HTTP の URL や JSON の変換はクライアント自体のテストで確かめます。アプリが外部 API の仕様に追従できているかは、仕様の資料や提供元のテスト環境でも確認します（第30章）。

ブラウザーでしか分からない挙動を system spec に残す

入力したタイトルが保存後に表示されるかは、フォームを操作する system spec で確かめられます。注文の認可や失敗応答は request spec で分岐ごとに確認し、system spec は入力から表示までを通して確認する場面に絞れます。

spec/system/articles_spec.rb の例

この例は JavaScript を使わないフォームを想定し、Capybara の RackTest ドライバーを使います。入力欄とボタンの名前は、対象の画面に合わせて指定します。JavaScript の動作も確認する例では、Selenium など実ブラウザーを操作するドライバーを選びます。

## まとめ（summary）

テストは、期待する結果と実際の結果をプログラムで比べるコードです。RSpec の expect(実際の値).to eq(期待する値) は == で比べ、失敗すると expected と got を表示します。

Rails は RAILS_ENV で環境を選び、テストは test の環境で、開発用とは別のデータベース（demo_test など）を使います。テスト環境の設定はメールを送らずに配列に入れるなど、テストのための値になっています。

spec は describe（グループ）・it（1つの例）・expect とマッチャー（確認）で書きます。成功する入力だけでなく、失敗するはずの入力の例も書き、コードに意図的な誤りを加えてテストが失敗することを確かめます。

describe は ExampleGroup の子クラスを作り、it は例ごとに作られるそのインスタンスを self として実行されます。let は LetDefinitions モジュールのメソッドで、例の中でメモ化されます。

request spec は Rails.application をミドルウェアから呼びます。画面の操作や JavaScript の動きは、ブラウザーを動かすドライバーを使った system spec で確かめられます。

テストのトランザクションは接続を固定し、参加不可のトランザクションとして始まります。例の中の保存は SAVEPOINT になり、after_commit も実行され、最後に ROLLBACK されます。

同じプロセスのスレッドは固定された接続を共有しますが、別のプロセスからは COMMIT 前のデータは見えません。並行するトランザクションのテストはトランザクションを無効にします。

fixtures は最初に1回投入され、FactoryBot の create は例ごとに関連を含めて INSERT します。

テスト環境の ActiveJob は TestAdapter で、perform_enqueued_jobs でジョブを同じプロセスで実行できます。
