# 全体像とソースコードの調べ方

ブラウザーで記事の一覧を開くと、Rails のどのファイルが動くのでしょうか。画面に届く応答と Rails のログを見比べ、最後に、呼ばれたメソッドの定義をソースコードから探します。

- 記事の一覧を開いたときの要求と応答を curl の出力から読み取れる

- URL から画面ができるまでに、どのファイルが記事を探し、どのファイルが HTML を作るかを追える

- アプリで使っている gem のバージョンを調べ、実際に呼ばれたメソッドの定義を開ける

## HTTP の要求と応答（http）

要求と応答の意味、HTTP メソッドやステータスコードの基礎は 第1章 で説明します。ここでは記事一覧の通信記録を読み、ブラウザーに届く HTML を作った Rails のコードを見つけます。

この章では、記事一覧を開いたときの通信記録を読みます。例の http://127.0.0.1:3300/articles は、記録に使ったデモアプリの URL です。 まずこの節で、何を要求し、何が返ったかを確かめます。その結果を 「1つの要求を処理する順番」 のログと見比べると、表示された記事をどのコードが用意したかが分かります。URL を分けてみましょう。

http：使う規則です。

127.0.0.1：要求を送る先のコンピューターのアドレスです。127.0.0.1 は要求を送るコンピューター自身を表します。

3300：ポート番号です。1台のコンピューターで動く複数のプログラムのうち、どれに要求を届けるかを番号で区別します。デモでは、3300 番に届いた要求が Rails のアプリケーションに渡るようにしています。

/articles：パスです。サーバーの中のどのページを求めるかを表します。

ブラウザーの代わりに curl というコマンドを使うと、送った要求と返ってきた応答を文字のまま見られます。-v を付けると、送った要求を > で始まる行に、受け取った応答の先頭を < で始まる行に表示します。

curl -v http://127.0.0.1:3300/articles の出力（一部を省略）

