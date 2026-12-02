# オートロードとリロード（Zeitwerk）

Rails では、コントローラーに require を書かなくても Article を使えます。ファイル名とクラス名の対応を手掛かりに、初めて参照したとき、ファイルを書き換えたとき、本番で起動したときの違いを調べます。

- クラス名から、Rails がどのファイルを探すかを説明できる

- まとめて読む場合と必要になった時点で読む場合を、読み込みのログで見分けられる

- 開発中のリロード後に古いクラスを参照し続ける例を読み、要求の前後に Rails が行う準備と後片付けを説明できる

## require でファイルを読み込む（require-file）

Ruby では別のファイルに書いたクラスを使うには、先にそのファイルを読み込んで実行しておく必要があります。Greeter クラスを greeter.rb に書き、main.rb から使う例で確かめます。

greeter.rb

main_without.rb（読み込まずに使う）と main.rb（読み込んでから使う）

実行結果（Ruby 4.0.9）

読み込まずに Greeter を使うと、Ruby は Greeter が何かを知らないので NameError（名前が見つからないときの例外）になりました。require_relative("greeter") は、このファイルと同じディレクトリの greeter.rb を探して実行します。実行すると class Greeter の定義が行われ、その後の行で Greeter が使えるようになります。

2回目の require_relative では「greeter.rb を実行しています」が表示されず、false が返りました。Ruby は読み込んだファイルの絶対パスを $LOADED_FEATURES という配列に記録し、記録にあるファイルはもう一度実行しません（図 14-1）。複数のファイルが同じ greeter.rb を読み込んでも、greeter.rb の実行は1回で済みます。require も同じ働きで、こちらは自分のファイルの場所からではなく、読み込みパス（$LOAD_PATH）に並んだディレクトリから探します。gem のファイルを読み込むときに使い、Bundler がその読み込みパスを準備します（第13章「gem と Bundler と require」）。

図 14-1 require_relative とファイルの実行main.rb と greeter.rb の実行結果をもとにした図。

普通の Ruby のプログラムでは、このように使うクラスのファイルを自分で読み込みます。読み込みを忘れたときのエラーは「uninitialized constant Greeter」でした。Rails のアプリケーションには、モデル・コントローラー・ジョブなどのファイルが多数あります。使うクラスごとに require を書くと手間がかかり、1つ書き忘れるだけでこのエラーになります。そこで Rails は、アプリケーションのクラスを使うときに require を書かずに済むようにしています。次の節では、このエラーに出てくる constant（定数）とクラスの名前の関係を見ます。

## クラスの名前は定数（constant）

Ruby では大文字で始まる名前を定数（constant）と呼びます。LIMIT = 3 のように値を入れて使い、変数と同じように名前で値を取り出します。class Greeter でクラスを定義すると、Ruby はクラスのオブジェクトを作り、それを Greeter という名前の定数に入れます。Greeter.new の Greeter は、この定数の参照です（第4章「クラスもオブジェクトである」）。

constants.rb

実行結果（Ruby 4.0.9）

ファイルの一番外側（トップレベル）で定義した定数は、Object クラスに属します。Object.const_defined?(:Greeter) は Object にその定数があるかを調べ、Object.const_get("Greeter") は文字列で指定した名前の定数の値を返します。定義していない Article を参照すると、NameError になりました。

module Admin の中で定義した Report は、Object ではなく Admin に属する定数になります。外からは Admin::Report と書いて参照します。このように、定数をまとめるモジュールを名前空間と呼びます（第5章「モジュールの2つの用途」）。名前空間を使うと、Admin の中の Report と、トップレベルの Report を、別のクラスとして同時に定義できます。図 14-2 は、constants.rb を実行した後に、どの定数がどこに属しているかを表しています。

図 14-2 定数とクラスconstants.rb の実行結果をもとにした模式図。

クラスの名前が定数なので、「Article を使う」ことは「Article という定数を参照する」ことです。定数がまだ無いときに、その名前からファイルを探して読み込めれば、require を書かなくても済みます。Rails はこの方法を使っています。次の節で、Rails のアプリケーションで確かめます。

## require を書かずにクラスを使う（without-require）

デモのアプリケーションのコピーに、メッセージを返すだけのクラスと、それを使うコントローラーを追加しました。どちらのファイルにも require は書いていません。

app/models/greeting.rb と app/controllers/basics08_controller.rb（検証用）

開発環境（development）の bin/rails server で起動し（手元の 3318 番のポートで受け付けるようにしています）、/basics08 を要求すると「こんにちは」が返りました。Basics08Controller の中で Greeting を使えたのは、Rails が greeting.rb を読み込んだからです。読み込まれる時点を bin/rails runner（アプリケーションを読み込んでから Ruby のコードを実行するコマンド）で確かめました。

Greeting を参照する前と後の $LOADED_FEATURES（開発環境）

起動が終わった時点では greeting.rb はまだ読み込まれておらず、Greeting を初めて参照したときに読み込まれました。Rails は、Greeting という定数が必要になると、名前から app/models/greeting.rb を見つけて読み込みます。このように、定数が必要になった時点でファイルを自動で読み込む仕組みを、オートロード（autoload）と呼びます。

サーバーを動かしたまま、greeting.rb のメッセージを書き換えて、もう一度要求しました。

ファイルを書き換える前と後の応答（開発環境。サーバーは再起動していない）

サーバーを再起動しなくても、次の要求から新しい内容が返りました。開発環境の Rails は要求を処理する前に、アプリケーションのファイルが変わったかを調べます。変わっていれば読み込み済みのクラスを捨て、次に参照されたときにファイルから読み込み直します。この仕組みをリロード（reloading）と呼び、この章では「再読み込み」とも書きます。コードを直すたびにサーバーを再起動しなくても、直した結果をすぐに確かめられます。リロードは、「環境ごとの設定」で見た enable_reloading が true のときに働きます（第13章「環境ごとの設定」）。

## 本番環境は起動時にまとめて読み込む（boot-load）

本番環境（production）では読み込み方が違います。起動が終わった直後に、app/ の中のファイルがいくつ読み込まれているかを、開発環境と本番環境で数えました。

loaded08.rb（bin/rails runner -e 環境名 loaded08.rb で実行）

実行結果（デモのコピー）

