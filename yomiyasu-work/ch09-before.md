# ルーティング

記事を開く要求と削除する要求は、同じパスでも別のアクションに届きます。routes.rb の1行を、ルートの一覧、受け取るパラメーター、リンクに使う URL と照らし合わせます。

- HTTP メソッドとパスから、呼ばれるアクションと params に入る値を読み取れる

- resources が登録するルートを bin/rails routes で調べ、画面のリンクを作れる

- 複数のルートに合うパスでは、定義の順番がどのように結果に影響するか説明できる

## URL のパスと HTTP のメソッド（url-method）

ブラウザーのアドレス欄に URL を入れてページを開くと、ブラウザーは URL が指すサーバーに HTTP の要求（リクエスト）を送り、サーバーは応答（レスポンス）を返します。HTTP は、ブラウザーとサーバーがやり取りするときの決まりです。デモのアプリケーションで記事を表示する URL は、次の部分に分かれます。

http：スキーム。通信の方式です。暗号化して通信するときは https になります。

127.0.0.1:3300：ホストとポート。要求を送るコンピューターと、そのコンピューターで要求を待っているプログラムを指定します。127.0.0.1 は自分のコンピューターを表します。

/articles/1：パス。サーバーの中のどの情報を求めるかを表します。

preview=true：クエリ文字列。? の後ろに 名前=値 の形で付け足す値です。複数あるときは & でつなぎます。

この URL を curl（コマンドラインから HTTP の要求を送るツール）で開き、送った要求と、返ってきた応答の先頭を表示しました。> で始まる行が要求、< で始まる行が応答です。

curl -v の出力（応答のヘッダーは一部を省略）

要求の1行目の GET が HTTP のメソッド（method）で、その後ろにパスとクエリ文字列が続きます。2行目からはヘッダー（header）で、名前: 値 の形で要求に情報を付け足します。Host は送り先のホスト、Accept は受け取りたいデータの種類です。応答の1行目の 200 はステータスコードで、要求の結果を3桁の数字で表します。200 は成功、404 は求められた情報が見つからないことを表します。応答のヘッダーの後には、空の行をはさんで本文（ここでは記事のページの HTML）が続きます。

メソッドは、パスが指す情報に対して何をしたいかを表します。Web のアプリケーションでよく使うのは次の4つです。

メソッド | 意味 | 記事での例 |

GET | 情報を取得する | 記事のページを表示する |

POST | データを送って、新しく作らせる | 記事を作成する |

PATCH（PUT） | 既にある情報を更新する | 記事のタイトルを変える |

DELETE | 情報を削除する | 記事を削除する |

同じ /articles/1 というパスでも、GET なら記事の表示、DELETE なら記事の削除というように、メソッドによって求める処理が変わります。HTML のフォームが送れるメソッドは GET と POST だけです。そこで Rails のフォームは PATCH や DELETE を送るときに POST を使い、_method という名前の隠れた入力欄に patch などの値を入れて送ります。Rails の側では、ミドルウェアの Rack::MethodOverride がこの値を見て、要求のメソッドを PATCH などに直します（第11章「Rails のミドルウェアスタック」）。

## ルーティングが決めること（routing-role）

Rails のアプリケーションは要求を受け取ると、メソッドとパスの組み合わせから、どのコントローラーのどのアクションで処理するかを決めます。この仕組みをルーティング（routing）と呼びます。コントローラーは要求を処理するクラス（ArticlesController など）で、アクションはそのクラスの public メソッド（show など）です。コントローラーの中で何をするかは第16章で扱います。

メソッドとパスと呼び出し先の組み合わせをルート（route）と呼び、config/routes.rb に書きます。1つのルートを1行で書くと、次のようになります。

config/routes.rb（1行で書く例）

get は GET の要求のルートを作るメソッドで、ほかに post・patch・delete があります。"/articles/:id" はパスの形で、: で始まる部分には任意の値が入ります。"articles#show" は ArticlesController の show アクションを表します。

デモのアプリケーションに GET /articles/1?preview=true を送ると、開発サーバーのログに次の行が出ました。

開発サーバーのログ（一部を省略）

Started の行は受け取った要求のメソッドとパスです。Processing by の行は、ルーティングが選んだコントローラーとアクションです（as HTML は HTML を返す要求として扱ったことを表します）。Parameters の行には、パスの :id に当たる "1" が id という名前で、クエリ文字列の preview と一緒に入っています。アクションの中では、これらを params[:id]・params[:preview] で取り出せます。値はどちらも文字列です。show アクションの Article.find(params[:id]) は、この "1" を使って id が1の記事を読み出しています。

デモのアプリケーションには、/articles/1 への DELETE のルートがありません。DELETE の要求を送ると、どのアクションも呼ばれずに 404 が返り、ログには次の行が出ました。

パスが同じでも、メソッドが違えば別の要求として扱われます。ルーティングは、メソッドとパスの両方が合うルートを探し、見つかったルートのアクションを呼びます（図 15-1）。

図 15-1 要求からアクションを選ぶデモのアプリケーション（development）で、3つの要求を送ったときのログをもとにした図。

## resources と7つのアクション（resources）

記事のように、一覧・表示・作成・更新・削除がそろう対象には、get を1行ずつ書く代わりに resources を使います。routes.rb を resources :articles の1行だけにしたデモのアプリケーションのコピーで、bin/rails routes を実行しました。このコマンドは登録されたルートを一覧で表示します。

bin/rails routes -c articles の出力（-c は表示するコントローラーを絞り込むオプション）

Verb はメソッド、URI Pattern はパスの形、Controller#Action は呼ばれるコントローラーとアクションです。Prefix はルートの名前で、次の「URL ヘルパーでパスを作る」の節で使います。Prefix が空の行は、上の行と同じパスのルートです。1行の resources :articles が7つのアクションへのルートを作りました（update には PATCH と PUT の2つのルートがあるので、行は8行です）。

アクション | メソッドとパス | すること |

index | GET /articles | 一覧を表示する |

show | GET /articles/:id | 1件を表示する |

new | GET /articles/new | 作成のフォームを表示する |

create | POST /articles | 送られた内容で作成する |

edit | GET /articles/:id/edit | 編集のフォームを表示する |

update | PATCH /articles/:id（PUT も同じ） | 送られた内容で更新する |

destroy | DELETE /articles/:id | 削除する |

new と edit はフォームを表示するだけで、データを保存するのは create と update です。利用者がフォームを開く要求と、フォームを送信する要求は別の要求なので、アクションも別になります（図 15-2）。

図 15-2 resources が作る7つのアクションRails ガイドの表と bin/rails routes の出力をもとにした図。