要求の1行目の GET /articles HTTP/1.1 は、メソッド（GET）、パス（/articles）、HTTP のバージョンを並べたものです。2行目からはヘッダー（header）で、要求についての情報を「名前: 値」の形で1行に1つずつ書きます。Host は送り先のアドレスとポート番号、User-Agent は要求を送ったプログラム、Accept は受け取れるデータの種類です（*/* はどの種類でもよいという意味です）。ヘッダーの終わりは空行で示します。

応答の1行目の HTTP/1.1 200 OK は状態行で、200 がステータスコード（status code）です。ステータスコードは要求をどう処理したかを表す3桁の数で、200 は要求が成功したことを表します。続くヘッダーの content-type は本文が HTML であること、x-runtime は Rails が応答を作るのにかかった秒数、content-length は本文の長さが 2532 バイトであることを表します。空行の後に本文が続きます（図 2-1）。

図 2-1 HTTP の要求と応答curl -v の出力をもとにした模式図。ヘッダーの一部と本文の中身は省略しています。Puma は要求を受け取って Rails に渡すプログラムで、「1つの要求を処理する順番」の節で説明します。

応答の本文のうち body の部分（curl http://127.0.0.1:3300/articles の出力の一部）

HTML（HyperText Markup Language）は、ページの内容を <ul>（箇条書き）や <li>（その1項目）のようなタグで区切って書く形式です。ブラウザーは受け取った HTML を読んで、箇条書きなどの形で画面に表示します。<!-- と --> で囲んだ部分は HTML のコメントで、画面には表示されません。このコメントは開発環境の Rails が書き込んだもので、どのファイルから作った部分かを示しています。「1つの要求を処理する順番」の節で、このファイルの中身を見ます。

GET と POST

記事を読む GET と、コメントの入力内容を送る POST では、Rails が呼ぶアクションが変わります。デモのコメントの作成ページ（/articles/1/comments/new）が返す HTML には、次のフォームがあります。

GET /articles/1/comments/new の応答の本文（一部を省略）

method="post" と action="/articles/1/comments" は、送信ボタンを押したときに POST /articles/1/comments の要求を送ることを表し、入力欄の文字は comment[body]=入力した文字 の形で要求の本文に入ります。curl でも --data-urlencode で本文を付けると、POST の要求を送れます。次の例の /probe/strong は、第16章の検証用にデモに用意した URL で、受け取ったタイトルを文字で返します。

curl -v --data-urlencode "article[title]=はじめての記事" http://127.0.0.1:3300/probe/strong の出力（一部を省略）

要求のヘッダーの Content-Type は、本文がフォームと同じ「名前=値」の形式であることを表します。サーバーは本文から article[title] の値を取り出し、応答の本文で返しました。Rails のアプリケーションは届いた要求のメソッドとパスに応じた処理をして、ステータスコード・ヘッダー・本文からなる応答の内容を作ります。次の節では、Rails がそのためにどんな部品を用意しているかを、新しいアプリケーションを作って確かめます。

## rails new で作るアプリケーション（rails-new）

要求を受け取って応答を返すプログラムは、Ruby だけでも書けます。ただしその場合は、要求の1行目からメソッドとパスを読み取る処理、パスごとに処理を分ける処理、データベースから記事を読み出す処理、HTML を組み立てる処理などを、すべて自分で書くことになります。Rails はこれらの処理を Ruby で書いて用意したライブラリ（ほかのプログラムから使うために作られたプログラム）の集まりです。Rails を使う開発者は、決められたディレクトリに決められた名前でファイルを置き、どの記事を表示するか、何を保存するかといった、そのアプリケーションに固有の処理だけを書きます。要求を受け取ってから応答を返すまでの処理の流れは Rails の中に書かれていて、その途中で開発者が書いたコードを呼び出します。このように、処理の流れを用意して、その途中で開発者のコードを呼び出すライブラリをフレームワーク（framework）と呼びます。

Rails のアプリケーションは rails new コマンドで作ります。rails new blog を実行すると blog というディレクトリができ、その中にアプリケーションに必要なファイルが作られます。

rails new blog の出力（Rails 8.1.4.1。一部を省略）

作られたディレクトリ（ls と ls app の出力）

このうち、本書で多く扱う場所と、そこに置くものを次の表に示します。

場所 | 置くもの |

app/models | モデル：データベースのデータを読み書きするクラス |

app/controllers | コントローラー：要求ごとの処理を書くクラス |

app/views | ビュー：応答の HTML を作るためのテンプレート |

app/jobs、app/mailers | 後で実行する処理（ジョブ）、メールを送る処理 |

app/assets、app/javascript | CSS・画像・JavaScript のファイル |

config/routes.rb | どの URL の要求でどのコントローラーを呼ぶか（ルーティング） |

config/database.yml | 接続するデータベースの設定 |

db | データベースの構造を表すファイル（schema.rb）と、構造を変える手順のファイル（db/migrate） |

test | テストのコード |

Gemfile、Gemfile.lock | アプリケーションで使う gem（Ruby のライブラリ）とそのバージョン |

bin/rails | サーバーの起動などに使う rails コマンド |

モデル・コントローラー・ビューがどう分担して1つの要求を処理するかは、次の節で確かめます。ここでは、モデルとデータベースの関係を見ておきます。

データベースとマイグレーション

データベース（database）は、データを保存し、条件を指定して取り出せるようにするソフトウェアです。データは表の形で保存し、表をテーブル（table）、表の横の1行を行（レコード）、縦の1列を列（カラム）と呼びます。rails new で作ったアプリケーションは既定では SQLite（データを1つのファイルに保存するデータベース）を使い、本書のデモのアプリケーションは MySQL を使っています。

モデルとテーブルは bin/rails generate model で作れます。generate は決まった形のファイルをまとめて作るコマンド（ジェネレーター）です。記事を表す Article モデルを、タイトル（title、短い文字列）と本文（body、長い文字列）の列を持つように作りました。

bin/rails generate model Article title:string body:text の出力

db/migrate/20261116070332_create_articles.rb

db/migrate に作られたファイルをマイグレーション（migration）と呼びます。テーブルを作る、列を加えるといった、データベースの構造の変更を Ruby で書いたものです。このファイルは articles というテーブルを作り、title と body の列を加えます。t.timestamps は行を作った日時（created_at）と更新した日時（updated_at）の列を加えます。id の列は書かなくても作られます。1行目の ActiveRecord::Migration[8.1] の 8.1 は、このマイグレーションを作った Rails のバージョンです。

bin/rails db:migrate の出力

bin/rails db:migrate はまだ実行していないマイグレーションを実行して、データベースにテーブルを作ります（本番環境のデータベースを安全に変える方法は第46章で扱います）。作られたモデルのファイルには、クラスの定義しかありません。

app/models/article.rb

それでも Article を使ってテーブルに行を加えられます。< ApplicationRecord は、Article が ApplicationRecord のメソッドを受け継ぐことを表します。ApplicationRecord は rails new が app/models/application_record.rb に作ったクラスで、Rails の ActiveRecord::Base というクラスを受け継いでいます。次の例で使う create! と count は、Article がそこから受け継いだメソッドです。bin/rails runner はアプリケーションを読み込んだ状態で、引数に渡した Ruby のコードを実行するコマンドです。

bin/rails runner で実行

Article.create! は articles テーブルに行を1つ加え、その行の値を持つ Article のインスタンス（Article というクラスから作った、1件の記事のデータを持つ値。第4章）を返しました。Article.count はテーブルの行の数です。Rails はクラス名の Article を複数形にした articles をテーブル名として使い、テーブルの列を調べて、title や body と同じ名前で値を読み書きできるようにします。テーブルの1行は Article の1つのインスタンスとして扱います（図 2-2）。

図 2-2 モデルとテーブルrails new で作ったアプリケーションでの実行結果をもとにした模式図。updated_at の列は省略しています。

rails new で作ったアプリケーションには、要求を処理する部品と、それぞれのコードを置く場所が最初から決まっています。次の節ではデモのアプリケーションで、1つの要求をこれらの部品がどの順に処理するかを確かめます。

## 1つの要求を処理する順番（request-flow）

「HTTP の要求と応答」の節で curl から送った GET /articles を、デモのアプリケーションがどう処理したかを、関係するファイルとログ（アプリケーションが処理の内容を書き出した記録）で順に確かめます。デモのアプリケーションは開発用の設定（開発環境）で bin/rails server を実行して起動しています。このコマンドは Puma というプログラムを起動し、Puma がポートで要求を待って、届いた要求を Rails に渡します（第39章「Puma が受け持つこと」）。

ルーティング

Rails は最初に、要求のメソッドとパスから、どのコントローラーのどのメソッドを呼ぶかを決めます。この仕組みをルーティング（routing）と呼び、対応は config/routes.rb に書きます。デモの config/routes.rb の記事の部分は次のとおりです。

config/routes.rb（一部を省略）

bin/rails routes で、routes.rb から作られた対応を一覧にできます（-c articles で ArticlesController の分に絞りました）。

bin/rails routes -c articles の出力（一部を省略）

2行目は GET /articles の要求で ArticlesController の index メソッドを呼ぶことを表します（articles#index はこの組を短く書いたものです）。3行目の :id にはパスの一部が入り、GET /articles/1 なら id が 1 になります。(.:format) は /articles.json のように、末尾で応答の形式を指定してもよいことを表します。routes.rb の resources の1行から、記事の一覧（index）と1件の表示（show）の2つの対応ができています。ルーティングは第15章で扱います。

コントローラー

コントローラー（controller）は、要求ごとの処理をメソッドとして書くクラスです。ルーティングから呼ばれるメソッドをアクション（action）と呼びます。

app/controllers/articles_controller.rb（一部を省略）

index は記事を id の順に並べて先頭の3件を取り出す条件を作り、@articles に入れます。@ で始まる変数はインスタンス変数（第4章「クラスとインスタンス」）で、Rails はアクションの実行が終わった後、コントローラーのインスタンス変数をビューに渡します。show の params[:id] は、ルーティングでパスから取り出した id です。index も show も HTML を作るコードを書いていません。アクションが応答を指定しなかった場合、Rails は app/views/articles/index.html.erb のように、コントローラーとアクションの名前に対応するビューを使って応答を作ります。コントローラーは第16章で扱います。

モデルと SQL

モデル（model）は、データベースのテーブルを読み書きするクラスで、Article は articles テーブルに対応します（「rails new で作るアプリケーション」の節）。Article.order(:id).limit(3) は、データベースに送る命令を組み立てます。データベースに送る命令を書く言語を SQL（Structured Query Language）と呼びます。組み立てた SQL を to_sql で表示しました。

bin/rails runner で実行

SELECT は行を取り出す命令で、この SQL は「articles テーブルのすべての列を、id の小さい順に並べ、3行まで取り出す」という意味です。MySQL に、取り出す列を id・title・created_at に絞った同じ条件の SQL を送ると、次の3行が返りました。

MySQL で実行した結果

ただし、コントローラーで Article.order(:id).limit(3) を実行した時点では、SQL はまだデータベースに送られません。この式が返すのは SQL の条件を持ったオブジェクトで、記事のデータが必要になったとき（このアプリケーションではビューが記事を1件ずつ表示するとき）に SQL を実行します。この仕組みは第22章「Relation は SQL をすぐに実行しない」で扱います。

ビュー

ビュー（view）は応答の HTML を作るためのテンプレートです。HTML の中に Ruby のコードを埋め込む ERB という形式で書き、<%= %> の中に書いた Ruby の式の結果がその位置に入ります。

app/views/articles/index.html.erb

app/views/articles/_article.html.erb

render @articles は @articles の記事を1件ずつ取り出し、そのたびに _article.html.erb を使って HTML を作ります。_article.html.erb の中では、取り出した記事が article に、何件目か（0から数える）が article_counter に入っています。dom_id(article) は記事の id から article_1 のような名前を作ります。こうして作った3つの <li> が「HTTP の要求と応答」の節で見た本文です。その外側の <html> や <head> の部分は、すべてのページで共通に使うレイアウト（app/views/layouts/application.html.erb）から作られます。ビューは第27章で扱います。

ログで順番を確かめる

この要求を処理したときに、Rails が出力したログです。

bin/rails server の出力（GET /articles の1件分）

1行目の Started は要求を受け取ったこと、2行目の Processing by ArticlesController#index は、ルーティングで決まったアクションを実行し始めたことを表します。Rendering の行でビューの処理が始まり、その後の Article Load の行で SQL が実行されていて、次の ↳ の行から、その SQL を実行させたのがビューの index.html.erb だと分かります。Rendered collection の行は _article.html.erb を3回使ったこと、最後の Completed 200 OK in 7ms は、ステータスコード 200 の応答を 7 ミリ秒で作り終えたことを表します。

次の図はこのログの行を出力された順に上から並べ、Processing の行から Completed の行までと、Rendering の行から同じファイル名の Rendered の行までを、それぞれ枠で囲んだものです。外側の枠から順に見ると、レイアウトの描画の中で index.html.erb の描画が進み、その途中で SQL が実行されたことが分かります。

GET /articles のログの行と、処理の始まりと終わり上の bin/rails server の出力をもとにした模式図。行の一部を … で省略し、行の字下げを枠の深さに合わせて変えています。右側の時間はログに出力された値で、枠の高さは時間に比例しません。

ログのほかの部分は次のように読みます。

1行目の Started の行は、Puma とルーティングの間で要求を処理するミドルウェアが出力しています。ミドルウェアは要求がルーティングに届く前と、応答が Puma に戻る前に通る処理です（第11章）。

1行目の for 172.29.0.1 は、要求を送った側のアドレスです。デモのアプリケーションは Docker のコンテナ（ほかのプログラムから分けた実行環境）の中で動かしています。コンテナの外で実行した curl の要求は、コンテナの中の Rails にはこのアドレスから届きます。

2行目の as */* は、要求された応答の形式です。curl は Accept: */* を送って形式を指定しなかったので、*/* と表示されました。ブラウザーで開いたときは as HTML と表示されます。