開発環境では起動の時点で1つも読み込まれていませんが、本番環境では26個すべてが読み込まれていました。本番環境の config.eager_load = true により、起動の途中でアプリケーションのクラスをまとめて読み込むためです。このように起動時にまとめて読み込むことを、一括読み込み（eager loading）と呼びます。読み込むファイルが増えるので起動には時間がかかりますが、要求の処理中にファイルを読み込むことがなくなります。

本番環境ではリロードも行いません。本番環境のサーバーで greeting.rb を書き換えても、応答は「こんにちは」のままで、サーバーを再起動すると「こんばんは」になりました（図 14-3）。本番環境に新しいコードを反映するには、サーバーを再起動します。

図 14-3 開発環境と本番環境で読み込む時点デモのコピー（Rails 8.1.4.1）での実測をもとにした図。

どちらの環境でも、Rails はファイルの置き場所と名前から、どのファイルにどの定数が定義されているかを決めています。開発環境では、Greeting を参照したときに、読み込むファイルとして greeting.rb を選ぶためにこの対応を使います。本番環境では、起動時に全部のファイルを読んだ後、ファイルごとに期待した定数ができたかを確かめるためにこの対応を使います。次の節ではその名前の決まりを見ます。

## ファイル名と定数名の対応（naming）

「require を書かずにクラスを使う」の節では、Greeting を参照したときに Rails が app/models/greeting.rb を読み込みました。 Rails がファイルを見つけられるのは、クラスの名前とファイルの置き場所が、次のように決まった形で対応しているからです。

ファイルの置き場所と定義する名前

ファイル名は小文字の単語を _ でつなぎ、定数名はそれぞれの単語の先頭を大文字にしてつなぎます。 admin ディレクトリは名前空間の Admin になり、その中のファイルは Admin::ArticlesController のように Admin の中の定数を定義します（「クラスの名前は定数」の節）。 この対応があるので、Article を使うファイルごとに require を書かずに済みます。

この対応を使ってファイルをオートロードするのは、Zeitwerk という gem です。Zeitwerk では、読み込みを受け持つオブジェクトをローダー（loader）と呼びます。1つのローダーは決められたディレクトリの中のファイルについて、どの定数をどのファイルからいつ読み込むかを管理します。 Rails は2つのローダーを用意しています。Rails.autoloaders.main は再読み込みの対象になるコードを、Rails.autoloaders.once は一度だけ読み込むコードを扱います。app/ の下のモデルやコントローラーは main が扱います。

ローダーが管理するディレクトリをオートロードパス（autoload paths）と呼びます。デモのアプリケーションで ActiveSupport::Dependencies.autoload_paths を表示すると、次のようになりました（ActiveStorage などの Engine の分は省略）。Engine は、gem が自分のモデルやコントローラーをアプリケーションに加えるための仕組みです（第13章「Railtie・Engine・Application」）。手元のアプリケーションでは bin/rails runner 'puts ActiveSupport::Dependencies.autoload_paths' で表示できます。

app/ の直下のディレクトリと concerns がそれぞれ独立したオートロードパスです。lib は config.autoload_lib で加わります。rails new が生成する config/application.rb には config.autoload_lib(ignore: %w[assets tasks]) と書かれていて、lib をオートロードパスに加え、ignore に挙げた lib/assets と lib/tasks を対象から外します。

各オートロードパスの中では、ファイルのパスが定数のパス（Admin::Report のように、名前空間と定数名を :: でつないだもの）に対応し、ディレクトリが名前空間になります。オートロードパス自身は名前空間になりません。app/models/article.rb が定義する定数は Models::Article ではなく Article です。

ファイル | 定義すべき定数 |

app/models/article.rb | Article |

app/models/admin/report.rb | Admin::Report |

app/controllers/admin/reports_controller.rb | Admin::ReportsController |

app/models/concerns/taggable.rb | Taggable（Concerns::Taggable ではない。concerns 自体がオートロードパスのため） |

lib/middleware/timing.rb | Middleware::Timing（lib をオートロードの対象にしている場合） |

ファイル名から定数名への変換は、Rails の Inflector（単語の単数形・複数形や、大文字・小文字の形を変換する部品）が行います。既定では ActiveSupport の String#camelize（"article_comment" を "ArticleComment" にするメソッド）を使うので、html_parser.rb は HtmlParser になります。HTML のような略語を大文字のまま残して HTMLParser にしたいときは、設定で変換の結果を変えます。その設定が変換のどこで使われるかを確かめるために、Zeitwerk から呼ばれる Rails のメソッドを読みます。

railties/lib/rails/autoloaders/inflector.rb（12〜18行目）

camelize(basename, _abspath)：Zeitwerk がファイルやディレクトリを見つけるたびに呼ぶメソッドです。basename は拡張子を除いた名前（"article_comment"）、_abspath は絶対パスです。引数名の先頭の _ は、受け取っても使わない引数に付ける Ruby の書き方です。

@overrides[basename] || basename.camelize：@overrides は上書きの設定を入れたハッシュです。そのファイル名の設定があればその値を返します。設定が無ければ @overrides[basename] は nil なので、|| の右側の basename.camelize の結果を返します。

inflect(overrides)：渡されたハッシュを @overrides に加えます。上書きの設定を登録するときに呼びます。

HTMLParser にする設定は2通りあります。1つは、ActiveSupport::Inflector.inflections で acronym "HTML"（HTML を略語として大文字のまま扱う指定）を設定する方法です。もう1つは、Rails.autoloaders.main.inflector.inflect("html_parser" => "HTMLParser") のようにファイル名ごとに指定する方法です。前者は camelize の結果を変え、後者は上の @overrides に入ります。Rails ガイドは、前者を config/initializers/inflections.rb に、後者を config/initializers/zeitwerk.rb に書く例を示しています。

ファイル名と中の定義が規則に合っていないと、定数を参照したときに例外になります。html_parser.rb に class HTMLParser と書き、上の設定をしていない場合を、Rails を使わずに Zeitwerk のローダーだけで確かめました。参照する名前によって、例外のメッセージが変わります。

html_parser.rb に class HTMLParser と書いたときの例外（Zeitwerk 2.8.3、Ruby 4.0.9）

1つ目は、最初の節で require を忘れたときと同じメッセージです。ファイル名から決まった名前は HtmlParser なので、HTMLParser という名前に対応するファイルは無いものとして扱われます。2つ目は、HtmlParser のために html_parser.rb を実行したのに、その名前の定数が定義されなかったという意味です。この2つがどこで出るかは「定数を参照したときの処理」の節で見ます。