パスの末尾の (.:format) は省略できる部分です。/articles/1.txt のように拡張子を付けると、拡張子が params[:format] に "txt" として入ります。デモのアプリケーションに GET /articles/1.txt を送ると、ログは Processing by ArticlesController#show as TEXT となり、HTML のテンプレートの代わりにテキスト用のテンプレート（show.text.erb）で作った title: … という本文が返りました。

7つのうち一部だけを使うときは only: で指定します（使わないものを except: で指定する書き方もあります）。デモのアプリケーションの routes.rb は次のとおりです。

デモのアプリケーションの config/routes.rb（一部を省略）

resources :articles, only: [:index, :show] は index と show のルートだけを作ります。RouteSet（ルートの一覧を持つ Rails のオブジェクト）に次の2行を登録した場合と、bin/rails routes と同じ形式の表示が一致しました（as: はルートの名前を付けるオプションです）。

resources のブロックの中に resources を書くと、ルートが入れ子になります。コメントは記事に属するので、パスの前に記事のパスが付きます。

bin/rails routes -c comments の出力

記事の id はパスの :article_id の部分に入り、CommentsController の中では params[:article_id] で取り出せます。/articles/1/comments/new に合うルートを探させると、結果は {controller: "comments", action: "new", article_id: "1"} でした（確かめ方は「ルートの順序」の節で使う recognize_path です）。Rails ガイドは入れ子を1段までにすることを勧めています。

## URL ヘルパーでパスを作る（path-helpers）

ビューでリンクを作るときは、"/articles/1" のような文字列を書く代わりに、ルートの名前から作られたメソッドを使います。bin/rails routes の Prefix が article のルートには、パスを返す article_path と、ホスト名を含む URL を返す article_url ができます。このようなメソッドを URL ヘルパーと呼びます。デモのアプリケーションで呼び出した結果です。

bin/rails runner で実行（a は Article.find(1)）

:id の部分には引数が入ります。モデルのオブジェクトを渡すと、その id が使われます。パスに無い名前（page: 2）を渡すと、クエリ文字列になります。resources :articles の7つのルートなら、articles_path・new_article_path・edit_article_path(1)（"/articles/1/edit"）・article_path(1) の4つで、すべてのパスを作れます。

デモのアプリケーションの記事のページ（show.html.erb）では、URL ヘルパーをリンクの作成に使っています。

app/views/articles/show.html.erb（一部）

GET /articles/1 で返った HTML（一部）

URL ヘルパーはルートの定義からパスを作るので、routes.rb でパスを変えると、ヘルパーが返すパスも変わります。resources :articles, path: "posts" と書いた場合、article_path(1) は "/posts/1" を返しました。ビューに "/articles/1" と直接書いていると、書き直す必要があります。名前の無いルート（as: を付けずに get "articles/:id" => "articles#show" と書いたもの）は Prefix が空になり、URL ヘルパーもできません。

ここまでで、routes.rb に書いた定義を使って、要求からアクションを選ぶことと、ルートの名前からパスを作ることを見ました。どちらも起動時に routes.rb を実行して作ったルートの一覧を使っています。次の節からは、routes.rb の1行がルートのオブジェクトとして登録されるまで（「routes.rb の定義が登録されるまで」の節）、要求に合うルートが選ばれるまで（「リクエストの認識」の節）、URL ヘルパーのメソッドが定義されるまで（「URL ヘルパーの定義」の節）を、Rails のソースで追います。

## URL に表すリソースを選ぶ（resource-design）

記事やコメントのように、URL で識別して取得・変更する対象をリソースと呼びます。/articles/42 が「42番の記事」を表し、GET なら表示、PATCH なら変更という形にすると、対象と操作を別々に読み取れます。GET は取得用にし、更新には PATCH などを使うと、リンクの再表示や検索ロボットの巡回で状態が変わる事故を防げます。この考え方と REST の関係は 第1章 で扱います。

単数リソースと親子の URL

同じ記事に公開記録が最大1件なら、resource :publication のように単数形にできます。子自身の :id を URL に含めず、親の記事で対象が決まります。Rails は単数リソースでも複数形のコントローラー名を使います。

config/routes.rb

公開の作成と取り消しは POST /articles/:article_id/publication と DELETE /articles/:article_id/publication で、Articles::PublicationsController に渡ります。module: :articles は、コントローラーを Articles という名前空間の中から探す指定です（ファイルは app/controllers/articles/publications_controller.rb に置きます）。 URL を生成するヘルパーはどちらも article_publication_path(article) です。ArticlesController に publish のようなアクションを増やす場合と比べ、公開の条件・記録・権限を置く場所が明確になります。対象の単位を考えると、「記事へのいいねを作る・消す」「検索結果の一覧を GET で取得する」といった設計にも同じ考え方を使えます。

子の一覧や作成では、どの記事のコメントかを /articles/:article_id/comments で受け取ります。shallow: true を付けると、既存のコメントを参照・更新・削除するパスは /comments/:id になります。コメントの ID だけで行を特定できるためです。深いネストは URL・ヘルパー・取得処理を長くするので、親が必要な操作に絞ります。短い URL でも、誰が子を操作できるかは認可で確かめます（レコード単位の認可）。

標準の操作を越えるルート

書き方 | パスと振り分け |

get :preview, on: :member | /articles/:id/preview。1件が対象 |

get :search, on: :collection | /articles/search。集合が対象 |

namespace :admin | /admin/articles、admin_articles_path、Admin::ArticlesController |

scope module: :admin | URL を /articles のままにして Admin::ArticlesController へ渡す |

scope "/admin", as: :admin | パスとヘルパー名に接頭辞を付け、コントローラーの名前空間は増やさない |

管理画面の名前空間は URL とコードの置き場所をまとめます。namespace :admin と書いても、/admin/articles を開ける利用者は制限されません。管理者しか操作できないという条件は、Admin のコントローラーの側に、認証・認可の処理として書きます。

生成されたルートを確認する

bin/rails routes -g comment で名前・パスなどに comment を含むルートを探せます。開発環境の /rails/info/routes にはルート一覧の画面があります。パスの形式に加えて、constraints subdomain: "staff" do ... end などで要求のサブドメイン（staff.example.com の staff の部分）を条件にできます。パスの形式を満たすことと、レコードが存在したり利用者に権限があったりすることは別々に判定します。/articles/999 は /articles/:id のルートに合いますが、id が 999 の記事があるかどうかは、アクションの中で Article.find を呼ぶまで分かりません。