SQL の末尾の /* */ で囲んだ部分は SQL のコメントで、データベースは実行するときに読み飛ばします。開発環境の Rails が、この SQL を実行したコントローラー（articles）とアクション（index）を書き込んでいます（第34章「ActiveSupport::Notifications」）。

↳ の行の末尾の 3 は行番号です。index.html.erb で render @articles があるのは2行目ですが、開発環境の Rails は「HTTP の要求と応答」の節で見た BEGIN のコメントを出力するコードを、テンプレートの先頭に1行足してから実行します。このため、行番号はファイルより1つ大きく表示されます。

最後の行の Views: 5.0ms は HTML を作るのにかかった時間、ActiveRecord: 0.5ms (1 query, 0 cached) はデータベースの処理にかかった時間と、実行した SQL が1つだったことを表します。0 cached は前に実行した結果を使い回した SQL が無かったことを表します（第22章「クエリキャッシュ」）。GC は Ruby が使い終わったメモリーを回収する処理（ガベージコレクション）にかかった時間です。

業務でページの表示が遅いと言われたときも、同じ順でログを読みます。Completed の行で Views と ActiveRecord のどちらに時間がかかっているかを見て、SQL の行の数と ↳ の行から、どのファイルのどの行が SQL を実行させたかを確かめます。

図 2-3 1つの要求を処理する順番デモのアプリケーション（開発環境）での GET /articles のログをもとにした模式図。Puma と Rails の間のミドルウェアは省略しています。

ここまでの分担をまとめると、モデル（Article）がデータベースのデータを扱い、ビュー（index.html.erb）が HTML を作り、コントローラー（ArticlesController）が要求を受けてモデルを使い、結果をビューに渡します。この3つに分ける構成を、それぞれの頭文字を取って MVC（Model-View-Controller）と呼びます（図 2-3）。

それぞれの部品は名前で対応していて、routes.rb の resources :articles は ArticlesController に、ArticlesController の index は app/views/articles/index.html.erb に、Article モデルは articles テーブルに対応します。この名前の決まりに従っていれば、Rails は対応を設定ファイルに書かなくても部品を結び付けます。Rails のガイドはこの考え方を「設定より規約（Convention over Configuration）」と呼んでいます。

## Rails のその他の機能と本書の章（features）

Rails はここまでに見たルーティング・コントローラー・モデル・ビューのほかにも、Web アプリケーションでよく必要になる機能を用意していて、rails new で作ったディレクトリの多くはそのためのものです。次の表に、主な機能が何のためにあるかと、本書で扱う章を示します。

機能 | 何のためにあるか | コードを置く場所 | 扱う章 |

ルーティング | 要求のメソッドとパスから、呼ぶアクションを決める | config/routes.rb | 第15章 |

コントローラー（ActionController） | 要求ごとの処理を書き、応答を決める | app/controllers | 第16章 |

モデル（ActiveRecord） | テーブルの行を読み書きする。保存の前に値を検査する（例：タイトルが空なら保存しない） | app/models | 第21章〜第25章 |

マイグレーション | テーブルや列を作る・変える | db/migrate | 第46章 |

ビュー（ActionView）とアセット | 応答の HTML を作る。CSS・JavaScript・画像（アセット）をブラウザーに渡す | app/views、app/assets、app/javascript | 第27章 |

ActiveJob | メールの送信などをジョブとして登録する。別プロセスで実行する構成では、ワーカーがキューからジョブを取り出す | app/jobs | 第28章 |

ActionMailer・ActiveStorage | メールを送る。画像などのファイルを受け取って保存し、記事などに添付する | app/mailers、storage | 第29章 |

Action Cable・Action Text | Action Cable は WebSocket で通知を配信する。Action Text は書式付き本文を保存し、添付に Active Storage を使う | app/channels、モデルとフォームの宣言 | 第29章「Action Cable の通知と Action Text の本文」 |

Action Dispatch | Rack から受け取った要求をルーティングし、Cookie や例外応答を扱う | config/routes.rb、ミドルウェアの設定 | 第11章「Rails のミドルウェアスタック」 |

Active Model | テーブルに保存しない Ruby のクラスでも、入力値の検証などを使えるようにする。Active Record も利用する | フォーム入力を受け取るクラスなど | 第48章「Form Object：入力の単位と保存の単位を分ける」 |

Active Support | 時刻の計算、キャッシュ、計測イベントなどを他のコンポーネントに提供する | アプリの各ファイル | 第8章、第34章 |

Railties | Rails の起動手順を組み立て、コンポーネントや gem の初期化処理を登録する | config/application.rb、config/initializers | 第13章「Railtie・Engine・Application」 |

テスト | コードが期待どおりに動くかを確かめるコードを書いて実行する | test（本書のデモは RSpec を使い spec） | 第31章 |

セキュリティの機能 | ほかのサイトから利用者のブラウザーにフォームを勝手に送らせる攻撃などを防ぐ | 既定の設定で有効 | 第33章 |

キャッシュ | 一度作った結果を保存しておき、次の要求で使い回して速く応答する | config/environments など | 第34章 |

このほか、要求がルーティングに届く前に通る処理（ミドルウェア）は第11章、Rails の起動の手順は第13章、app のクラスを読み込む仕組みは第14章で扱います。

ここまでは、開発用の環境で起動した Puma に、curl から直接要求を送りました。利用者が実際に使う環境（本番環境）では、URL を https で始め、ブラウザーとサーバーの間の通信を TLS という方式で暗号化します（HTTPS）。多くの要求を処理するために、Puma の前に Nginx やロードバランサーを置き、Puma を動かすサーバーも複数にします。次の節では本番環境での構成要素と、それぞれを扱う章を示します。

## 本書が扱う構成要素（scope）

この節では本番環境で1つの要求が通るソフトウェアを、ブラウザーの側から順に示します。その説明に出てくる語のうち、ここまでに出ていないものを先に説明します。

IP アドレスは、ネットワークにつながったコンピューターを区別する番号で、「HTTP の要求と応答」の節の 127.0.0.1 もその1つです。 静的ファイルはデモの HTML の head にある /icon.png のように、要求のたびに内容が変わらず、ファイルをそのまま返せばよいものです。 rails new で作ったアプリケーションでは public ディレクトリに置きます。/articles の HTML のように、要求のたびに Rails が作る応答とは分けて扱います。