同じ食い違いは、略語のほかに次のような場合にも起きます。

ファイル | ファイルに書いた定義 | 規則から決まる定数 |

app/models/user_profiles.rb | class UserProfile | UserProfiles（ファイル名が複数形のまま定数名になる） |

app/models/admin/report.rb | class Report | Admin::Report（admin ディレクトリが名前空間になる） |

app/models/concerns/taggable.rb | module Concerns::Taggable | Taggable（concerns はオートロードパスなので名前空間にならない） |

## Module#autoload と setup（autoload）

「クラスの名前は定数」の節の最後で、定数がまだ無いときに、名前からファイルを探して読み込めれば require を書かずに済むと述べました。 そのためには、定数が使われる前に「この名前が必要になったら、このファイルを読む」という対応を登録しておきます。 Ruby に組み込まれた Module#autoload はこの登録を行うメソッドで、登録した時点ではファイルを実行せず、定数が初めて使われた時点で読み込みます。

Zeitwerk は、起動時にオートロードパスを調べ、見つけたファイルごとに、ファイル名から求めた定数名でこの autoload を登録します（サブディレクトリの中のファイルを登録する時点は、この節の後半で見ます）。 この登録を行うのが、ローダーの setup メソッドです。setup の時点では、ファイルはまだ実行されません。 article.rb が実行されるのは、その後で Article が参照されたときです。 この節では、まず Ruby の autoload の動きを小さなコードで確かめ、次に setup が autoload を登録する箇所を読みます。

Module#autoload は、Object.autoload(:Article, "/path/article.rb") のように、定数名とファイルのパスを渡して呼びます。これを実行しておくと、Article が初めて参照されたときに、Ruby がそのパスで require を呼び、ファイルを読み込みます。

「require でファイルを読み込む」の節の greeter.rb を、require_relative の代わりに autoload で読み込んで確かめます。

autoload_demo.rb

実行結果（Ruby 4.0.9）

出力の1行目と2行目は、Greeter を参照する前の状態です。Object.autoload?(:Greeter) は登録したパスを返し、$LOADED_FEATURES に greeter.rb はまだありません。3行目の「greeter.rb を実行しています」は Greeter.new の行で表示されたもので、ファイルはこの行で初めて実行されました。読み込みが済むと autoload? は nil を返し、$LOADED_FEATURES に greeter.rb が加わります。main.rb では require_relative を書いた行でファイルが実行されましたが、autoload では定数を参照した行で実行されます。

Rails は初期化の Finisher（初期化の最後にまとめて実行する処理。第13章「初期化処理の登録と並べ替え」）にある setup_main_autoloader で、オートロードパスをローダーに登録してから setup を呼びます。setup は各オートロードパスの直下にあるファイルとディレクトリを調べ、次のメソッドで autoload を設定します。どの定数にどのパスを登録するかを、ディレクトリの中身から決めている箇所です。ファイルとディレクトリで処理が分かれる点に注目して読みます。

zeitwerk/lib/zeitwerk/loader.rb（497〜518行目）

define_autoloads_for_dir(dir, mod, external:)：dir の直下を調べ、見つけた定数の autoload を mod に設定します。オートロードパスの直下を調べるときの mod は Object です。

@fs.ls(dir) do |basename, abspath, ftype|：dir の直下にある .rb ファイルとディレクトリを、名前の順に1つずつブロックに渡します。basename は名前（"article.rb"）、abspath は絶対パス、ftype は :file か :directory です。

if basename == @nsfile から next まで：@nsfile を設定したときだけ通る分岐です。@nsfile は Zeitwerk 2.8 で追加された、ディレクトリの中のファイルで名前空間を定義する機能の設定です。Rails は設定しない（既定値は nil）ので、この分岐は通りません。

basename.delete_suffix!('.rb')："article.rb" を "article" にします。

cname_for(basename, abspath)：前の節の Inflector の camelize を呼び、結果をシンボルにして返します。"article" からは :Article になります。

visit_file(cref, abspath)：その定数がまだ定義されておらず、autoload も設定されていなければ、abspath で autoload を設定します。同じ名前のディレクトリで設定済みのときは、ファイルのパスで設定し直します。

external:：mod が Object のように Zeitwerk の管理の外で定義されたものかどうかを渡す引数です。@nsfile の検査にだけ使われます。

このメソッドは、ファイルなら拡張子を除いた名前を定数名に変換し、そのファイルのパスで autoload を設定します。ディレクトリは名前空間のモジュール（admin/ なら Admin）になるので、そのモジュールの定数にも autoload を設定します。このとき、同じ名前の .rb ファイルでまだ autoload が設定されていなければ、ディレクトリのパスそのもので autoload を設定します（visit_subdir）。Cref は「どのモジュールの、どの名前の定数か」を表す Zeitwerk の内部クラスです。Cref の autoload メソッドは、この節の最初に見た Module#autoload を @mod.autoload(@cname, abspath) の形で呼ぶだけです。

どの autoload が設定されたかは、ローダーのログで確かめられます。デモのアプリケーションに app/models/admin/report.rb（Admin::Report）、app/models/shop.rb（Shop）、app/models/shop/item.rb（Shop::Item）を追加し、初期化の前に Rails.autoloaders.main.logger を設定して起動しました。

autoload set for Article, to be loaded from app/models/article.rb：Article に、article.rb のパスで autoload を設定しました。

autoload set for Admin, to be autovivified from app/models/admin：Admin に、ディレクトリのパスで autoload を設定しました。autovivify は、参照されたときにモジュールを自動で作ることを指す Zeitwerk の用語です。作る処理は次の節で見ます。

earlier autoload for Shop discarded とその次の行：Shop にディレクトリで設定した autoload を取り消し、shop.rb のパスで設定し直しました。

手元のアプリケーションで同じログを見るには、config/application.rb の load_defaults の行より後に Rails.autoloaders.log! と書いて起動します。ログは標準出力（ターミナル）に表示されます。NameError を調べるときに、その定数の autoload がどのファイルに設定されたか、または設定されなかったかを、このログで確かめられます。

図 14-4 は、このログの時点で Object に設定されている autoload です。左がファイル、右が autoload で、矢印は「このファイルやディレクトリから、この autoload を設定した」ことを表します。admin/ と shop/ の中にある report.rb と item.rb からは矢印が出ていません。