polymorphic_path([:admin, @article]) のように名前空間とモデルを並べると、その組から登録済みのヘルパーを選べます。この例は admin_article_path(@article) を呼んだ場合と同じパスを返します。記事に属するコメントの新規フォームなら form_with model: [@article, @comment] が親子の作成先を選びます。@comment が保存前のオブジェクトなら、送信先は article_comments_path(@article) と同じパスになります。

## routes.rb の定義が登録されるまで（dsl）

routes.rb に書く get や resources は、Ruby のメソッドの呼び出しです。Rails.application.routes は、アプリケーションのルートをすべて持つ RouteSet のオブジェクトで、routes.rb はその draw メソッドにブロックを渡しています。 draw はルートを登録するメソッドを持つ Mapper のオブジェクトを作り、ブロックの中の self をそのオブジェクトに切り替えて、instance_exec でブロックを実行します。 そのため、ブロックの中の get は Mapper の get メソッドの呼び出しになります。素の Ruby で同じ形を作ると、次のようになります（第6章「Rails の DSL でブロックが実行される仕組み」）。

instance_exec.rb と実行結果（Ruby 4.0.9）

def get(path, to:) = ... は、本体が1つの式だけのメソッドを1行で定義する書き方です。instance_exec のブロックの中では self が r になるので、ブロックの中の get は r の get メソッドを呼びます。最後の2行の出力は、ブロックに書いた2行が @routes に記録されたことを示します。

この節のコードには次の用語も出てきます。collection と member は resources が作るルートの分け方で、collection は記事の全体を対象にするルート（/articles の index と create）、member は1件の記事を対象にするルート（/articles/:id の show・update・destroy）です。scope と namespace は複数のルートのパスやコントローラーの名前の前に、同じものをまとめて付け足す書き方です。たとえば namespace :admin のブロックの中に書いた resources :articles は /admin/articles というパスと Admin::ArticlesController を使います。

構文木は文字列を部品に分け、部品の組み合わせを木の形で表したものです。Journey::Parser.parse("/articles/:id(.:format)") の結果を、部品の種類と値で表示すると次のようになりました。Cat は2つの部品が続くこと、Slash と Literal と Dot は決まった文字、Symbol は値が入る部分、Group は省略できる部分を表します。

/articles/:id(.:format) の構文木（bin/rails runner で表示）

routes.rb に書いた1行がルートとして登録されるまでを、この節と次の節で追います。ここから「URL ヘルパーの定義」の節までに出てくる Rails の内部のクラスは、次の6つです。Journey（ActionDispatch::Journey）は ActionDispatch の中のモジュールで、パスのパターンの解析と、要求のパスとの照合を受け持ちます。

クラス | 持っているもの・すること | コードから見える所 |

ActionDispatch::Routing::RouteSet | アプリケーションのルート全体を持つ。ルートの登録（add_route）と、要求の受け付け（call）の両方を受け持つ | Rails.application.routes |

ActionDispatch::Routing::Mapper | get・resources・namespace などのメソッドを持ち、routes.rb の内容を1つずつのルートに展開する | routes.rb のブロックの中の self |

Mapper::Mapping | 1つのルートの定義（パス、コントローラーとアクション、HTTP メソッド、制約）を、登録の前にまとめたもの | 登録の途中だけで使われる |

Journey::Routes | 登録されたルートの配列と、照合に使う状態遷移表を持つ | Rails.application.routes.routes |

Journey::Route | 登録された1つのルート。bin/rails routes の1行に当たる | 上の配列の要素 |

Journey::Router | 要求のパスに合うルートを探し、見つけたルートの呼び出し先を呼ぶ | RouteSet の @router |

Journey の3つは名前が似ています。Routes はルートの一覧、Route は1件のルート、Router は要求に合うルートを探すクラスです。routes.rb の1行は Mapper、Mapping、RouteSet、Journey::Routes の順に渡り、Journey::Route になります。図 15-3 の左の列が、この順を上から並べたものです。

次の図はこれらのオブジェクトがどの変数でほかのオブジェクトを指しているかを示したものです。左上の Mapper から矢印の順に見ます。この後の引用に出てくる @set・named_routes・@router は、図の破線の矢印に当たります。

ルーティングの各オブジェクトが変数で指す先Rails 8.1.4.1 の route_set.rb・mapper.rb・journey/routes.rb をもとにした模式図。破線の矢印の先は、矢印の横に書いた変数が指すオブジェクト。強調色の @set は2つあり、Mapper の @set は RouteSet を、RouteSet の @set は Journey::Routes を指す。登録の途中だけで使う Mapping は省略した。

config/routes.rb のブロックは、ActionDispatch::Routing::Mapper のインスタンスを self として instance_exec されます（第6章）。デモのアプリケーションの routes.rb は次のとおりです。

config/routes.rb

bin/rails routes で登録されたルートを確認できます（ActiveStorage のルートは省略）。

resources は、Mapper の中で collection do get :index end や、member のスコープでの get :show などに展開されます（mapper.rb の 1663〜1694 行目）。resources の中で、ルートを登録している部分は次のとおりです。resources が特別な登録の方法を持っているのか、get などを呼んでいるだけなのかを確かめます。

actionpack/lib/action_dispatch/routing/mapper.rb（1676〜1689行目。resources メソッドの中）

yield if block_given?：resources :articles do ... end のようにブロックを渡したときは、最初にそのブロックを実行します。入れ子の resources や追加のルートは、ここで登録されます。

collection do ... end：/articles を対象にして get :index と post :create を呼びます。parent_resource.actions は、only: や except: で絞った後のアクションの一覧です。only: [:index, :show] なら post :create は呼ばれません。

new do ... end：/articles/new を対象にして get :new を呼びます。

set_member_mappings_for_resource：同じファイルの 2108〜2118 行目にあるメソッドです。member do ... end の中で、/articles/:id を対象にして get :edit、get :show、patch :update、put :update、delete :destroy をこの順に呼びます。

resources の中身は、routes.rb に自分で書けるものと同じ get・post・patch・put・delete の呼び出しでした。呼ぶ順は index、create、new、edit、show、update、destroy で、「resources と7つのアクション」の節の bin/rails routes の行の並びと一致します。

get などのメソッドは、最終的に1つのルートごとに次の add_route を呼びます。この引用では、routes.rb の1行から取り出した値が、どの順で加工されて RouteSet に渡るかを確かめます。

actionpack/lib/action_dispatch/routing/mapper.rb（2195〜2215行目）

パスの文字列（/articles/:id(.:format)）を Journey::Parser で構文木にし、スコープ（namespace や scope の設定）やコントローラー名、HTTP メソッドの指定とまとめて Mapping を作り、RouteSet に渡します。行ごとに読むと次のとおりです。