プロセスは実行中のプログラム、スレッドはプロセスの中で命令を順に実行する流れです。 Puma は複数のプロセスと、各プロセスの中の複数のスレッドを使って、複数の要求を同時に処理します（第39章「プロセスとメモリー」）。 Rack は、Puma のような Web サーバーが Ruby のアプリケーションを呼び出すときの、メソッドの名前と引数・戻り値の形を決めた規約です（第11章）。 Redis はデータをメモリーに置いて読み書きするデータベースです（第28章）。

図 2-4 では、まず左側の「ブラウザー」から「コントローラー」まで矢印を下にたどってください。先ほどの記事一覧の要求が、本番ではどこを通って自分の書いたコードに届くかが分かります。 続いて「コントローラー」から分かれる2本を見てください。一方で記事を読み、もう一方で画面を作ります。各部品の章番号は、その部品を詳しく調べたいときの参照先です。

図 2-4 本番構成と本書の章模式図。サーバーの台数、Puma のワーカー数、DB の構成は省略しています。

図の上から順に、各要素の役割を簡単に説明します。

ALB（Application Load Balancer）：AWS（Amazon が提供するクラウドサービス）のロードバランサーです。ブラウザーとの HTTPS 通信（TLS）をここで終わらせ、復号した（暗号を解いた）HTTP リクエストを複数のサーバーに振り分けます。図の「TLS を終端」は、暗号化した通信をここで終わらせることを指します。後ろのサーバーには、元のクライアントの IP アドレスや、元の通信が HTTPS だったことをヘッダーで伝えます（第41章）。

Nginx：各サーバーの前段で HTTP を受け取ります。画像や CSS などの静的ファイルは自分で返し、それ以外のリクエストを Puma に転送します。このように、受け取ったリクエストを後ろのサーバーに転送するサーバーをリバースプロキシ（reverse proxy）と呼びます（第40章）。

Puma：Ruby で書かれたアプリケーションサーバーです。HTTP リクエストを解析し、Rails アプリを Ruby のメソッド呼び出しとして実行します。複数のプロセス（ワーカー）と、各プロセス内の複数のスレッドで、同時に複数のリクエストを処理します（第39章）。

Rails アプリケーション：Puma から Rack という規約に従って呼び出されます。リクエストはまずミドルウェア（ルーティングの前後でリクエストとレスポンスを処理する部品。第11章）の列を通り、ルーティングで行き先のコントローラーとアクションが決まり、コントローラーがモデル（ActiveRecord）とビュー（ActionView）を使ってレスポンスを作ります（第2部〜第4部）。

MySQL：ActiveRecord が SQL を送るデータベースです（第3部）。

Redis と Sidekiq：時間のかかる処理（メール送信など）をリクエストとは別に実行する仕組みです。Rails はジョブを Redis に登録し、別プロセスの Sidekiq が取り出して実行します（第28章）。

第1部ではこの構成の説明に入る前に Ruby のオブジェクトモデルを扱います。オブジェクトモデルは、オブジェクト・クラス・メソッドがどう結び付いていて、メソッドを呼んだときにどの定義が実行されるかという仕組みのことです。Rails の内部コードはモジュールの組み込み、特異クラス、ブロック、メタプログラミングといった Ruby の機能を多用しています。たとえば、モデルに書く has_many :comments は Ruby のメソッド呼び出しであり、その実行結果としてクラスにメソッドが追加されます。この仕組みを説明できるようにすることが第1部の目的です。

オブジェクトとクラスは第4章、モジュールと特異クラスは第5章、ブロックは第6章、メタプログラミング（プログラムの実行中にメソッドやクラスを作るコードを書くこと）は第8章で説明します。has_many :comments が追加するメソッドは、この章の「メソッドの定義場所を調べる」の節で実際に確かめます。

## Rails の規約と設計思想（rails-way）

Rails は、ルーティング、DB 操作、ビュー、ジョブなどが一緒に動く形で提供されるフルスタックのフレームワークです。「1つの要求を処理する順番」の節の記事の例では、routes.rb・コントローラー・ビュー・モデル・テーブルが、名前の決まりに従うだけで結び付きました（設定より規約）。規約に従うと、開発者は名前の対応を設定に書かずに済み、アプリ固有の判断に集中できます。別の Rails アプリを読むときも、同じ決まりで部品の場所を探せます。Rails の規約と標準の部品（ディレクトリの構成、Active Record、resources のルーティングなど）に沿って書く進め方を、Rails Way と呼ぶことがあります。この考え方は、Rails の作者 DHH が Rails Doctrine にまとめています（第53章「Rails Doctrine の9つの柱」）。

規約は変えられます。たとえば、既存の DB のテーブル名が blog_posts で、Article というモデルから読み書きしたいときは、モデルでテーブル名を指定します。

app/models/article.rb（テーブル名の規約を変える例）

規約を変えた所はクラス名からテーブル名を推測できなくなります。上のコメントのように理由と影響のある範囲を残しておくと、次に読む人が判断を追えます。

Rails の設計の考え方を表す語には、設定より規約のほかに次の4つがあります。レビューの指摘や設計の相談でそのまま使われる語なので、記事の例に当てはめて意味を確かめます。Rails の考え方の全体は第53章「Rails Doctrine の9つの柱」で扱います。

DRY（Don't Repeat Yourself） は、同じ仕様や事実の定義を一か所にする考え方です。列の種類は DB のスキーマ（テーブルと列の定義）から読み取れるので、モデルにも同じ一覧を書く必要がありません。「rails new で作るアプリケーション」の節の app/models/article.rb に title や body の定義が無かったのはこのためです。たまたま同じ条件を使う別々の仕様は、それぞれが変わり得るかで共通化を判断します。たとえば、記事のタイトルとコメントの投稿者名の上限がどちらも100文字でも、片方だけ変える可能性があるなら、別々に書いたままにします（第57章）。

omakase は、開発を始められる一式を Rails が選んで提供する考え方です。日本語の「おまかせ」から来た語です。既存チームのテスト基盤に合わせて RSpec を選ぶなど、必要に応じて構成の一部を替えられます（第31章）。

Majestic Monolith は、機能が増えても一つのアプリケーションとして育てる考え方です。モノリスは全体を1つにまとめたアプリケーションを指します。一つの DB トランザクションで更新でき、リリースの単位も揃います。トランザクションは複数の更新を、すべて成功するか、すべて取り消すかのどちらかにまとめる仕組みです（第25章「トランザクションの開始と終了」）。たとえば、注文の保存と在庫の更新が同じ DB にあれば、1つのトランザクションにまとめて、片方だけが保存された状態を防げます。機能ごとにアプリケーションと DB を分けると、2つの DB にまたがる更新は1つのトランザクションにまとめられず、変更を本番環境に反映する作業もアプリケーションごとに必要です。独立した運用が必要な処理が現れたら、その境界を切り出す価値を検討します（機能を分ける境界）。

概念の圧縮（conceptual compression） は、頻繁に使う複数の仕組みを、一つの操作として使えるようにすることです。Article.where(published: true) と書くと、Rails が値を列の型に合わせ、SQL を組み立てます。型の変換や SQL の書き方を意識しなくても、この1行で検索できます。普段はこの API で書き、計測結果から必要なときに SQL や接続の動きを調べます（SQL の組み立ては第22章）。

## Rails を構成する gem（gems）

gem は Ruby のライブラリを配布するときのまとまりです。Rails も rails という名前の gem として配布されています。 アプリケーションで使う gem は Gemfile に書き、rails new が作った Gemfile には次の行があります。

Gemfile（rails new が作ったものの一部）