図 14-4 setup 直後の autoload上のログを図にしたもの。setup は各オートロードパスの直下だけを調べ、サブディレクトリの中身は親の名前空間が作られたときに調べる。

ディレクトリは名前の順に調べられるので、shop/ が shop.rb より先に見つかり、いったんディレクトリで autoload が設定されてから、shop.rb の発見で置き換えられています。setup の時点では、admin/ と shop/ の中のファイルには autoload が設定されていません。起動時に調べるのは直下だけなので、ファイル数が多くても setup は短時間で終わります。

## 定数を参照したときの処理（require-hook）

前の節のログには、ディレクトリのパスで設定した autoload がありました（Admin）。ディレクトリは Ruby のファイルとして実行できません。この節では、ディレクトリで設定した autoload から Admin がどう作られるかと、「expected file ... to define constant ..., but didn't」という例外がどこで出るかを見ます。

autoload を登録した定数が参照されると、Ruby は登録されたパスを引数にして Kernel#require を呼びます。前の節の autoload_demo.rb で greeter.rb が実行されたのも、この require によるものです。普段書いている require は Kernel モジュールのメソッドで、どのオブジェクトからも呼べます（第4章「Object・Kernel・BasicObject」）。

Zeitwerk はこの require を独自のメソッドで置き換えています。置き換える目的は2つあります。1つは、ディレクトリのパスが渡されたときに、ファイルを実行する代わりにモジュールを作ることです。もう1つは、ファイルを実行した後に、期待した定数が本当に定義されたかを確かめることです。置き換えた後の require を次に示します。

zeitwerk/lib/zeitwerk/core_ext/kernel.rb（23〜43行目）

Zeitwerk::Registry.autoloads.registered?(path)：Zeitwerk が autoload に設定したパスの一覧から path を探し、設定したローダーを返します。一覧に無ければ nil を返します。if loader = ... は、戻り値を loader に入れ、その値が nil でなければ中に進む書き方です。

zeitwerk_original_require(path)：置き換える前の require です。Zeitwerk は置き換える前に、元のメソッドへこの別名を付けています。戻り値は最初の節で見たとおり、ファイルを実行したら true、読み込み済みなら false です。

外側の else より後：require "json" のように、Zeitwerk が設定していないパスが渡された場合です。元の require をそのまま呼びます。$LOADED_FEATURES.last は今読み込まれたファイルの絶対パスです。それが Zeitwerk の設定したファイルだったときだけ、次に説明する確認をします。

渡されたパスが Zeitwerk の登録したものなら、2つの場合に分かれます。

.rb ファイルの場合：元の require（zeitwerk_original_require）でファイルを実行し、__on_file_autoloaded で、期待した定数が本当に定義されたかを確かめます。定義されていなければ、expected file ... to define constant ..., but didn't というメッセージの Zeitwerk::NameError を投げます（loader/callbacks.rb の 9〜33 行目）。

ディレクトリの場合：ディレクトリは require できないので、元の require は呼びません。__on_dir_autoloaded が Module.new を作って定数に設定し、そのディレクトリの中身に autoload を設定します（同じファイルの 52〜70 行目）。ディレクトリから作られたこのモジュールを、Zeitwerk は暗黙の名前空間（implicit namespace）と呼びます。

図 14-5 は、admin.rb が無い状態で Admin::Report を参照したときの流れです。① で Admin がディレクトリから作られ、② で report.rb が読み込まれます。右の列が、上の require の中で行われる処理です。

図 14-5 Admin::Report を参照したときの流れ模式図。Admin のためのファイル（admin.rb）が無いので、Admin はディレクトリから作られたモジュールになる。

デモのアプリケーションで実際に参照したときのログは次のとおりです。

Admin::Report を参照した後の3行のうち、1行目の autovivified は図の ① の Module.new です。2行目で admin/ の中の report.rb に autoload が設定され、3行目が ② の読み込みです。setup のログには無かった Admin::Report の autoload は、Admin が作られた後に設定されています。

このとき Admin.class は Module でした。Admin に共通の処理を持たせたい場合は、app/models/admin.rb に module Admin を書きます。

ここまでの内容から、定数が見つからないときの例外は2種類あり、出している所が違うことが分かります。メッセージを見ればどちらかを判断でき、確かめる場所が決まります。

メッセージ | 起きていること | 確かめること |

uninitialized constant Foo (NameError) | Ruby が出す例外。Foo という定数が無く、その名前の autoload も設定されていない | ファイルがオートロードパスの中にあるか。ファイル名とディレクトリ名から決まる定数名が、参照した名前と同じか（複数形、略語、名前空間）。初期化ファイルの中で参照していないか（「初期化中のオートロード」の節） |

expected file ... to define constant Foo, but didn't (Zeitwerk::NameError) | Zeitwerk の __on_file_autoloaded が出す例外。autoload は設定されていて、ファイルも実行したが、Foo が定義されなかった | メッセージにあるファイルを開き、class や module の名前と入れ子を、メッセージにある定数名と比べる |

注意

Zeitwerk による require の置き換えは require_relative には適用されません（kernel.rb のコメントに理由が書かれています）。Ruby の require_relative は require を呼ばずにファイルを読み込むので、上のメソッドを通りません。そのため、定数が定義されたかの確認も、読み込んだことの記録も行われません。オートロードパスの中のファイルを require や require_relative で読み込むと、Zeitwerk の管理とずれるので、オートロードの対象のファイルは定数の参照だけで読み込みます。

## ファイルで定義した名前空間（explicit-namespace）

前の節の Admin にはディレクトリしか無く、Zeitwerk がモジュールを作りました。この節では、モデルの Shop を app/models/shop.rb に書き、Shop に関係するクラスを app/models/shop/item.rb に Shop::Item として置く構成を見ます。モデルのファイルと同じ名前のディレクトリを作り、そのモデルに関係するクラスをまとめるときの形です。

shop.rb と shop/ の両方がある場合、Shop は shop.rb で定義する明示的な名前空間（explicit namespace）になります。この構成では、次のように class Shop の本体の中で Shop::Item を使うことがあります。そのため、shop.rb を実行している途中で Shop::Item を参照できなければなりません。

app/models/shop.rb（検証用）

図 14-4 で見たとおり、setup の直後には Shop::Item の autoload が設定されていません。autoload の設定が ITEM_CLASS = Shop::Item の行より遅れると、この行は NameError になります。Admin のときは Zeitwerk が自分でモジュールを作ったので、作った直後に中身の autoload を設定できました。Shop は shop.rb の class Shop の行で Ruby が作るので、Zeitwerk は作られた時点を別の方法で知る必要があります。