引数は12個ありますが、追うのは5つです。action は get の最初の引数（"up" のようなパスか、:show のようなアクション名）、controller はコントローラーの名前、as はルートの名前、to は "rails/health#show" のような呼び出し先、via は HTTP メソッドです。

path = path_for_action(action, _path)：ルートのパスを作ります。@scope は、外側の resources や namespace が設定した値（パスの前に付ける部分、コントローラーの名前など）を持つオブジェクトです。path_for_action は @scope[:path] を前に付けるので、namespace :admin の中に書いた get "dashboard" のパスは /admin/dashboard になります。

default_action = ... から end まで：アクションの名前の既定値を決めます。get :show のようにアクション名で書いたルートでは "show" になります。to: に "rails/health#show" のように書いたルートでは、後の Mapping.build の中で # の前後に分けた値が使われます（同じファイルの 230〜233 行目）。

as = name_for_action(as, action) if as：ルートの名前を決めます。resources の中では、リソースの名前と組み合わせて articles・article・new_article のような名前にします。

path = Mapping.normalize_path URI::RFC2396_PARSER.escape(path), formatted：Ruby はメソッドの引数の括弧を省けるので、この行は Mapping.normalize_path(URI::RFC2396_PARSER.escape(path), formatted) と同じです。escape は URL にそのまま書けない文字を %E3 のような形に変えます。normalize_path は先頭にスラッシュを付けて連続するスラッシュを1つにまとめ、既定では末尾に (.:format) を付けます。bin/rails routes の URI Pattern に (.:format) が付くのは、この行の結果です。

ast = Journey::Parser.parse path：パスの文字列を構文木にします。結果は、この節の初めに見た Cat や Symbol の木です。

mapping = Mapping.build(...)：ここまでに決めたパスの構文木、コントローラー、アクション、HTTP メソッド、制約を1つの Mapping にまとめます。

@set.add_route(mapping, as)：Mapper の @set は RouteSet（Rails.application.routes）です。Mapping とルートの名前を渡します。

RouteSet の側の add_route は次のとおりです。ここでは、ルートの名前の確認と、ルートの一覧への追加を確かめます。

actionpack/lib/action_dispatch/routing/route_set.rb（643〜655行目）

1行目の raise ... unless ...：名前が付いているのに、その名前が /^[_a-z]\w*$/i に合わないときに ArgumentError にします。この正規表現は、英字かアンダースコアで始まり、英数字とアンダースコアだけが続く語を表します。as: "my-page" のようにハイフンを含む名前は、ここで止まります。ルートの名前は、後で my_page_path のようなメソッドの名前に使われます。

if name && named_routes[name]：同じ名前のルートが登録済みなら ArgumentError にします。メッセージは Invalid route name, already in use: 'article' で始まります。

route = @set.add_route(name, mapping)：RouteSet の @set は Journey::Routes のインスタンスです（同じファイルの 400 行目で Journey::Routes.new を代入しています）。Mapper の @set は RouteSet でしたが、変数の名前が同じだけで別のオブジェクトです。戻り値の route は、次の節で見る Journey::Route です。

named_routes[name] = route if name：名前があるルートを named_routes に登録します。

引用したのはメソッドの途中までです。この後には、非推奨の書き方への警告と、route を返す行が続きます。

@set は Journey::Routes のインスタンスで、ルートの配列を持ちます。名前（as）が付いたルートは named_routes にも登録され、ここで URL ヘルパーが定義されます（後述）。同じ名前を2回使うと、この時点で例外になります。

この例外は、resources :articles を書いた routes.rb に get "articles/:id", to: "articles#show", as: :article のような行を足したときに出ます。resources が article という名前のルートを先に登録しているためです。メッセージの後半には、resources が作るルートを only: や except: で減らす方法を説明した Rails ガイドの URL が書かれています。足す行の as: を別の名前にしても、例外は出なくなります。

図 15-3 routes.rb の1行から Journey::Route までRails 8.1.4.1 の mapper.rb・route_set.rb・journey/routes.rb を読んでまとめた図。

## Journey::Route が持つ情報（route）

「ルーティングが決めること」の節で見たとおり、1つのルートはメソッド、パスの形、呼び出すコントローラーとアクションを持ちます。Rails の中では、ルートは Journey::Route のオブジェクトとして保存され、要求が来るたびに routes.rb を実行し直すことはしません。この節のコードには、保存したルートすべてのパターンをまとめた状態遷移表（simulator）も出てきます。

状態遷移表は入力を先頭から1つずつ読み、読んだ値に応じて次の状態へ進む規則を表にしたものです。/articles、/articles/new、/articles/:id の3つのルートなら、パスを / で区切った部分を順に読み、次のように進みます。

3つのルートをまとめた状態遷移（説明のために簡単にした例）

パスを1回読み終えたときの状態から、合う可能性のあるルートがまとめて分かります。ルートを1つずつ試す方法と比べ、ルートの数が増えても、読む回数はパスの長さで決まります。 内部用のルートの説明に出てくる ActionCable は、ブラウザーとサーバーの接続をつないだままにして、サーバーから画面へ変更を送る Rails の機能です。

Journey は ActionDispatch の中にあるルーティングの実装です。前の節の最後で RouteSet が呼んだ Journey::Routes#add_route は、Mapping から Journey::Route を作り、配列に追加します。次の引用では、1つのルートが何番目として、どの入れ物に保存されるかを確かめます。メソッドは3つあり、呼ばれる順は下の add_route、上の partition_route、中央の simulator です。

actionpack/lib/action_dispatch/journey/routes.rb（45〜73行目、一部省略）

route = mapping.make_route name, routes.length：Mapping から Journey::Route を作ります。routes は登録済みのルートの配列なので、routes.length は最初のルートで 0、次のルートで 1 になります。

routes << route：作ったルートを配列の末尾に足します。

partition_route(route)：ルートを anchored_routes と custom_routes のどちらかの配列にも入れます。route.path.anchored は、パターン全体がパスと一致する必要があるルートで true になります。requirements_anchored? は、パターンの articles や :id のような部品が / か . で区切られていて、固定の文字列と直接つながっていないかを調べます（journey/path/pattern.rb の 36〜56 行目）。/articles/:id(.:format) は両方とも true で、anchored_routes に入ります。

clear_cache!：前に作った @ast と @simulator を nil に戻します（同じファイルの 83〜86 行目）。ルートが増えると、全ルートをまとめた状態遷移表は作り直す必要があるためです。

simulator の @simulator ||= begin ... end：@simulator が nil のときだけ begin から end までを実行し、結果を @simulator に入れる書き方です。2回目からは、入っている値をそのまま返します。simulator が呼ばれるのは、次の節で見る、要求のパスを照合するときです。中では、引用で省略した ast メソッドが anchored_routes すべての構文木を1つにまとめ、GTG::Builder がそこから状態遷移表（transition_table）を作ります。GTG::Simulator は、その表に従って要求のパスを先頭から読むオブジェクトです。