gem の後ろは gem の名前と、使ってよいバージョンの条件です。"~> 8.1.4" は 8.1.4 以上 8.2 未満、">= 8.1.4.1" は 8.1.4.1 以上を表します。 Bundler は gem の組み合わせを決めてインストールするツールで、bundle install を実行すると、Gemfile の条件と、gem どうしの依存（ある gem が動くのに必要な別の gem）を満たすバージョンを選んでインストールし、選んだバージョンを Gemfile.lock に書きます。 次に bundle install を実行したときは、Gemfile を変えていなければ Gemfile.lock のバージョンを使います。

Gemfile.lock（rails new が作ったものの一部）

rails (8.1.4.1) の下に並ぶのは、rails gem が依存している gem です。Gemfile に書いたのは rails だけでも、これらの gem も一緒にインストールされます。

インストールした gem のコードは、require で読み込んでから使います。require はライブラリのファイルを読み込むメソッドで、読み込んだファイルが定義したクラスやメソッドが、その後で使えるようになります。 activesupport gem の blank?（空の文字列や nil なら true を返すメソッド）で確かめました。respond_to? は、そのメソッドを呼べるかどうかを返すメソッドです。

ruby で実行（activesupport 8.1.4.1 をインストールした環境）

Rails のアプリケーションでは gem を一つずつ自分で require しません。rails new が作る config/application.rb では、require "rails/all" が Rails の gem を読み込み、Bundler.require(*Rails.groups) が Gemfile に書いた gem をまとめて読み込みます。

config/application.rb（rails new が作ったものの一部）

Gemfile に書く gem "rails" の rails gem 自体には、ほとんどコードがありません。rails gem は bundler と、Rails を構成する12個の gem に依存していて、それらがまとめてインストールされます。Gemfile で指定する依存関係と、Gemfile.lock で固定するバージョンは 第12章 で扱います。

gem | 主な役割 | 主に扱う章 |

activesupport | コア拡張（String や Integer のような Ruby に元からあるクラスにメソッドを足したもの。blank? や時刻の計算など）、ActiveSupport::Concern、ActiveSupport::Callbacks、計測用の通知など、他のすべての gem が使う共通部品 | 第8章 ほか |

activemodel | バリデーション、属性の型変換、変更の追跡など、データベースに依存しないモデルの機能 | 第21章、第24章 |

activerecord | データベースとのやり取り（テーブルとクラスの対応付け、SQL の生成、トランザクション） | 第3部 |

actionpack | ミドルウェア・ルーティング・リクエストとレスポンス（ActionDispatch）と、コントローラー（ActionController、AbstractController） | 第11章、第15章、第16章 |

actionview | テンプレートの探索と描画、ヘルパー | 第27章 |

activejob | 非同期ジョブの共通インターフェース | 第28章 |

actionmailer、activestorage | メール送信、ファイル添付 | 第29章 |

railties | Rails::Application、初期化処理、rails コマンド、ジェネレーター。各 gem を1つのアプリケーションにまとめる | 第13章 |

actioncable、actiontext | WebSocket を使った通知の配信、書式付き本文の保存 | 第29章「Action Cable の通知と Action Text の本文」 |

actionmailbox は受信したメールを Rails の処理へ振り分ける gem です。

gem の名前と、その gem が定義するモジュールの名前は対応しています。activerecord gem は ActiveRecord、actionpack gem は ActionDispatch・ActionController・AbstractController を定義します。ActiveSupport::Concern の :: は、ActiveSupport というモジュールの中に定義された Concern を指す書き方です。

この表はエラーの調査で場所の見当を付けるときに使えます。エラーのときに表示される呼び出しの履歴（バックトレース）には、actionpack-8.1.4.1/lib/action_dispatch/… のように gem の名前を含むファイルのパスが並びます。gem の名前が actionpack で、ディレクトリが action_dispatch なら、表から、ミドルウェアかルーティングの処理の中だと分かります。

図2-5 は、これらの gem が実行時にどの gem に依存しているかを示したものです。各 gem の gemspec（gem の名前・バージョン・依存する gem を書いたファイル）に書かれた依存関係（開発時だけの依存を除く）から作りました。

図 2-5 Rails 8.1.4.1 を構成する gem の実行時の依存関係矢印は依存する側から依存される側へ向かいます。activesupport への矢印、actiontext、actionmailbox は省略しています。

図から読み取れることを3点挙げます。

activesupport はすべての gem から使われます。ActiveSupport::Concern や ActiveSupport::Callbacks は、コントローラーにもモデルにも出てくるため、第8章で先に説明します。

railties は activerecord に依存していません。ActiveRecord は「Rails アプリに組み込まれるための設定」（Railtie）を持ち、アプリの初期化時にその設定が読み込まれることで Rails と結び付きます。このため、Rails アプリから ActiveRecord を外すこともできます。この仕組みは第13章で説明します。

actionpack は actionview に依存しています。コントローラーの描画処理が ActionView を呼び出すためです。

依存関係の確かめ方

インストール済みの gem の依存関係は gem dependency actionpack -v 8.1.4.1 で表示できます。開発時だけの依存には development と付くので、実行時の依存と区別できます。

## Rails の歴史と古い情報の読み方（rails-history）

Rails は David Heinemeier Hansson が Basecamp の開発で使った仕組みを取り出し、2004年に公開しました。その後に入った機能を時系列で知ると、既存アプリや記事で異なる書き方に出会った理由がわかります。

世代 | 変更の例 |

1〜2 | scaffold で一連の画面を生成する使い方が広まり、リソース中心のルーティングが整った |

3 | Merb との統合が進み、Bundler による依存管理と Arel によるクエリの組み立てが入った |

4〜5 | Rails 4 で Strong Parameters、Rails 5 で Action Cable と API モード、5.2 で credentials が入った |

6〜7 | Rails 6 の新規アプリは Webpacker を利用。Rails 7 の標準構成では importmap を採用 |

8 | ジョブ・キャッシュ・WebSocket を DB で支える構成、Kamal 2、認証ジェネレーターを提供する |

表に出てきた語の意味は次のとおりです。本書で扱うものには、扱う節を添えています。

scaffold：モデル・マイグレーション・コントローラー・ビュー・ルーティングを一度に作るジェネレーターです（bin/rails generate scaffold）。

リソース中心のルーティング：「1つの要求を処理する順番」の節で見た resources :articles の書き方です（第15章「resources と7つのアクション」）。

Merb：Rails とは別に開発されていた Ruby の Web フレームワークです。

Bundler と Arel：Bundler は Gemfile に書いた gem をインストールするツールです（「Rails を構成する gem」の節）。Arel は ActiveRecord が SQL を組み立てるときに内部で使うライブラリです（第22章「Arel の構文木と SQL」）。

Strong Parameters：フォームなどから受け取ってよい値の名前を、コントローラーで指定する仕組みです（第16章「params と Strong Parameters」）。

Action Cable と WebSocket：WebSocket は、ブラウザーとサーバーが接続をつないだまま、どちらからでもデータを送れる通信の方式です。Action Cable は Rails で WebSocket を扱う機能です（Nginx の設定は第40章「WebSocket のプロキシ」）。

API モード：HTML のビューを使わず、JSON などのデータだけを返すアプリケーションを作る構成です（rails new に --api を付けて作ります）。

credentials：API キーやパスワードのような秘密の値を、暗号化したファイルに保存する仕組みです（第33章「secret_key_base と credentials」）。

Webpacker は、JavaScript ファイルをまとめる webpack を Rails から使うための gem です。importmap を使うと、ブラウザーがモジュール名に対応する URL から個別にファイルを読み込めます（第27章「アセットの配信」）。