つまり、Shop という定数が作られた直後に、shop/ の中身へ autoload を設定しなければなりません。Zeitwerk 2.7 以降は、定数が追加されたときに Ruby が呼ぶ Module#const_added を使っています。このメソッドが呼ばれる時点を、Zeitwerk と同じ形の小さなコードで確かめます。

const_added.rb

実行結果（Ruby 4.0.9）

const_added は、定数が追加されたモジュールを self、定数名のシンボルを引数として呼ばれます。トップレベルの class Shop では self が Object、cname が :Shop です。出力の順から、class Shop の本体が実行されるより前に呼ばれることが分かります。Zeitwerk の実装は次のとおりです。

zeitwerk/lib/zeitwerk/core_ext/module.rb（3〜20行目）

#: (Symbol) -> void：引数と戻り値の型を書いたコメントです。実行には関係しません。

Zeitwerk::Registry.explicit_namespaces.loader_for(self, cname)：setup が「同じ名前の .rb ファイルとディレクトリの両方がある」と判断した定数の一覧から、追加された定数を探します。一覧にあればそのローダーを返します。一覧に無ければ nil を返すので、ほとんどの定数では何もせずに super へ進みます。

const_get(cname, false)：追加された定数の値（Shop クラス）を取り出します。false は、親クラスなどをさかのぼって探さない指定です。

unless namespace.is_a?(Module)：値がクラスでもモジュールでもなければ例外にします。クラスは Module のサブクラスなので、class Shop はこの検査を通ります。

loader.__on_namespace_loaded(cref, namespace)：shop/ の中身を調べ、Shop に autoload を設定します。前の節でディレクトリからモジュールを作った直後に呼ばれるのと同じ処理です。

super：Ruby にもともとある const_added を呼びます。

このモジュールを Module に prepend（第5章「prepend：クラスより先に探されるモジュール」）しているので、どのクラス・モジュールで定数が追加されても、まずこの const_added が呼ばれます。登録済みの明示的な名前空間なら、__on_namespace_loaded がそのディレクトリの中身に autoload を設定します。ログでも、shop.rb の実行が終わる前に Shop::Item が読み込まれています。

1行目は const_added から設定された Shop::Item の autoload、2行目は ITEM_CLASS = Shop::Item の行での読み込みです。3行目の「constant Shop loaded」は shop.rb の実行が最後まで終わってから出るので、Shop::Item の行より後になります。

次の図は、Shop を参照してから shop.rb の実行が終わるまでを、上から時間の順に並べたものです。大きな枠の中が shop.rb を実行している間で、右の列は各時点で出るログの行です。

Shop を参照したときの処理の順とログ上のログをもとにした模式図。破線の矢印は、その時点で右のログの行が出ることを表す。ログの行は、先頭の Zeitwerk@rails.main: とファイルのパスを省略した。

Rails 7.2 との違い

Rails 7.2.4 と 8.1.4.1 の railties は、どちらも zeitwerk を ~> 2.6 で指定しています。Zeitwerk 2.7.0（2024年10月）で TracePoint の使用をやめて const_added に切り替え、Ruby 3.2 以上が必要になりました。業務のアプリケーションの Ruby が 3.2 未満なら Zeitwerk は 2.6 系になり、明示的な名前空間の検出には TracePoint（Ruby の実行中に起きた出来事を検出して、登録した処理を呼ぶ仕組み）が使われます。規則と結果は同じです。

## 本番環境の一括読み込み（eager-load）

「本番環境は起動時にまとめて読み込む」の節で、本番環境では起動時に app/ のファイルがすべて読み込まれることを確かめました。 この節では、その一括読み込みを Rails と Zeitwerk のどの処理が行うかを見ます。

一括読み込みでも、ファイル名と定数名の対応は使われます。オートロードと同じく、ファイルを読み込んだ後に、名前から期待した定数が定義されたかを確かめるからです。 何を読み込むかは Rails の設定（config.eager_load など）と、Zeitwerk が管理するディレクトリの両方で決まります。

production では config.eager_load = true です。このとき、初期化の最後に Finisher の eager_load! が Zeitwerk::Loader.eager_load_all を呼び、ローダーが管理しているファイルをすべて読み込みます（第13章「Finisher と一括読み込み」）。一括読み込みでも、ファイルを直接 require するのではなく、ファイルに対応する定数を参照（const_get）して読み込みます。この参照でも「定数を参照したときの処理」の節で見た require が呼ばれるので、定数が定義されたかの確認も同じように行われます。

このため、ファイル名と定数名の食い違いは production の起動時に例外になります。第11章「ミドルウェアの形」で作った Timing ミドルウェア（応答に処理時間のヘッダーを加えるクラス）を lib/middleware/timing.rb に置いて確かめました。config/application.rb は rails new が生成したままの config.autoload_lib(ignore: %w[assets tasks]) で、lib/middleware はオートロードの対象に入っています。この状態で production で起動すると、次の例外で起動に失敗しました。timing.rb が定義しているのは、トップレベルの class Timing です。

メッセージは「定数を参照したときの処理」の節で見た Zeitwerk::NameError と同じ形です。lib がオートロードパスなので、lib/middleware/timing.rb から決まる定数は Middleware::Timing です。一括読み込みがこのファイルを実行しても、定義されるのは Timing なので、定数の確認に失敗しました。1行目の callbacks.rb:31 は、その確認をしている on_file_autoloaded の位置です。

開発環境では動いていたのに本番環境の起動で失敗するのは、読み込むファイルの範囲が違うためです。開発環境で読み込まれるのは、参照された定数のファイルだけです。development では lib/middleware/timing.rb に対応する定数を参照するコードがないので、この誤りによる例外は起きません。

本番環境で起動する前にこの誤りを見つけるには、bin/rails zeitwerk:check を使います。このタスクはアプリケーションを一括読み込みし、問題が無ければ All is good! と表示します。上の構成では expected file lib/middleware/timing.rb to define constant Middleware::Timing, but didn't が表示され、ignore に middleware を加えると All is good! になりました。CI（変更を共有するたびにテストなどを自動で実行する仕組み）でこのタスクを実行すると、本番の起動時に初めて気付く事態を防げます。