make_route の2つ目の引数 routes.length がルートの precedence になります。つまり precedence は登録された順の番号です。ルートは、パターン全体がパスと一致する必要がある通常のルート（anchored_routes）と、mount のようにパスの先頭だけ一致すればよいルートなど（custom_routes）に分けて保存されます。simulator は、通常のルートすべてのパターンをまとめた状態遷移表です。次節で使います。

デモのアプリケーションで、登録されたルートの中身を表示しました（一部）。

Rails.application.routes.routes は Journey::Routes で、each のブロックの r が1つの Journey::Route です。出力の配列は左から、名前（r.name）、HTTP メソッド（r.verb）、パスのパターン（r.path.spec.to_s）、defaults、precedence、app のクラス名です。初めの3つは、bin/rails routes の Prefix・Verb・URI Pattern の列と同じ値です。Controller#Action の列は、defaults の controller と action を # でつないだものに当たります。

precedence が 8 から始まっているのは、development では Rails が /rails/info や /rails/mailers などの内部用ルート（internal）を先頭に追加しているためです。コードの next if r.internal は、この内部用ルートを表示から除いています。production ではこれらが無く、articles の precedence は 1 でした。0 でないのは、ActionCable のエンジンが /cable の mount（internal）をどの環境でも先頭に追加するためです。

defaults の controller と action が、どのコントローラーのどのアクションを呼ぶかを表します。app は、ルートが選ばれたときに serve を呼ばれるオブジェクトで、通常のルートでは RouteSet::Dispatcher です。

## リクエストの認識（recognize）

Puma は要求を受け取ると、要求の情報を env というハッシュに入れて、Rails のアプリケーションの call(env) を呼びます。アプリケーションはステータスコード、ヘッダー、本文の3つを配列にして返します。この取り決めを Rack と呼びます（第11章「Rack の取り決め」）。 Rails のアプリケーションは受け取った要求を、ミドルウェア（要求の前後に共通の処理をする部品）に外側から順に通し、最後に RouteSet の call を呼びます。この最後に呼ばれるものをエンドポイントと呼びます（第11章「Rails のミドルウェアスタック」）。

この節のコードの recognize(req) do |route, parameters| ... end は、recognize にブロックを渡し、recognize が候補のルートごとに yield でブロックを呼ぶ形です（第6章「ブロックと yield」）。HEAD は GET と同じ要求を送り、応答の本文を除いてヘッダーだけを返させるメソッドです。constraints はルートに付ける追加の条件で、「ルートの順序」の節で例を見ます。x-cascade は Rails が使う応答のヘッダーで、値が pass のときは「このルートでは処理しないので、次の候補を試す」ことを表します。

ミドルウェアの最後のエンドポイントは RouteSet でした（第11章）。RouteSet の call は次のとおりです。

actionpack/lib/action_dispatch/routing/route_set.rb（903〜907行目）

make_request(env) は、env を ActionDispatch::Request のオブジェクトで包みます。req.path_info は env の PATH_INFO（要求のパス）を読み書きするメソッドです。normalize_path は、連続するスラッシュをまとめる、末尾のスラッシュを取り除くなどしてパスを正規化します。@router は Journey::Router です。

Journey::Router の serve と、serve が呼ぶ recognize の前半は次のとおりです。serve では候補のルートを1つずつ試す形を、recognize では候補の絞り込み方を確かめます。

actionpack/lib/action_dispatch/journey/router.rb（30〜64行目）

serve から読みます。

recognize(req) do |route, parameters| ... end：recognize は、要求に合う候補のルートごとにこのブロックを呼びます。route は Journey::Route、parameters は {controller: "articles", action: "show", id: "1"} のようなハッシュです。

req.path_parameters = parameters と req.route = route：選んだルートと、パスから取り出した値を要求のオブジェクトに保存します。

_, headers, _ = response = route.app.serve(req)：右から読みます。route.app.serve(req) がルートの呼び出し先を実行し、ステータスコード、ヘッダー、本文の配列を返します。その配列を response に入れ、同時に2番目の要素を headers に取り出しています。_ は、使わない値を受け取るための変数の名前です。

return response unless headers[Constants::X_CASCADE] == "pass"：Constants::X_CASCADE は "x-cascade" という文字列の定数です。ブロックの中の return は serve メソッドから戻るので、ヘッダーの値が pass でなければ、応答を返して serve が終わります。pass なら何もせずにブロックが終わり、recognize が次の候補でブロックをもう一度呼びます。

最後の [404, ...]：候補が1つも無かったときと、すべての候補が pass を返したときに、ここへ進みます。

recognize は候補のルートを次の順で絞り込みます。引用の初めの3行は、要求が持つ値を変数に取っておく行です。path_info はこの後の照合に使い、ほかの2つは 66 行目から後で使います。引用は recognize の途中までで、候補ごとにブロックを呼ぶ部分も 66 行目から後にあります。

filter_routes：simulator の状態遷移表にパスを通し、パターンが合う通常のルートを取り出す。ルートを1つずつ正規表現で試すのではなく、全ルートをまとめた表を1回たどるだけで候補が求まる。

custom_routes は1つずつ match? で試して候補に加える。

matches? で HTTP メソッドや constraints を確かめる。HEAD のリクエストは、HEAD 用のルートが無ければ GET のルートで探す。

precedence の小さい順（定義した順）に並べる。

この後、各候補についてパスの正規表現で :id などの値を取り出し、defaults と合わせて path_parameters を作ります（同じファイルの 66〜99 行目）。serve はそれを req.path_parameters に設定してから route.app.serve(req) を呼びます。path_parameters は env の action_dispatch.request.path_parameters に保存され、コントローラーの params の一部になります（第16章）。

デモのアプリケーションで filter_routes の結果を見ると、全21ルートのうち、/articles/1 の候補は article（GET）だけ、/articles の候補は articles（GET）だけでした。Rails.application.routes.recognize_path("/articles/1") は {controller: "articles", action: "show", id: "1"} を返しました。recognize_path は RouteSet のメソッドで、同じ recognize を使ってパスに合うルートを探し、呼び出し先は実行せずに path_parameters に当たるハッシュだけを返します。

図 15-4 は、RouteSet#call からルートの app の呼び出しまでを、上から処理の順に並べたものです。右の枠は、上の filter_routes の結果です。

図 15-4 リクエストの認識Rails 8.1.4.1 の route_set.rb と journey/router.rb を読んでまとめた図。右の数値はデモのアプリケーション（ルート21個）での実測。