ジョブ・キャッシュ・WebSocket を DB で支える構成：これらの処理を、Redis のような別のソフトウェアを使わずに DB のテーブルで動かす gem（Solid Queue・Solid Cache・Solid Cable）を指します（第28章「Solid Queue との違い」）。

Kamal 2：Docker のコンテナを使って、アプリケーションをサーバーに配置して起動するツールです。

認証ジェネレーター：ログインとログアウトのコードを作るジェネレーターです（bin/rails generate authentication。第33章「ログインを実装するときの認証とセッション」）。

検索で見つけた記事や、以前から続いているアプリケーションのコードを読むときは、先に Rails のバージョンを確かめます。アプリケーションのバージョンは Gemfile.lock の rails の行で分かります（「Rails を構成する gem」の節）。記事は、書かれた日付と、本文に出てくる語から世代を見分けます。たとえば、app/javascript/packs や config/webpacker.yml が出てくる説明は Webpacker を使う構成のもので、importmap を使うアプリケーションには当てはまりません。業務のアプリケーションがどの構成かは、Gemfile に webpacker・importmap-rails・jsbundling-rails のどの gem が書かれているかで分かります。

Rails 8 の「No PaaS Required」は、自前で用意したサーバーにもデプロイできる一式を提供する方針です。デプロイはアプリケーションのコードをサーバーに配置して、利用者が使える状態で動かす作業です。PaaS はデプロイや実行環境をサービス事業者に任せる選択肢です。アプリを置く場所と、使う Rails の機能は独立に選べるので、既存アプリでは導入済みの構成を調べてから手順を読みます。（Kamal と Thruster の位置付け）。

## 基準バージョンと Rails 7.2 との違いの示し方（versions）

本書の記述は2026年11月11日時点の次のバージョンを基準にしています。

ソフトウェア | バージョン | リリース日 |

Ruby on Rails | 8.1.4.1 | 2026-11-04 |

Ruby（CRuby） | 4.0.9 | 2026-10-23 |

Nginx | 1.30.6（stable） | 2026-10-14 |

CRuby は C 言語で書かれた Ruby の処理系（Ruby のプログラムを読んで実行するプログラム）で、ruby コマンドとしてインストールされるものです。Nginx の stable は安定版を指します。

Puma、Rack など、その他のソフトウェアのバージョンは目次ページの「対象バージョン」に載せています。本文のサンプルコードは Ruby 4.0.9 と Rails 8.1.4.1 の環境で実行して出力を確認しました。オブジェクトの ID のように実行ごとに変わる値は、手元の結果と一致しません。

Rails のバージョン番号とサポート期間

Rails のバージョンは「メジャー.マイナー.パッチ」の3つの数字で表し、セキュリティ修正だけを含むリリースには4つ目の数字を付けます（8.1.4.1 は 8.1.4 にセキュリティ修正を加えたバージョンです）。Rails ではマイナーバージョン（8.0 から 8.1 など）でも互換性のない変更が入ることがあり、その場合は前のバージョンで非推奨の警告（使っている機能が将来のバージョンで削除や変更されることを知らせる警告）が出ます。

公式のメンテナンスポリシーでは、各マイナーバージョンは最初のリリースから1年間バグ修正を、2年間セキュリティ修正を受けます。新しいマイナーバージョンが1年以上出なかった場合は、次のバージョンが出るまで前のバージョンのサポートを延長するとされています。業務で使っている Rails 7.x の各バージョンがいつまでサポートされるかは、付録Aで扱います。

Rails 7.2 との違いの示し方

業務のアプリは Rails 7.x 系です。本書は Rails 8.1 を基準に書きますが、Rails 7.2 と挙動や既定値が異なる箇所には、次のような枠で違いを示します。7.2 より前のバージョンとの違いは影響の大きいものだけを補足します。

Rails 7.2 との違い

この枠には Rails 7.2 で同じ処理がどう動くか、どのバージョンでいつ変わったかを書きます。

1つ注意があります。Rails をバージョンアップしても、config/application.rb の config.load_defaults に古いバージョンの番号が書かれていると、一部の設定は古いバージョンの既定値のまま動きます。そのため、Rails 8.1 にアップグレードしたアプリでも、設定によっては Rails 7.2 と同じ挙動をします。load_defaults の仕組みは第13章で説明します。

本書のデモのアプリケーション

デモは Docker の ruby:4.0 イメージを使った Rails 8.1.4.1 のアプリケーションです。実測には例に応じて SQLite または MySQL 8.4 を使います。ジョブには Sidekiq と Redis、添付には Active Storage、テストには RSpec を追加し、本番構成を扱う章では Puma と Nginx を組み合わせます。

## メソッドの定義場所を調べる（find-source）

ターミナルはコマンドを入力してプログラムを動かす画面です。Rails のアプリケーションのディレクトリで bin/rails console を実行すると、アプリケーションのクラスを使いながら Ruby の式を1行ずつ試せます。 「rails new で作るアプリケーション」の節で使った bin/rails runner は、同じようにアプリケーションを読み込んだうえで、渡したコードを実行して終わります。 次の greeting.rb で、メソッドの定義場所を調べるメソッドを試しました。

greeting.rb（# => の後ろは p で表示した値）

class で定義した Greeting と PoliteGreeting はクラス、PoliteGreeting.new で作ったオブジェクトはインスタンスです（第4章「クラスとインスタンス」）。class PoliteGreeting < Greeting は、PoliteGreeting が Greeting のメソッドを受け継ぐ（継承する）ことを表します。 PoliteGreeting の text の中の super は、受け継いだ Greeting の text を呼び、その戻り値に文字列を足しています。

greeting.text はメソッドを実行しますが、greeting.method(:text) はメソッドを実行せず、そのメソッドを表すオブジェクトを返します（:text はメソッドの名前を表すシンボルです）。 返ったオブジェクトの owner は定義したクラス、source_location は定義したファイルと行番号、super_method は super で呼ばれる次のメソッドを返します。 String の upcase のように、Ruby の処理系の中に C 言語で書かれたメソッドでは、source_location は nil です。

Rails のメソッドの多くは、クラスではなくモジュールに定義されています。モジュールはメソッドをまとめて定義しておき、複数のクラスに組み込んで使うためのものです（第5章）。 組み込まれたモジュールのメソッドどうしも super でつながっていて、この節の後半ではその順番を super_method でたどります。

アプリのコードから呼んでいるメソッドの多くは、アプリの中ではなく Rails の gem の中で定義されています。Ruby には、メソッドを表すオブジェクトを取り出し、その定義場所を調べるメソッドが用意されています。

obj.method(:name)：オブジェクト obj に対して呼ばれるメソッドを、Method オブジェクトとして取り出します。private メソッド（レシーバを付けて外から呼べないメソッド）も取り出せます。レシーバは article.title の article のように、メソッドを呼ぶ相手のオブジェクトです。

Klass.instance_method(:name)：クラス Klass のインスタンスに対して呼ばれるメソッドを、インスタンスを作らずに取り出します。返るのは UnboundMethod というクラスのオブジェクトで、次の owner・source_location・super_method を Method オブジェクトと同じように使えます。

owner：そのメソッドが定義されているクラスまたはモジュールを返します。

source_location：定義されているファイル名と行番号を返します。C で実装されたメソッドでは nil になります。

super_method：そのメソッドの中で super を呼んだときに呼ばれる、次のメソッドを返します。次が無ければ nil です。