直し方は、そのファイルをどう読み込みたいかで決まります。オートロードで読み込むファイルなら、ファイルの場所か定数名を変えて規則に合わせます。ミドルウェアのように自分で require して読み込むファイルなら、ignore でオートロードの対象から外します（「初期化中のオートロード」の節）。

Zeitwerk にはディレクトリと名前空間の対応を変える設定もあります。

ignore：そのファイル・ディレクトリを管理しない。自分で require するコードや、.rb 以外のファイルを置くディレクトリに使う。

collapse：ディレクトリを名前空間として扱わない。ファイルをディレクトリで分けて置きたいが、名前空間は付けたくないときに使う。たとえば app/models/shapes/circle.rb で Shapes::Circle ではなく Circle を定義したい場合。

do_not_eager_load：オートロードはするが、一括読み込みはしない。

lib の中のディレクトリを外すときは、ここまでの例のように config.autoload_lib の ignore に書きます。collapse はローダーのメソッドで、Rails ガイドは config/initializers のファイルに Rails.autoloaders.main.collapse("#{Rails.root}/app/models/shapes") のように呼ぶ例を示しています。

## 開発環境の再読み込み（reload）

「require を書かずにクラスを使う」の節で、開発環境では greeting.rb を書き換えると、次の要求から新しい内容が返ることを確かめました。 Rails のリロードは読み込み済みのクラスの中身を書き換えるのではありません。管理している定数を取り除き、同じ名前が次に参照されたときにファイルを読み込み直します。

読み込み直すと、同じ名前の新しいクラスのオブジェクトが作られ、定数 Article に入ります。 再読み込みの前に古い Article クラスを変数などに保存しておくと、その変数は古いクラスを指し続けます。 名前が同じであることと、Ruby のオブジェクトとして同一であることは別です。 この節では、ファイルの変更を見つける処理と、定数を取り除く処理を読んだ後、古いクラスが残る例をデモのアプリケーションで確かめます。

再読み込みを始めるのは、ミドルウェアの ActionDispatch::Reloader です（第11章「Rails のミドルウェアスタック」）。ActionDispatch::Reloader は、リクエストを内側へ渡す前に Rails.application.reloader の run! を呼びます。run! は、まず check でファイルが変わったかを調べます。変わっていれば、登録されているコールバック（決まった時点で呼ばれるように登録しておく処理）を実行します。再読み込みは、このコールバックの中で行われます。再読み込みのコールバックを登録しているのは、初期化処理の set_clear_dependencies_hook です。なお、ActionDispatch::Reloader は、「Executor の役割」の節で見る ActionDispatch::Executor（アプリケーションのコードを呼ぶ前後に、決まった処理を実行するミドルウェア）のサブクラスです。

後に示す図 14-6 の左の列が、リクエストごとに通る順です。「ファイルが変わったか」が上の check で、「はい」のときだけ右の再読み込みに進みます。次に引用する set_clear_dependencies_hook の一部は、ファイルの監視を用意し、変更があったときの処理を登録している箇所です。

railties/lib/rails/application/finisher.rb（203〜219行目）

config.reloading_enabled?：enable_reloading の値を返します。rails new が生成する設定では、開発環境だけが true です。

config.reload_classes_only_on_change：ファイルが変わったときだけ再読み込みする設定です。既定は true です。

config.file_watcher.new(*watchable_args, &callback)：ファイルを監視するオブジェクトを作ります。watchable_args は監視するファイルとディレクトリで、オートロードパスのディレクトリにある .rb ファイルが入ります。callback は引用した範囲の少し前で定義されている lambda（後で呼ぶ処理を入れたオブジェクト。第6章「Proc と lambda の違い」）で、変更があったときに実行する処理です。

reloaders << reloader：作ったオブジェクトを、監視するオブジェクトの一覧に加えます。check はこの一覧の updated? を呼び、1つでも変更があれば true を返します。

app.reloader.to_run(prepend: true) do ... end：ブロックを、Reloader の run のコールバックの先頭に登録します。check が true を返したリクエストで、ほかのコールバックより先に実行されます。

class_unload! do reloader.execute end：reloader.execute が callback を呼びます。class_unload! は、その前後で before_class_unload と after_class_unload のコールバックを実行します。

config.file_watcher の既定は、ファイルの更新時刻を比べる ActiveSupport::FileUpdateChecker です。変更があったときに実行される callback の中では、次の順に呼び出しが進みます。

ActiveSupport::Dependencies.clear が autoloader.reload を呼ぶ。

Zeitwerk の reload が unload と setup を順に実行する。

unload が、読み込み済みの定数を remove_const（定数を取り除くメソッド）で取り除き、読み込んだファイルを $LOADED_FEATURES から消す。

setup が、「Module#autoload と setup」の節と同じように autoload を設定し直す（loader.rb の 166〜252 行目）。

$LOADED_FEATURES からファイルを消すのは、最初の節で見たとおり、require は記録にあるファイルを実行しないからです。記録を消しておくと、次に定数が参照されたときに require がファイルをもう一度実行します。再読み込みの後には to_prepare のコールバックが実行されます（図 14-6 の 3）。to_prepare は次の節で使います。

図 14-6 開発環境での再読み込みRails 8.1.4.1 の ActionDispatch::Reloader・ActiveSupport::Reloader・Finisher の set_clear_dependencies_hook を読んでまとめた図。

デモのアプリケーションで、ファイルの更新と再読み込みを試しました。

a = Article.new：再読み込みの前のクラスから、インスタンスを作っておきます。

Rails.application.reloader.check!：ファイル監視に変更があったかを尋ねます。変更の前は false です。

FileUtils.touch(...)：article.rb の中身は変えずに、更新時刻だけを新しくします。既定のファイル監視は更新時刻を比べるので、これで変更があったと判定されます。直前の sleep 1.1 は、更新時刻が前の値と確実に変わるように入れています。

reloaded!：再読み込みが必要かどうかの記録を消す、Reloader の内部のメソッドです。

reload!：リクエストを待たずに、その場で再読み込みを実行します。

Object.autoload?(:Article)：パスが返りました。定数 Article は取り除かれ、「Module#autoload と setup」の節の autoload_demo.rb で登録の直後に見たのと同じ、参照を待つ状態に戻っています。

Article.object_id：この参照で article.rb がもう一度実行され、新しいクラスが作られました。値が 5016 から 5176 に変わったので、前とは別のオブジェクトです。