応答の x-cascade ヘッダーが pass の場合、ルーティングはその応答を捨てて次の候補を試します。候補が尽きると、x-cascade: pass 付きの 404 を返します。ミドルウェアの DebugExceptions はこの応答を見つけると ActionController::RoutingError（No route matches [GET] "/..."）を投げます（debug_exceptions.rb の 31〜36 行目）。この例外は同じ DebugExceptions の rescue で受け取られ、その後は環境で分かれます。詳しいエラーページを出す設定の development では、DebugExceptions が No route matches のエラーページを 404 で返します。production では例外をそのまま外へ投げ直し、外側の ShowExceptions が public/404.html の内容で 404 の応答を作ります（第16章「例外がエラー応答になるまで」）。「ルーティングが決めること」の節で DELETE の要求を送ったときのログの No route matches [DELETE] "/articles/1" は、この経路で出たものです。

業務で No route matches のログを調べるときは、この節の絞り込みの順に確かめます。

エラーの [DELETE] "/articles/1" の部分から、届いた要求のメソッドとパスを読む。フォームやリンクが意図したメソッドで送っているかは、ここで分かる。

bin/rails routes -g articles で、そのパスに合う URI Pattern の行があるかを見る。行が無ければ、routes.rb にルートが無いか、only: で除かれている。

パスが合う行があれば、その行の Verb を見る。パスが合っても Verb が違うルートは、matches? の段階で候補から外れる。デモのアプリケーションの /articles/1 には GET の行だけがあり、DELETE の行が無いので 404 になった。

Verb も合っているなら、ルートに constraints が付いていないかを見る。条件を満たさない要求はそのルートでは処理されず、候補から外れるか、x-cascade: pass で次の候補に回される。

## ルートの順序（order）

Rails ガイドは「ルートは定義した順に照合される」と説明しています。前節の precedence による並べ替えがその実装です。順序が結果を変える例を、RouteSet を直接作って確かめました。RouteSet.new はアプリケーションのルートとは別に、空のルートの一覧を作ります。recognize_path はパスに合うルートを探し、controller・action とパスから取り出した値をハッシュで返すメソッドです。

/articles/new は両方のルートのパターンに合い、先に定義した articles/:id が選ばれました。articles/new を先に書くか、:id に制約を付けると、意図したルートになります。次の constraints: { id: /\d+/ } は、:id が数字のときだけルートを選ぶ条件です（/\d+/ は、数字が1文字以上続くことを表す正規表現です）。

resources は new を show より先に登録するので、通常この問題は起きません。resources の後に get "articles/search" のようなルートを追加すると、show のルートが選ばれます。Rails ガイドの例も同じ状況です。

この状態で GET /articles/search を送ると、ログの Processing by の行は ArticlesController#show に、Parameters の行の id は "search" になります。show アクションの Article.find(params[:id]) は記事を見つけられず、検索の画面の代わりに 404 が返ります。ルートを足したのに別のアクションが動いているときは、ログのこの2行で、選ばれたルートを確かめられます。

直すには、足すルートを resources より前に書くか、resources :articles do get :search, on: :collection end のように resources のブロックの中に書きます。「routes.rb の定義が登録されるまで」の節で見たとおり、resources は yield if block_given? でブロックを先に実行してから index や show を登録するので、ブロックの中のルートは show より前に登録されます。bin/rails routes は、ルートを登録された順（precedence の小さい順）に表示します。同じパスに合う行が2つあるときは、上の行のルートが選ばれます。

次の図は GET /articles/search を送ったときに選ばれるルートを、2つの書き方で比べたものです。左の列が search のルートを resources の後に書いた場合、右の列が resources のブロックの中に書いた場合です。どちらの列もルートを登録された順に上から並べています。

ルートを書く位置と選ばれるルートresources :articles のルートに、search のルートを1つ足した場合の模式図。パスの末尾の (.:format) は省略した。強調色の枠が選ばれるルート、破線の枠はパスとメソッドが合うが選ばれないルート。PATCH・PUT・DELETE の行もパスは合うが、メソッドが GET でないので候補から外れる。

## コントローラーへの受け渡し（dispatch）

ルートの "articles#show" は、登録のときに controller の "articles" と action の "show" に分けて保存されます。要求がルートに合うと、Dispatcher（ルートとコントローラーの間で受け渡しをするオブジェクト）が、controller の名前からクラスを求めます。 文字列からクラスを求めるには constantize を使います。constantize は文字列と同じ名前の定数を探して返すメソッドで（クラスの名前も定数です）、"ArticlesController".constantize は ArticlesController のクラスを返します。名前に合う定数が無ければ、NameError（定義されていない名前を使ったときの例外）になります。

development では、定数が初めて使われたときに、名前に対応するファイル（ArticlesController なら app/controllers/articles_controller.rb）を読み込みます。この仕組みをオートロードと呼びます（第14章「ファイル名と定数名の対応」）。ステータスコードの 404 は「求められたものが無い」、500 は「サーバーの中で誤りが起きた」ことを表します。

通常のルートの app である Dispatcher は、path_parameters からコントローラーのクラスを求め、そのクラスに処理を渡します。Journey::Router の serve が route.app.serve(req) で呼んでいたのが、次の serve です。

actionpack/lib/action_dispatch/routing/route_set.rb（46〜66行目）

params = req.path_parameters：前の節で Journey::Router が要求に設定した {controller: "articles", action: "show", id: "1"} のようなハッシュです。

controller = controller req：左辺の controller はローカル変数、右辺の controller req は下の private メソッド controller(req) の呼び出しです（引数の括弧を省いています）。メソッドは req.controller_class を返すので、変数には ArticlesController のクラスが入ります。

res = controller.make_response! req：応答のオブジェクトを作ります。

dispatch(controller, params[:action], req, res)：下の private メソッド dispatch を通して、ArticlesController.dispatch("show", req, res) を呼びます。

rescue ActionController::RoutingError から後：上の4行の途中でこの例外が起きたときの処理です。@raise_on_name_error が true なら例外をそのまま上げ、false なら x-cascade: pass の 404 を返して、ルーティングに次の候補を試させます。"articles#show" や resources のようにコントローラーが決まっているルートでは true です（Mapping が defaults.key?(:controller) の結果を渡します。mapper.rb の 290〜300 行目）。

req.controller_class は、"articles" を "ArticlesController" に変換して constantize します（action_dispatch/http/request.rb の 87〜105 行目）。ここで初めて ArticlesController が参照されるので、development ではこの時点で Zeitwerk（オートロードを受け持つ gem）が app/controllers/articles_controller.rb を読み込みます（第14章）。make_response! で応答のオブジェクトを作り、クラスメソッドの dispatch にアクション名、リクエスト、応答を渡します。ここから先は第16章で扱います。