次の例では、has_many :comments を書いた Article モデルで、has_many と comments の定義場所を調べています。

bin/rails console（Rails 8.1.4.1、ファイルパスの gem ディレクトリ部分は省略）

has_many :comments はクラスの本体に書くので、Article クラスに対する呼び出しです。そのため Article.method(:has_many) で取り出します。comments は article.comments のように1件の記事（インスタンス）に対して呼ぶので、Article.instance_method(:comments) で取り出します。source_location の戻り値は配列で、1つ目がファイルのパス、2つ目が行番号です。

has_many は ActiveRecord::Associations::ClassMethods というモジュールに定義されています。一方、comments は Article クラスにも、Rails のどのファイルにも、そのままの形では書かれていません。has_many を呼んだときに Article::GeneratedAssociationMethods というモジュールの中に作られたメソッドです。モジュールがクラスのメソッドとして使える理由は第5章、メソッドが実行時に作られる仕組みは第8章で説明します。

source_location が返したファイルの行を開くと、定義を読めます。has_many の 1427 行目からの4行は「コードと図の表記」の節に引用しています。comments の 104 行目は、次の引用の3行目です。

activerecord/lib/active_record/associations/builder/association.rb（102〜110行）

has_many :comments から呼ばれたとき、引数の mixin は Article::GeneratedAssociationMethods、name は :comments です。

2行目の <<-CODE から8行目の CODE までは、複数行の文字列です。#{name} の位置に comments が入るので、文字列の中身は def comments で始まるメソッドの定義になります。

class_eval は渡した文字列を Ruby のコードとして mixin の中で実行します。結果は Article::GeneratedAssociationMethods の中に def comments を書いたのと同じです。

__FILE__, __LINE__ + 1 は、作ったメソッドの定義場所として、このファイルの次の行（104 行目）を記録させる引数です。source_location が 104 を返したのはこのためです。

アプリケーションや gem のコードを def comments で検索しても見つからないメソッドは、このように実行時に作られています。owner と source_location を使うと、作ったコードの場所が分かります。

次の図は has_many :comments の1行から comments の定義ができるまでを、メソッドが呼ばれる順に並べたものです。左上の has_many の呼び出しから、右の列を上から下へたどってください。左下の article.comments は、最後にできた comments を呼びます。

has_many :comments から comments の定義ができるまで右の列の一番上と一番下の箱は、1行目が上の bin/rails console で調べた owner の値、2行目の括弧の中が source_location の値です。Builder::HasMany.build は「コードと図の表記」の節で引用する has_many の2行目で呼ばれます。太い矢印は comments の定義を作る処理です。

super でたどられる順序を調べる

Rails では、同じ名前のメソッドが複数のモジュールに定義され、それぞれが super で次の定義を呼ぶ形がよく使われます。super_method を繰り返し呼ぶと、その順序を一覧にできます。次の例は、コントローラーがアクションを実行するときに呼ばれる process_action を調べたものです。

bin/rails runner で実行

1行目は ApplicationController のインスタンスに対して呼ばれる process_action を取り出して m に入れます。

while m は、m が nil になるまで中の3行を繰り返します。

path, line = m.source_location は、戻り値の配列の1つ目（ファイルのパス）を path に、2つ目（行番号）を line に入れます。

path.sub(%r{.*/gems/}, '') は、パスの先頭から /gems/ までを取り除き、gem の名前から後ろだけを残します。%r{ } は正規表現の書き方の1つです。

m = m.super_method で、super で呼ばれる次の定義に進みます。次が無ければ nil が入り、繰り返しが終わります。

出力

process_action という1つのメソッド名に対して7つの定義があり、上から順に呼ばれます。各定義は自分の処理をしてから super を呼び、最後の AbstractController::Base がアクションのメソッド（index や show）を呼び出します。図2-6 は、各定義が何をしているかをソースから読み取って並べたものです。

図 2-6 ApplicationController#process_action の super の連鎖右側の説明は、各定義のソースを読んで要約したものです。

たとえば、before_action で登録した処理は5番目の AbstractController::Callbacks で実行されます。その外側の4番目に ActionController::Rescue があるため、before_action の中で発生した例外も rescue_from で処理できます。この順序がどう決まるかは第5章、それぞれの処理の中身は第16章で扱います。

gem のソースファイルを開く

アプリが使っている gem のソースは、Bundler のコマンドで場所を調べられます。

bundle info --path は gem のパスを表示し、bundle open はそのディレクトリをエディタで開きます。環境変数はシェル（ターミナルでコマンドを受け付けるプログラム）から起動するプログラムに渡す、名前の付いた値です。EDITOR=code bundle open activerecord のようにコマンドの前に書くと、その1回だけ指定できます（code は VS Code を開くコマンドです）。手元のファイルはアプリが実際に読み込んでいるバージョンなので、業務のアプリ（Rails 7.x）で調べるときは、本書が引用する 8.1.4.1 のソースと行番号や内容が異なることがあります。

本書で Rails のソースを引用するときは、コードの見出しに GitHub 上の該当ファイルへのリンクを付けます。リンク先はタグ v8.1.4.1 に固定しているので、Rails の開発が進んでもリンク先の内容は変わりません。

## 実行中の処理を追う（trace）

ファイルに書かれたコードには、条件によって通る部分と通らない部分があります。 たとえば記事を保存できなかったときは、保存前の検証で止まったのか、データベースへの書き込みで失敗したのかで、調べる場所が変わります。 ログは実行時の記録、デバッガは実行を途中で止めて変数の値などを調べる道具です。

メソッドの中で別のメソッドを呼ぶと、呼んだ側のメソッドは、呼ばれた側が終わるまで途中で止まって待ちます。Ruby の caller はいまの位置に来るまでの呼び出しの履歴を返すメソッドです。 次の callstack.rb では3つのメソッドを順に呼んだ先で履歴を表示しました。

callstack.rb

実行結果（Ruby 4.0.9）

上の行ほど新しい呼び出しで、13行目の show_article の呼び出しから、2行目と6行目を経て10行目に来たことが分かります（<main> はファイルの一番外側です）。 この履歴をコールスタックと呼びます。デバッガの bt コマンドで表示する呼び出しの履歴や、エラーのときに表示されるバックトレースも、同じ形式です。 定義場所の調査に、実際に通った経路の確認を加えると、不具合が起きた処理を絞り込めます。

定義場所が分かっても、実際にどの順序で呼ばれ、そのとき変数に何が入っているかは、実行してみないと分からないことがあります。ここでは、実行中の処理を追う2つの方法を紹介します。

不具合の再現から修正確認までの具体的な手順と、Pry・Better Errors・Bulletなどの使い分けは第35章で扱います。

debug gem で止めて調べる

Rails 7 以降で新しく作ったアプリの Gemfile には、Ruby 公式のデバッガである debug gem が入っています。Rails 8.1.4.1 の rails new で作った Gemfile では次のように書かれています。

Gemfile（rails new が生成した部分）

group :development, :test は、開発環境とテスト環境でだけこの gem を読み込む指定です。本番環境では読み込まれません。platforms: はこの gem を使う Ruby の処理系を CRuby（mri）と Windows 版に限る指定です。

止めたい行に debugger（binding.break の別名）を書き、その行を通るリクエストを送ると、bin/rails server を実行している端末でデバッガのプロンプト（コマンドの入力を待つ表示）が開きます。プロンプトでは Ruby の式を評価できるほか、次のようなコマンドが使えます。

コマンド | 動作 |