再読み込みの後、Article は新しいクラスオブジェクトになりました。再読み込みの前に作った a のクラスは、名前は同じ "Article" でも古いクラスオブジェクトのままです。クラスオブジェクトを定数以外の場所（クラス変数、gem の設定、再読み込みされないクラスの中など）に保存すると、このような古いクラスが残ります。

次の図は、上のコードの3つの時点で、定数 Article と変数 a がどのクラスを指しているかを、上の行から順に並べたものです。古いクラスの列を上から下へ見ると、a は最後まで object_id 5016 のクラスを指しています。

再読み込みの前後で Article と a が指すクラス上のコードの結果をもとにした模式図。破線の矢印は参照を表し、定数からは定数に入っているクラスを、a からは a.class が返すクラスを指す。破線の箱は、定数が無いことを表す。

業務では、次のような形でこの仕組みに出会います。

ファイルを保存したのに動作が変わらない：再読み込みされるのは、オートロードパスの中のファイルです。config/application.rb、config/initializers のファイル、オートロードの対象から外した lib/middleware のファイルは起動時に一度実行されるだけなので、変更したらサーバーを再起動します。

bin/rails console で古いコードのまま動く：コンソールではファイル監視が働きません。reload! と入力すると再読み込みされます。再読み込みの前に変数へ入れたオブジェクトは、上の a と同じく古いクラスのままです。

開発環境でだけ、直したはずのメソッドが古い動作をする、Article のインスタンスなのに is_a?(Article) が false になる：再読み込みされない場所に、古いクラスオブジェクトが保存されています。保存しない書き方は次の節で見ます。

## 初期化中のオートロード（boot-time）

外部のサービスの接続先のように、起動したときにアプリケーションのクラスへ設定しておきたい値があります。起動時に実行されるファイルは config/initializers にあるので、そこでクラスを参照する書き方を思い付きます。

config/initializers のファイルから再読み込み対象の定数を参照すると、Rails 8.1.4.1 では次のようになりました。

メッセージは、最初の節で require を忘れたときと同じ「uninitialized constant」です。app/models/article.rb は正しい場所にありますが、参照した時点が早すぎます。

第13章「初期化処理の登録と並べ替え」で見たとおり、Rails は起動時に初期化処理を決まった順に実行します。デモのアプリケーションでは184個ありました。config/initializers のファイルを実行する load_config_initializers は136番目です。main のローダーの setup を呼ぶ Finisher の setup_main_autoloader は171番目で、初期化ファイルより後に実行されます。そのため、初期化ファイルを実行している時点では、Article の autoload がまだ設定されていません。仮に読み込めたとしても、初期化ファイルは一度しか実行されないので、再読み込みの後は古いクラスを使い続けることになります。

補足

Rails 6.0 と 6.1 では、同じ書き方をしても例外にならず、読み込んだ定数を取り除いたうえで DEPRECATION WARNING: Initialization autoloaded the constant ... という警告を出していました。Rails 7.0 からは NameError になります。古いバージョンのアプリケーションでこの警告を見たときも、原因と直し方はこの節と同じです。

Rails ガイドは、目的に応じて次の書き方を示しています。

目的 | 書き方 |

再読み込みのたびに設定し直したい | Rails.application.config.to_prepare { ApiGateway.endpoint = "..." } |

起動時に一度だけ確認したい | config.after_initialize { ... } |

gem にアプリのクラスを渡したい | クラスではなく "User" のように名前の文字列を渡し、使う時点で constantize（文字列の名前から同じ名前の定数の値を取り出すメソッド）する |

再読み込みしないクラスとして初期化中に使いたい | config.autoload_once_paths のディレクトリに置く（once のローダーが扱う） |

1行目の書き方を、誤った書き方と並べます。ApiGateway は app/ の下に置いた、再読み込みの対象のクラスとします。

config/initializers/api_gateway.rb

to_prepare のブロックは、初期化ファイルを読み込んだ時点では実行されません。実行されるのは、起動時に main のローダーの準備が終わった後（第13章「設定ファイルが読まれる時点」）と、開発環境で再読み込みが起きるたびです（図 14-6 の 3）。再読み込みで作り直された ApiGateway は、前の節の Article の例と同じく新しいクラスオブジェクトなので、前に設定した endpoint の値を持っていません。to_prepare に書いておくと、そのたびに設定し直されます。

after_initialize のブロックは起動時に1回だけ実行されるので、必要なデータがあるかの確認のように、再読み込みの後にやり直す必要が無い処理に使います。

次の図は、上の2つの書き方で ApiGateway を参照する時点を、Rails の処理の順に左から並べたものです。一番上の行が Rails の処理で、その下の2行が2つの書き方です。

初期化ファイルから参照する時点左から右へ時間の順に並べた模式図で、ほかの初期化処理は省略した。番号は、initialize! が実行する184個の初期化処理の中の順番。

ミドルウェアのように、一度登録したら再読み込みされない場所に渡すクラスは、再読み込みの対象にしても意味がありません。lib に置いて require で読み込み、オートロードの対象からは外します（第11章「スタックの変更」の注意書き）。

## Executor の役割（executor）

コントローラーのアクションを書くとき、使い終わったデータベースの接続を返す処理や、前の要求で入れた値を消す処理は書きません。 こうした処理は、Rails がアクションを呼ぶ前と後に実行しています。 要求の前には、クエリの結果のキャッシュなどを使える状態にします。要求の後には、例外が起きた場合も含めて後片付けをして、前の要求の値が次の要求に残らないようにします。 この前後の処理を登録しておき、アプリケーションのコードを呼ぶたびに実行する仕組みを、Executor と呼びます。

「開発環境の再読み込み」の節で見た再読み込みも、アプリケーションのコードがいつ実行中かを知る必要があります。古いクラスを使って処理している途中でそのクラスを取り除くと、処理の前半と後半で別のクラスを使うことになるからです。 そのため開発環境では、ファイル名と定数名の対応を扱うローダーに加えて、Executor が実行の始まりと終わりを記録します。 本番環境では再読み込みをしませんが、実行の前後の処理は同じように必要なので、Executor は本番環境でも働きます。

Rails のアプリケーションの Executor は、Rails.application.executor で参照できます。リクエストを処理するときは、ミドルウェアの ActionDispatch::Executor がこれを呼びます。このミドルウェアは production でも使われます。Executor がアプリケーションのコードの前に実行するものを run、後に実行するものを complete のコールバックと呼びます。