ルートを登録するとき、Rails はコントローラーのクラスを参照しません。Journey::Route が持つのは "articles" という文字列です。そのため、app/controllers/articles_controller.rb が無くても bin/rails routes にはルートが表示され、要求が届いて controller_class が constantize を呼んだ時点で初めて例外になります。例外のクラスは ActionDispatch::MissingController で、メッセージには constantize が出した NameError のメッセージ（uninitialized constant ArticlesController）がそのまま入ります（request.rb の 97〜101 行目）。bin/rails routes にルートがあるのに要求がこの例外で失敗するときは、コントローラーのファイルがあるかと、ファイルの名前がルートの controller の名前に合っているか（"articles" なら articles_controller.rb）を確かめます。

Rails 7.2 との違い

Rails 7.2.4 の Dispatcher は、controller の中で NameError を rescue して ActionController::RoutingError に変えていたので、存在しないコントローラーを指すルートは 404 になりました。Rails 8.1 ではこの rescue が無くなり、ActionDispatch::MissingController（NameError のサブクラス）がそのまま上がって 500 になります。CHANGELOG（バージョンごとの変更点をまとめたファイル） は「コントローラーが無いのはルーティングの誤りではなくプログラムの誤りなので 500 にする」と説明しています。同じ CHANGELOG によると、ルートの :controller・:action を動的なセグメントにする書き方（get ":controller/:action" のように、パスの値でコントローラーやアクションを決める書き方）は非推奨になっています。

## URL ヘルパーの定義（url-generation）

「URL ヘルパーでパスを作る」の節で使った article_path は、routes.rb を実行するときに Rails が定義するメソッドです。プログラムの中で名前を決めてメソッドを定義するには define_method を使います（第8章「define_method と文字列の class_eval：メソッドを作る」）。この節のコードは名前の無いモジュール（Module.new で作ったモジュール）にメソッドを定義し、そのモジュールをコントローラーやビューに include します。include はモジュールのメソッドをクラスのインスタンスから呼べるようにします（第5章「include の挿入位置」）。同じ流れを素の Ruby で書くと次のようになります。

helpers_module.rb と実行結果（Ruby 4.0.9）

#<Module:0x…> は、名前の無いモジュールを表示したものです。ヘルパーが返すのは文字列で、リンク先のアクションをその場で実行するわけではありません。利用者がリンクを開くと新しい要求が届き、もう一度ルーティングが行われます。

名前（as）を持つルートを名前付きルート（named route）と呼びます。名前付きルートを登録すると、NamedRouteCollection#add が article_path と article_url を定義します。「routes.rb の定義が登録されるまで」の節で見た RouteSet の named_routes[name] = route が、この add の呼び出しです（named_routes は NamedRouteCollection のインスタンスで、[]= は add の別名です）。次の引用では、1つの名前から2つのメソッドがどこに定義されるかを確かめます。

actionpack/lib/action_dispatch/routing/route_set.rb（118〜135行目）

初めの3行：name が "article" のとき、key は :article、path_name は :article_path、url_name は :article_url になります。:"#{name}_path" は、文字列に値を埋め込んでからシンボルにする書き方です。

if routes.key? key の3行：同じ名前が既に登録されていれば、前に定義したメソッドを undef_method で取り除きます。

routes[key] = route：名前から Journey::Route を引けるように、ハッシュに保存します。

helper = UrlHelper.create(route, route.defaults, name)：ルートのパターンに値を当てはめてパスを作る処理を持つオブジェクトを作ります。

define_url_helper の2行：引数は、定義先のモジュール、メソッドの名前、上の helper、結果の組み立て方の4つです。PATH はパスだけを返す lambda、UNKNOWN はホスト名を含む URL を返す lambda で、同じファイルの 349〜350 行目に定数として定義されています。article_path と article_url は同じ helper を使い、最後の組み立て方だけが違います。

最後の2行：定義したメソッドの名前を記録します。

define_url_helper は、無名のモジュール（@path_helpers_module など）に define_method（第8章）でメソッドを定義します（同じファイルの 333〜345 行目）。定義されたメソッドは、最後の引数がハッシュならオプションとして取り出し、UrlHelper に処理を任せます。ルートに正規表現の制約もグロブ（*path。パスの残りを / も含めてまとめて受け取る書き方）も無ければ、OptimizedUrlHelper が使われ、必要な部分（:id）に引数を当てはめるだけでパスを作ります。

1行目の include で、コントローラーやビューの外でも URL ヘルパーを呼べるようにしています。4行目は、path_helpers_module から article_path のメソッドを取り出し、owner でそのメソッドが定義されているモジュールを表示しています。結果は名前の無いモジュールで、add が @path_helpers_module に定義したことを確かめられます。図 15-5 は、左上の named_routes への登録から、2つのモジュールへのメソッドの定義、コントローラーとビューへの include までを、矢印の順に示しています。

図 15-5 名前付きルートとヘルパーメソッド模式図。コントローラーとビューには、routes.url_helpers を通してヘルパーのモジュールが include される。

article_path(@article) のようにモデルを渡せるのは、引数に to_param を呼んで :id の値にするためです。ActiveRecord の to_param は既定で主キーの値を文字列にして返します。

この節の内容は、業務では次の3つの場面で使います。

モデルやジョブなど、コントローラーとビュー以外のクラスで article_path(1) と書くと NoMethodError になります。ヘルパーのモジュールが include されていないためです。上の例のように Rails.application.routes.url_helpers を include するか、Rails.application.routes.url_helpers.article_path(1) と書きます。

article_path(@article) の @article が nil のときは、ActionController::UrlGenerationError になります。メッセージは No route matches で始まり、missing required keys: [:id] で終わります（同じファイルの 258〜268 行目）。要求に合うルートが無いときの ActionController::RoutingError と書き出しが同じですが、こちらは URL を作るときに :id に入れる値が無かったことを表します。この例外が出たときは、初めにヘルパーに渡した値が nil でないかを確かめます。

article_url はホスト名を必要とします。コントローラーとビューでは、処理中の要求のホスト名が使われます。メーラーやジョブには要求が無いので、ホスト名を設定していないと Missing host to link to! で始まる ArgumentError になります（action_dispatch/http/url.rb の 162〜164 行目）。メッセージに書かれているとおり、default_url_options[:host] を設定するか、host: を引数で渡します。

## Rack アプリのマウントと制約（mount）