s（step） | 次に止まれる位置まで進む。メソッド呼び出しがあればその中に入る |

n（next） | 次の行まで進む。メソッド呼び出しの中には入らない |

fin（finish） | 現在のメソッドが終わるまで進む |

c（continue） | 次のブレークポイント（実行を止める位置）まで実行を続ける |

bt（backtrace） | 現在位置までの呼び出し履歴を表示する。bt /regexp/ で絞り込める |

i（info） | 現在選択しているメソッド呼び出しの実行状態（フレーム）にあるローカル変数・インスタンス変数・定数を表示する |

l（list）、whereami | 現在位置の周辺のソースを表示する |

b Klass#method（break） | 指定したメソッドが呼ばれたときに止まるブレークポイントを設定する |

たとえば、デモの ArticlesController の show アクションの先頭に debugger を書きます。

app/controllers/articles_controller.rb（debugger を足した show）

この状態で /articles/1 を開くと、debugger の行で実行が止まり、bin/rails server の端末に (rdbg) というプロンプトが出ます。止まっている間、ブラウザーや curl は応答を待ったままです。プロンプトに params[:id] と入力すると、その時点の値が表示されます。n で1行ずつ進めると、Article.find の実行後に @article に入った記事も確かめられます。c で実行を再開すると、応答が返ります。止めて値を見る操作の実例は第35章「debugで止めて値と型を確認する」にあります。

Rails の内部を調べるときは、アプリのアクションに debugger を置いて止め、bt で呼び出し履歴を見るのが手軽です。履歴には、Puma からミドルウェア、ルーティング、コントローラーを経てアクションに至るまでのメソッドが並びます。この履歴の各行が何をしているかを説明することが、第2部の内容です。

TracePoint で呼ばれたメソッドを記録する

TracePoint はメソッドの呼び出しや例外の発生などのイベントが起きるたびにブロックを実行する Ruby の標準機能です。デモの Article モデルには scope :published, -> { where(published: true) } を書いていて、Article.published で published の列が true の記事を取り出す条件を作れます。次の例は、Article.published の実行中に呼ばれた Ruby のメソッドを記録します（:call は Ruby で定義されたメソッドの呼び出しを表すイベントです。C で実装されたメソッドは :c_call という別のイベントになります）。

bin/rails runner で実行

1行目で Article.published を一度呼んでおくのは、初回だけ実行される準備の処理を記録に入れないためです。

TracePoint.new(:call) do |tp| … end は記録の設定を作るだけで、この時点ではまだ記録を始めません。ブロックは Ruby で定義されたメソッドが呼ばれるたびに実行されます。

ブロックの中では tp から4つの値を取り出して1行の文字列にし、calls に加えます。defined_class は呼ばれたメソッドが定義されているクラスまたはモジュール、method_id はメソッド名、path と lineno は定義されているファイルと行番号です。

trace.enable { Article.published } は、ブロックを実行している間だけ記録します。

最後の2行は記録した呼び出しの数と、先頭の5件を表示します。

出力（1行目のクラス名の括弧内は省略）

出力の1行目は記録した呼び出しの数です。2行目からは呼ばれた順に「定義されているクラスまたはモジュール#メソッド名」と「ファイル:行番号」を並べています。published、all、current_scope の順に呼ばれたことと、scope で作った published の定義が activerecord の lib/active_record/scoping/named.rb の 174 行目にあることが分かります。1行のコードに関係する Rails のファイルが分かるので、ソースをどのファイルから読むかを決められます。

scope :published, -> { where(published: true) } と1行書いただけの処理でも、108回の Ruby メソッド呼び出しが起きています。1行目の #<Class:Article(...)> は「Article クラスの特異クラス」を表す表記で、published がクラスメソッドとして定義されていることを示しています。特異クラスは1つのオブジェクトだけが使うメソッドを置くクラスで、Article.published のようなクラスメソッドは、Article クラスの特異クラスに置かれます。特異クラスは第5章で、scope の中のブロックが、検索条件や並び順を保持するオブジェクト（Relation）を self として実行される仕組みは第6章で説明します。

注意

debugger の行を残したままデプロイしないよう注意してください。また、TracePoint を有効にしている間は、すべてのメソッド呼び出しでブロックが実行されるため処理が大幅に遅くなります。調査はコンソールや開発環境で、範囲を絞って行います。

## コードと図の表記（conventions）

コードの表記

# => の後ろには、その式の戻り値（または p で表示される内容）を書きます。

Rails や Ruby のソースを引用するときは、見出しにファイル名と行番号を書き、バージョンを固定した GitHub へのリンクを付けます。引用中のコメントは原文のままです。途中の行を省略した箇所には # ...（省略） と書きます。

アプリ側のサンプルコードは説明に必要な部分だけを示します。

引用の例を示します。見出しのリンクから GitHub 上の該当行を開けます。

activerecord/lib/active_record/associations.rb（1427〜1430行）

この4行は「メソッドの定義場所を調べる」の節で Article.method(:has_many).source_location が返した 1427 行目からの定義です。次のように読みます。

1行目：has_many :comments と書くと、name に :comments が入ります。**options は dependent: :destroy のような「名前: 値」の形の引数をまとめて受け取る書き方、&extension は has_many に付けたブロックを受け取る書き方です。

2行目：self は has_many を呼んだクラス（Article）です。Builder::HasMany.build の中で、comments などのメソッドが作られます。「メソッドの定義場所を調べる」の節で読んだ define_readers は、この build から呼ばれます。戻り値の reflection は、この関連の名前や設定を持つオブジェクトです。

3行目：reflection を Article に登録します。関連の内部は第23章で扱います。

図の凡例

本書の図は次の凡例に従って描いています。とくに断りがない限り、すべての章で共通です。

図 2-7 本書の図の凡例色だけでなく、箱の中のラベルでも種類が分かるように描いています。

図の多くは仕組みを説明するための模式図です。クラスの数やモジュールの並びを省略している場合は、図の説明文にその旨を書きます。

## まとめ（summary）

HTTP の要求はメソッド・パス・ヘッダーからなり、応答はステータスコード・ヘッダー・本文からなります。GET はページなどを取り出す要求、POST はフォームの内容などを本文に入れて送る要求です。

rails new は、モデル・コントローラー・ビュー・ルーティング・マイグレーションなどを置く場所を決めたアプリケーションを作ります。Article モデルは articles テーブルに対応し、テーブルの1行が1つのインスタンスになります。

GET /articles は、routes.rb の対応で ArticlesController#index に渡り、index が条件を作り、ビューが記事を表示するときに SQL が実行され、HTML の応答が返ります。この分担を MVC と呼びます。

ジョブは 第28章、メールとファイル添付は 第29章、テストは 第31章、セキュリティは 第33章、キャッシュは 第34章 で扱います。

リクエストは ALB → Nginx → Puma → Rails（ミドルウェア → ルーティング → コントローラー → モデル・ビュー）→ MySQL の順に通ります。本書はこの経路全体を扱います。

rails gem は bundler と、Rails を構成する12個の gem に依存しています。activesupport はすべての gem から使われ、railties は activerecord に依存せず、Railtie を通じて各 gem と結び付きます。

本書の基準は Rails 8.1.4.1、Ruby 4.0.9、Nginx 1.30.6 です。Rails 7.2 との違いは専用の枠で示します。

owner と source_location で定義場所を、super_method で super の呼び出し順を調べられます。process_action には7つの定義があり、モジュールの並び順に従って呼ばれます。

実行中の様子は debug gem（debugger と bt など）や TracePoint で追えます。