次のソースでは、run と complete がリクエストの処理のどの時点で実行されるかを確かめます。@executor は Rails.application.executor、@app は内側のミドルウェアです。

actionpack/lib/action_dispatch/middleware/executor.rb（13〜31行目）

state = @executor.run!(reset: true)：run のコールバックを実行します。戻り値の state は、後で complete! を呼ぶためのオブジェクトです。

response_finished << proc { state.complete! }：env["rack.response_finished"] は、応答を送り終えた後に呼ぶ処理を入れる配列です。サーバーがこの配列を用意していれば、complete! を呼ぶ処理を加えます。この行では登録するだけで、まだ呼びません。

response = @app.call(env)：内側のミドルウェアとコントローラーを実行します。response はステータスコード、ヘッダー、body の3要素の配列です（第11章「Rack の取り決め」）。

env["action_dispatch.report_exception"] の3行：env に記録された例外を、エラーの報告先（error_reporter）に渡します。run と complete には関係しません。

response << ::Rack::BodyProxy.new(response.pop) { state.complete! }：response.pop で配列の最後の body を取り出し、Rack::BodyProxy で包んで配列に戻します。BodyProxy は、body の close が呼ばれたときにブロックを実行します。

returned = true：ここまで例外が起きずに進んだことの記録です。引用の後に続く ensure は、returned が設定されておらず response_finished も無いときに complete! を呼びます。内側で例外が起きた場合も、complete のコールバックは実行されます。

つまり、complete! を呼ぶのは、内側の call から戻ったときではありません。サーバーが rack.response_finished（Rack 3 で追加された env の値）を提供していれば、応答の送信が終わった後です。提供していなければ、body の close のときです。このように遅らせるのは、body をストリーミング（本文を作りながら少しずつ送ること）で書き出している間も、データベース接続などが使える状態を保つためです。

図 14-7 Executor の run と completeRails 8.1.4.1 で ActiveSupport・ActiveRecord の Railtie が登録しているコールバックの主なもの。

Rails 8.1.4.1 で登録されている主なコールバックは次のとおりです。図 14-7 は、左が run、右が complete で、中央のアプリケーションのコードをこの2つが挟むことを表しています。

ActiveSupport：run で実行コンテキスト（実行中のコントローラーやジョブを、エラーの報告などから参照できるように入れておく場所）を用意し、complete で ActiveSupport::CurrentAttributes.clear_all（要求ごとの値を入れておく CurrentAttributes の値を消すメソッド）を呼ぶ（active_support/railtie.rb）。

ActiveRecord のクエリキャッシュ（同じ SQL の結果を保存して、2回目はデータベースに問い合わせない仕組み）：run で有効にし、complete で無効にして中身を消す（active_record/query_cache.rb）。

ActiveRecord の接続プール（データベースとの接続を作っておき、使い回すための置き場所）：complete で、トランザクション（複数の SQL をまとめて確定・取り消しする単位）の途中でなければ接続をプールに返す（connection_pool.rb）。

development：オートロードと再読み込みが同時に起きないようにするロック（InterlockHook）。ロックは、ある処理が終わるまでほかのスレッドの処理を待たせる仕組みです。アプリケーションのコードを実行している途中でクラスが取り除かれないように、run で取り、complete で返します。

同じリクエストの中で同じ SQL を2回実行しても2回目はデータベースに問い合わせないこと（第34章）や、Current.user の値が次のリクエストに残らないことは、この仕組みによるものです。ActiveJob のジョブの実行も、Reloader を通して Executor で包まれます（active_job/railtie.rb）。自分でスレッドを作ってアプリケーションのコードを実行する場合は、Rails.application.executor.wrap { ... } で包みます。

スレッドは、1つのプロセスの中で複数の処理を並行して進める単位です（第10章「プロセス、スレッド、Fiber の単位」）。コントローラーやジョブの中のコードは Rails が Executor で包んで呼ぶので、wrap を書く必要はありません。書くのは、Thread.new などで自分で作ったスレッドの中から、モデルなどのアプリケーションのコードを呼ぶときです。

自分で作ったスレッドでアプリケーションのコードを実行する

wrap はブロックの前に run のコールバックを、後に complete のコールバックを実行します。包まずに書くと、そのスレッドでは上の一覧の処理が実行されません。レビューで Thread.new の中にモデルの呼び出しを見つけたら、executor.wrap で包まれているかを確かめます（第39章「Executor とスレッド安全性」）。

## まとめ（summary）

require・require_relative はファイルを実行し、読み込んだファイルを $LOADED_FEATURES に記録して2回目は実行しません。読み込んでいないクラスを使うと NameError になります。

class でクラスを定義すると、クラス名の定数にクラスのオブジェクトが入ります。クラスを使うことは、その定数を参照することです。

Rails の開発環境では、定数を初めて参照したときにファイルを読み込み（オートロード）、ファイルが変わると次の要求の前に読み込み直します（リロード）。本番環境では起動時にすべて読み込み、変更の反映には再起動が必要です。

オートロードパスの中では、ファイルのパスが定数のパスに、ディレクトリが名前空間に対応します。変換は String#camelize と上書き設定で行われます。

Zeitwerk の setup は、各オートロードパスの直下に Module#autoload を設定します。サブディレクトリの中身は、親の名前空間が作られたときに設定します。

autoload が呼ぶ Kernel#require を Zeitwerk が置き換えており、ファイルなら定数が定義されたかを確かめ、ディレクトリならモジュールを作ります。

ファイルで定義する名前空間は、Module#const_added で検出し、クラス本体の中から子の定数を参照できるようにします。

「uninitialized constant」は、その名前の autoload が設定されていないときに Ruby が出す例外です。「expected file ... to define constant ..., but didn't」は、ファイルを実行しても期待した定数が定義されなかったときに Zeitwerk が出す例外です。

production は起動時にすべて読み込み、命名の誤りは起動時の例外になります。bin/rails zeitwerk:check で事前に確かめられます。

development は ActionDispatch::Reloader がファイルの変更を検出し、remove_const と setup のやり直しで再読み込みします。古いクラスオブジェクトを保存しないようにします。

config/initializers のファイルは main のローダーの準備より前に実行されるので、再読み込み対象の定数を参照すると NameError になります。再読み込みのたびに設定し直す処理は to_prepare に書きます。

Executor は、リクエストやジョブの前後でクエリキャッシュ、接続の返却、CurrentAttributes の消去などを行います。