Rack のアプリケーションは call(env) というメソッドを持ち、ステータスコード、ヘッダー、本文の配列を返すオブジェクトです（第11章「Rack の取り決め」）。lambda も call で呼べるので、次の lambda は Rack のアプリケーションとして使えます。

Rails のアプリケーションの中に、別の Rack のアプリケーションを組み込むこともできます。この節に出てくる Sidekiq は時間のかかる処理を要求とは別のプロセスで実行する gem で（第28章「Sidekiq の構成と Redis の中身」）、管理画面を Rack のアプリケーションとして持っています。Engine はルートやコントローラーを持ち、Rails のアプリケーションに組み込める部品です（第13章「Railtie・Engine・Application」）。

env の SCRIPT_NAME と PATH_INFO は、要求のパスを2つに分けて持つ値です。SCRIPT_NAME はアプリケーションが組み込まれた位置までのパス、PATH_INFO はそこから後ろのパスです。Rack::MockRequest はテスト用のクラスで、ネットワークを使わずに Rack のアプリケーションへ要求を送れます。

ルートの app は Dispatcher に限りません。Mapping はルートの指定に応じて app を選びます。次の引用では、routes.rb の to: と constraints の書き方によって、Journey::Router が serve を呼ぶ相手がどう変わるかを確かめます。

actionpack/lib/action_dispatch/routing/mapper.rb（290〜300行目）

to は routes.rb の to: に渡した値、respond_to?(:action) は「action というメソッドを持っているか」を調べる呼び出しです。4つの分岐は、上から次の場合に当たります。

to: にコントローラーのクラスそのものを渡した場合。StaticDispatcher は Dispatcher のサブクラスで、名前からクラスを探す代わりに、渡されたクラスを使います（route_set.rb の 69〜77 行目）。

to: に lambda などの Rack アプリを渡した場合。Constraints::CALL は「内側のオブジェクトの call(env) を呼ぶ」という指定です。

"articles#show" のような通常の指定に、ラムダやオブジェクトの constraints を付けた場合。Constraints::SERVE は「内側の Dispatcher の serve(req) を呼ぶ」という指定です。

それ以外の場合。「コントローラーへの受け渡し」の節で見た Dispatcher をそのまま使います。

to: に call を持つオブジェクト（Rack アプリ）を渡すと、そのオブジェクトの call を呼ぶ Constraints になります。blocks は constraints に渡したラムダやオブジェクトで、これがあると、条件を満たしたときだけ内側を呼ぶ Constraints で包まれます。条件を満たさないとき、Constraints は x-cascade: pass の 404 を返すので、ルーティングは次の候補を試します。

mount は、パスの先頭部分が一致したリクエストを Rack アプリに渡す書き方です。Sidekiq の管理画面（mount Sidekiq::Web => "/sidekiq"）や Engine はこの方法で接続します。mount したルートはパスの先頭が一致すればよいので custom_routes に入ります。動きを確かめるため、受け取った SCRIPT_NAME と PATH_INFO を返す lambda を mount しました。

結果は3つあります。

/status/db/ping への GET は 200 になり、lambda が受け取った SCRIPT_NAME は /status、PATH_INFO は /db/ping でした。要求のパスが、mount の at: に書いた部分と残りに分かれています（図 15-6）。

/nothing への GET は、/status で始まらないので lambda は呼ばれません。x-cascade: pass の付いた 404 は、Journey::Router の serve の最後の行が返したものです。t3 は RouteSet を直接呼んでいて、外側に DebugExceptions が無いので、この応答がそのまま見えています。

最後の行は、mount したルートが anchored_routes に 0 個、custom_routes に 1 個入っていることを示します。mount したルートは状態遷移表を使わず、recognize の中で1つずつ match? で試されます。

図 15-6 mount による SCRIPT_NAME と PATH_INFO の分割上の実行結果を図にしたもの。Journey::Router#recognize が、パターンの先頭だけが一致するルートについてこの分割を行う。

Journey::Router は、先頭だけ一致するルートを呼ぶ前に、一致した部分を SCRIPT_NAME に足し、残りを PATH_INFO にします。戻った後は元の値に戻します（router.rb の 85〜96 行目）。第11章で見た Rack の取り決めのとおり、マウントされたアプリは PATH_INFO だけを見れば自分の中のルーティングができ、URL を作るときは SCRIPT_NAME を前に付ければよいことになります。

mount に constraints を付けたルートを調べるときは、この節の初めに見た Constraints の動作を使います。管理者だけに見せる画面を mount Sidekiq::Web => "/sidekiq", constraints: ->(req) { ... } のように書くと、条件を満たさない要求には Constraints が x-cascade: pass の 404 を返します。ほかに合うルートが無ければ、ログは No route matches [GET] "/sidekiq" になり、ルートを書いていないときと同じ表示になります。mount した画面でこのログが出たときは、bin/rails routes でルートがあることを確かめたうえで、constraints の条件を満たす要求だったかを確かめます。

補足

Nginx の location /app/ のようなサブパスで Rails を動かす場合も、同じ SCRIPT_NAME の考え方を使います。前段の設定は第40章で扱います。

## まとめ（summary）

HTTP の要求は、メソッド（GET・POST・PATCH・DELETE など）とパスを持ちます。同じパスでも、メソッドが違えば別の要求です。

ルーティングは、メソッドとパスが合うルートを探し、ルートに書いたコントローラーのアクションを呼びます。合うルートが無ければ 404 になります。パスの :id などに当たる値とクエリ文字列は、params に文字列で入ります。

resources は index・show・new・create・edit・update・destroy の7つのアクションへのルートを作ります。only で一部に絞り、ブロックの中に書くと入れ子になります。登録されたルートは bin/rails routes で確かめられます。

名前の付いたルートには article_path・article_url のような URL ヘルパーができ、ビューのリンクなどでパスを作るのに使います。

routes.rb のブロックは Mapper を self として実行され、resources などは個々のルートに展開されて、Mapper#add_route から RouteSet#add_route に渡されます。

Journey::Route は、パターン、HTTP メソッドなどの条件、defaults（controller と action）、登録順の precedence、呼び出し先の app を持ちます。

ルーティングでは、全ルートをまとめた状態遷移表でリクエストに合う候補を絞り、条件を確かめ、precedence の順に試します。x-cascade: pass なら次の候補へ進みます。

ルートは定義した順に照合されるので、広いパターンのルートを先に書くと後のルートが選ばれなくなります。

Dispatcher は controller の名前からクラスを constantize し、クラスメソッドの dispatch を呼びます。

名前付きルートを登録すると、無名のモジュールに _path と _url のメソッドが define_method で定義されます。

mount した Rack アプリには、一致した部分が SCRIPT_NAME、残りが PATH_INFO として渡されます。
