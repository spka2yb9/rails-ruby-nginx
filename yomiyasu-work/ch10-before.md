# コントローラーの実行とレスポンス

記事を保存した後に HTML を返す場合と、別の URL を開くようブラウザーに伝える場合では、ログに残る要求の数が違います。フォームの入力がコントローラーに届いてから応答が返るまでを追います。

- params から保存に使う項目を取り出し、アクションの前に呼ばれる処理を確認できる

- render と redirect_to の違いを、ステータスコードと次の要求の有無から読み取れる

- 要求をまたいでログイン状態を参照できる理由を Cookie とセッションで説明できる

- テンプレートの選択や例外の処理を経て、どの応答が返ったかをログで追える

## コントローラーとアクション（controller-role）

ルーティングがアクションを選ぶと（第15章「ルーティングが決めること」）、Rails はコントローラーのインスタンスを作り、アクションのメソッドを呼びます。コントローラーは app/controllers に置くクラスで、記事なら記事の一覧・表示・作成のように、同じ対象への要求をまとめて受け持ちます。アクションの中では、要求から値を受け取り、モデル（データベースの表を扱うクラス）でデータを読み書きし、ビュー（HTML を作るテンプレート）で応答の画面を作ります。

この章の前半の例はデモのアプリケーションをコピーし、記事の作成とログインの機能を足したものを development で動かした結果です。ArticlesController の index と show は次のとおりです。

app/controllers/articles_controller.rb（一部）

show はパスから受け取った params[:id] の値を使って、記事を Article.find で読み出し（id が一致する行をデータベースから読み出してオブジェクトにするメソッドです。第21章「基本操作と使い分け」）、@article に代入しています。render は書いていませんが、アクションが終わると、Rails は app/views/articles/show.html.erb（コントローラーの名前のディレクトリにある、アクションと同じ名前のテンプレート）で HTML を作ります。テンプレートの中ではコントローラーで代入した @article をそのまま使えます。

app/views/articles/show.html.erb

GET /articles/1 を送ったときのログと、返った HTML の本文です。

開発サーバーのログ（SQL の注釈は省略）

応答の HTML の body の中身（ファイル名の注釈は省略）

ログの順に、params を受け取り、SQL で記事を読み出し、テンプレートで HTML を作り（Rendering と Rendered の行）、200 で応答しています（図 16-1）。layouts/application.html.erb は全ページに共通の HTML を書いたテンプレートで、show.html.erb で作った部分はその中に入ります（第27章「レイアウト・パーシャル・コレクション」）。

図 16-1 コントローラーとビューの分担GET /articles/1 のログをもとにした図。

ビューで使えるのは、コントローラーのインスタンス変数（@ で始まる変数）です。show を article = Article.find(params[:id]) のようにローカル変数への代入に変えると、ビューの @article は nil（値が無いことを表すオブジェクト）になり、500 の応答になりました。

ログ（一部を省略）

Rails は、アクションが終わった後に、コントローラーのインスタンス変数の名前と値を集めてビューに渡してから、テンプレートを実行します（abstract_controller/rendering.rb の view_assigns）。ローカル変数はメソッドが終わると無くなるので、ビューには渡りません。

## render と redirect_to（render-redirect）

アクションが応答を決める方法には、テンプレートで画面を作って返す render と、別の URL を開くようにブラウザーに指示する redirect_to があります。記事の作成で比べます。コピーの routes.rb を resources :articles, only: [:index, :show, :new, :create] にし、ArticlesController に new と create を足しました。Article には、タイトルが空なら保存しない検証を足しています。

app/controllers/articles_controller.rb（足したアクション）

new は空の記事のオブジェクトを @article に入れ、作成のフォーム（new.html.erb）を表示します。フォームのタイトルの入力欄の名前は article[title] です。送信すると、POST /articles の要求が create に届き、params には {"article" => {"title" => "…"}} のように、article というキーの下にタイトルが入ります。params.expect(article: [:title]) は、article の値から title だけを取り出します。title 以外を捨てるのは、利用者がフォームに無い値（たとえば管理者かどうかを表す admin）を勝手に足して送っても、モデルに渡さないためです（「params と Strong Parameters」の節）。

bin/rails runner で実行

Article.new は記事のオブジェクトを作るだけで、save がデータベースに保存します。save は検証に通れば保存して true を、通らなければ保存せずに false を返します（第24章「バリデーション」）。

タイトルを空にして送信すると、ログは次のようになりました。

保存に失敗したときのログ

Parameters の行には、フォームの入力欄のほかに2つの値があります。authenticity_token は Rails がフォームに埋め込む CSRF 対策のトークンで（第33章「CSRF の対策」）、ログでは値が [FILTERED] に置き換えられています。commit は送信ボタンの値です。

save が false を返したので、render :new が new.html.erb を使って HTML を作り、ステータスコード 422 で返しました。render :new は new アクションを実行するのではなく、new のテンプレートを使うだけです。@article は create で作った、入力値と検証の誤りを持つオブジェクトなので、返ったフォームには誤りの表示が付きました。

返った HTML（フォームの一部）

内容を処理できなかったことをクライアントに伝えるため、status: :unprocessable_content で 422 を返します。応答の本文にはエラーメッセージ付きのフォームが入ります（第27章「フォームから保存まで」）。

タイトルを入れて送信すると、応答のヘッダーとログは次のようになりました。

保存に成功したときの応答（curl -i の出力の一部）とログ（一部を省略）

redirect_to @article は、記事の URL（article_path(@article) の /articles/4 にホスト名を付けたもの）を location ヘッダーに入れ、本文が空の 302 を返しました。ブラウザーは 302 を受け取ると、location の URL に GET の要求を送ります（curl は自動では送らないので、同じ GET を送りました）。ログに Started の行が2つあるとおり、要求は2回で、記事の画面を作ったのは2回目の要求で呼ばれた show です（図 16-2）。redirect_to はアクションのコードの実行を止めないので、redirect_to の後に書いたコードも実行されます。

図 16-2 render と redirect_toデモのアプリケーションのコピー（development）で、記事の作成のフォームを送信したときの要求と応答。

保存に成功したときに render で記事の画面を返すこともできますが、その場合、ブラウザーに残るのは POST /articles の結果の画面です。利用者がページを再読み込みすると POST が送り直され、同じ記事がもう1件作られることがあります。redirect_to で GET の画面に移しておけば、再読み込みで送られるのは GET /articles/4 です。

## Cookie とセッションでログインを覚える（cookie-session）

HTTP の要求は1回ずつ独立していて、サーバーは、ある要求が前の要求と同じブラウザーから来たものかを、要求のメソッドとパスだけでは区別できません。ログインした状態を覚えておくには Cookie（cookie） を使います。Cookie は、サーバーが応答の set-cookie ヘッダーで渡した名前と値をブラウザーが保存し、同じサーバーへの次からの要求で、cookie ヘッダーに付けて送り返す仕組みです。

Rails のセッション（session）は、Cookie を使って、要求をまたいで値を覚えておく機能です。コントローラーで session[:author_id] = 1 と書くと、同じブラウザーからの次からの要求でも session[:author_id] で 1 を読めます。既定では、セッションの中身全体が暗号化されて Cookie に入ります（仕組みは「Cookie とセッション」の節で扱います）。

コピーに、メールアドレスでログインする SessionsController を足しました。セッションの使い方を見るために、パスワードの確認を省いています。実際のアプリケーションではパスワードも確かめます（第33章）。

config/routes.rb（足した行）と app/controllers/sessions_controller.rb

new はメールアドレスの入力欄を持つログインのフォームを表示します。create は送られたメールアドレスの著者を探し、見つかればセッションに著者の id を入れて、記事の作成の画面へ移します。reset_session はセッションの中身を消して、新しいセッションにするメソッドです。Rails ガイドはログインに成功したら reset_session を呼ぶことを勧めています。攻撃者がログインの前に用意したセッションを、ログインの後に使わせないためです。ログアウトの destroy も reset_session でセッションを消します。DELETE の要求へのリダイレクトに status: :see_other（303）を付けているのは、302 では POST や DELETE の後の移動先への要求を GET に変えるかどうかがブラウザーによって違い、303 なら必ず GET になるためです。

ログインのフォームを curl で送りました。CSRF 対策（ほかのサイトから勝手に送信させる攻撃を防ぐ仕組み。第33章「CSRF の対策」）のため、フォームに埋め込まれたトークンと、フォームを開いたときに受け取った Cookie も一緒に送っています。応答のヘッダーは次のとおりです。

POST /login の応答（curl -i の出力の一部。Cookie の値は一部を省略）

set-cookie ヘッダーで、_demo_session という名前の Cookie が渡されました。値の後ろの path=/ などは Cookie の属性です。path=/ はサイトのすべてのパスへの要求で送ること、httponly はページの JavaScript から読めないようにすること、samesite=lax は、ほかのサイトのページから送られる要求には、リンクをたどってこのサイトのページを開く場合を除いて付けないことを表します。続けて GET /articles/new を送ると、curl はこの Cookie を cookie ヘッダーに付けて送り、200 が返りました（ブラウザーも同じように送ります）。

GET /articles/new の要求と応答（curl -v の出力の一部）

Cookie の値は暗号化されていて、ブラウザーの側では中身を読めません。アプリケーションの鍵で復号すると、ログインの前後で次のように変わっていました。

Cookie を復号した中身（bin/rails runner で表示。値の一部を省略）

ログインした後のセッションには author_id が入り、reset_session によって session_id も新しい値に変わりました。_csrf_token は CSRF 対策のトークンの元になる値で、reset_session で消え、次にフォームを表示したときに作り直されました。Rails は要求の cookie ヘッダーから Cookie を読んで復号し、session[:author_id] で 1 を返します。ログアウト（DELETE /logout）の後のセッションは {"session_id" => "b12488ae…"} だけになり、author_id は消えました。

図 16-3 ではログインのフォームを開いてからログアウトの後の要求までを5つの段階に分けています。段階を進めると、各段階の要求と応答のヘッダー、ブラウザーが保存している Cookie、復号したセッションの中身がどう変わるかを確かめられます。

フォームを開く

ログインを送る

次の要求

ログアウト

ログアウト後の要求

ログインのフォームを開くと、Rails はフォームに埋め込む CSRF 対策のトークンを作り、その元になる値 _csrf_token をセッションに入れます。セッションに値が入ったので、応答の set-cookie で _demo_session の Cookie が渡され、ブラウザーはこれを保存します。

前の段階1 / 5次の段階

図 16-3 Cookie とセッション（段階送り）この節の curl の実行結果と Cookie を復号した結果（デモのアプリケーションのコピー、development）をもとにした概念モデルです。値は一部を省略しています。実際のブラウザーは 302 や 303 を受け取ると location の URL へ自動で GET を送り、その応答でも Cookie が更新されることがあります。Cookie の値は暗号化されているので、ブラウザーの側では中身を読めません。

## before_action でアクションの前に処理を入れる（before-action）

ログインした著者だけが記事を作れるようにします。new と create の先頭に同じ確認を書く代わりに、before_action で、アクションの前に呼ぶメソッドを登録します。

app/controllers/application_controller.rb と articles_controller.rb（一部）

before_action :require_login はアクションを呼ぶ前に require_login を呼ぶ指定です。only: で対象を new と create に絞っているので、index と show はログインしなくても表示できます。require_login は ApplicationController に private で定義しました。private のメソッドはルートから呼ばれるアクションになりません。ApplicationController を継承したほかのコントローラーでも、同じ before_action を書けます。

require_login はセッションの author_id の著者を探します。ログインしていなければ session[:author_id] は nil で、著者が見つからないので、ログインの画面へ redirect_to します。before_action に登録したメソッドの中で render か redirect_to を呼ぶと、Rails はアクションを呼びません。Cookie を付けずに GET /articles/new を送ったときのログです。

ログインしていないときのログ（一部を省略）

Filter chain halted の行は、before_action の require_login が redirect_to したので、その後の new アクションを呼ばなかったことを表します。テンプレートを描画した行（Rendering）もありません。

ログインした状態で同じ要求を送ると、require_login の SQL は WHERE `authors`.`id` = 1 になり、new のテンプレートが描画されて 200 が返りました（「Cookie とセッションでログインを覚える」の節）。続けて記事を作ると、INSERT の author_id に 1 が入りました。before_action のメソッドで代入した @current_author を、create の中でそのまま使えます（図 16-4）。

ログインした状態で記事を作ったときのログ（一部を省略）

図 16-4 before_action でアクションの前に確認するデモのアプリケーションのコピー（development）のログをもとにした図。

ここまでの節で使った params・render・redirect_to・session・before_action は、ArticlesController にも ApplicationController にも定義していません。ApplicationController が継承している ActionController::Base と、Base が取り込んでいるモジュールのメソッドです。これらのメソッドがどこに定義されているかと、ルーティングから呼ばれたコントローラーが params を作り、アクションを呼び、応答を返すまでの処理は第16章「コントローラーのクラス階層」 からの節で Rails のソースを使って追います。これらの節は Rails の内部の仕組みに進む人向けの内容で、Rails 基礎知識コースでは読み飛ばしてかまいません。

## 次の画面に通知を渡す Flash とアクションの前後処理（flash-and-hooks）

記事を保存して別の URL に移るとき、保存したことを移動先で知らせるには flash[:notice] を使います。通常の Flash は次の要求まで残ります。同じ要求でフォームを描画し直す場合は flash.now[:alert] を使うと、通知が次の画面に持ち越されません。リダイレクトをもう一度挟む必要があれば、flash.keep(:notice) で通知をさらに次の要求へ渡せます。

保存後の通知と入力エラーの通知

ビューは flash[:notice] と flash[:alert] を読み、値があるときに通知を表示します。フォームにどの項目の誤りがあるかは、別に @article.errors から表示します。

after_action では、アクションが作った応答のステータスなどを記録できます。アクションが例外で中断すると実行されません。例外時も経過時間を記録するなら、around_action で yield してアクションを実行し、ensure に計測結果を記録する処理を書きます。時間差には時計の時刻補正に影響されない Process.clock_gettime(Process::CLOCK_MONOTONIC) が使えます。

## CRUD を保つコントローラーの書き方（controller-practice）

ここまでの節の create は、params から値を取り出し、モデルの save を呼び、結果に応じて redirect_to か render を選んでいました。アクションが増えると、1つのアクションに条件の判定や検索が足されていき、どこを直せばよいかが読み取りにくくなります。この節では、どの処理をアクションに書き、どの処理をほかの場所に書くかを見ます。

コントローラーでは、入力を受け付ける、処理を呼ぶ、結果を HTTP の応答に変える、という順で考えます。たとえば「この記事が公開可能か」はモデル側の規則です。アクションにあるのは @article.publish! の呼び出しと成功・失敗をどう返すかです。表示用の内容を整える仕事はビューやヘルパー（ビューから呼ぶメソッドを置くモジュール。第27章「ヘルパーとビューのクラス」）に置けます（境界の決め方）。

記事を公開するアクションの例（publish! は Article に定義するメソッド）

「本文が空の記事は公開できない」のような条件をこのアクションの中に if で書くと、同じ条件を、記事を公開するほかの処理（管理画面や、時刻を指定して公開する処理など）にも書くことになります。条件を Article の publish! に書いておけば、条件が増えたときに直すのは publish! だけで、アクションは変わりません。

成功後の再読み込みと flash

「render と redirect_to」の節では、保存に成功したら redirect_to で GET の画面へ移しました。POST の後に GET へ移すこの流れは Post/Redirect/Get（PRG）と呼ばれます。PATCH や DELETE の後に取得へ切り替えることも明示できる応答は 303 See Other です。更新（PATCH）や削除（DELETE）の後の redirect_to に status: :see_other を付けると 303 になり、移動先への要求は必ず GET になります（「Cookie とセッションでログインを覚える」の節の destroy と同じ理由です）。

フォームの選択肢を new で用意している場合は、create のエラーで再描画する経路でもその値を用意します。render :new は new のテンプレートを使うだけで、new アクションは実行しないためです。

フォームに著者の選択肢を出す例

create の else の側で @authors を代入し忘れると、入力に誤りがあるときだけ、テンプレートが nil の @authors を使って 500 になります（「コントローラーとアクション」の節で見た undefined method … for nil と同じ種類の誤りです）。正しい入力では redirect_to の側を通るので、保存に失敗する入力を試さないと見つかりません。

redirect_to @article, notice: "公開しました" の notice: は flash に値を入れる指定です。flash は次の要求まで残しておくメッセージを入れる場所で、移動先の画面のテンプレートで flash[:notice] として読め、その次の要求では消えています。

成功後の移動先で出す notice: に対し、同じ要求で render する画面だけに出すときは flash.now[:alert] を設定します。さらに次のリダイレクト先まで保ちたいときは flash.keep(:notice) で残すキーを指定します。

flash と flash.now の使い分け

render する画面に flash[:alert] = …（now なし）で設定すると、メッセージは次の要求まで残るので、利用者が次に開いた画面にも、同じメッセージがもう一度表示されます。

次の図は flash にメッセージを入れる4つの書き方を行に、要求1から要求3を列にして、どの要求で返す画面にメッセージが表示されるかを示したものです。行ごとに紫の箱がどの列にあるかを見てください。

flash の値が表示される要求この節の説明をまとめた模式図。要求1は flash を設定した要求、要求2はその次の要求。4行目の flash.keep は要求2のアクションの中で呼ぶ。

フックに置く準備と、例外の置き場所

フックは before_action のように、アクションの前後に呼ばれるように登録しておく処理のことです。

before_action には、認証や複数アクションで同じ規則で行う取得を置き、only: %i[show edit update destroy] などで対象を明示します（%i[show edit] は [:show, :edit] と同じ、シンボルの配列の書き方です）。たとえば show だけが必要とするフォームやサイドバーのデータは、アクション内で準備すると読み手が依存を追いやすくなります。親コントローラーのフックを一部の公開アクションで外す skip_before_action を使う場合も、外す対象を明示します。

before_action に置く処理と、アクションの中に書く処理

@recent_articles の取得を only: なしの before_action に置くと、それを表示しない edit や update でも同じ SQL が実行されます。また show.html.erb を読む人は、@recent_articles の代入が show アクションの中に無いので、before_action に登録したメソッドを順に読んで探すことになります。

skip_before_action は、親のクラスで登録した before_action を、子のコントローラーの一部のアクションで外す宣言です。ApplicationController で全アクションにログインを求め、ログインの画面だけ外す場合は次のように書きます。

skip_before_action で外す対象を明示する

only: を付けずに skip_before_action :require_login と書くと、後から SessionsController に足したアクションも、ログインなしで呼べるようになります。

rescue_from は、アクションの中で起きた例外（処理を続けられない誤りを表すオブジェクト）の種類ごとに、応答を作るメソッドを登録する宣言です（内部は「例外がエラー応答になるまで」の節で読みます）。 共通の例外応答は rescue_from でまとめられます。どの画面でも対象が見つからない場合に同じ 404 を返すなら共通化でき、特定の画面だけが入力を復元して再表示する場合はそのアクションで扱えます。広いクラスを一律に捕まえる設定にすると、不具合まで通常応答へ置き換わるため、復旧方法が決まっている型を指定します。アプリケーション全体で使う認証・例外・ロケール（表示する言語と地域の設定）の設定は ApplicationController、管理画面にだけ必要な共通条件は Admin::BaseController（管理画面のコントローラーだけが継承する親クラス）が候補になります。

rescue_from には、応答の決まっている例外のクラスを指定する

StandardError は、Ruby のほとんどの例外の親クラスです。コメントにした行のように StandardError を指定すると、メソッド名の打ち間違いで起きる NoMethodError のような不具合も「見つかりません」の 404 になり、500 の応答として現れなくなります。

たとえば公開アクションにタグ登録、公開日時の更新、通知、サイドバー用の記事検索が並んでいたら、それぞれの処理を、ほかにどの画面や処理が必要とするかを1つずつ調べます。公開条件と日時の確定は記事の操作（この節の最初の例の publish! のような、Article のメソッド）へ移します。一覧の検索条件はスコープ（モデルに名前を付けて定義した検索条件。第22章「用途を表すスコープを組み合わせる」）へ、公開後の通知はコミット後の処理（データベースへの保存が確定した後に呼ばれる after_commit。第24章「after_save と after_commit」）へ移します。サイドバーだけの取得は表示するアクションに限ると、共通の before_action から不要な SQL が発生するのを防げます。

## コントローラーのクラス階層（hierarchy）

「before_action でアクションの前に処理を入れる」の節の最後で見たとおり、ArticlesController で使った params や render は、継承とモジュールを通して受け継いだメソッドです。class ArticlesController < ApplicationController の < は継承を表し、親クラスのメソッドを子クラスのインスタンスから呼べるようにします。モジュールを include したクラスでは、モジュールのメソッドも呼べます。ancestors はメソッドを探す順にクラスとモジュールを並べた配列を返します（第4章「Rails のモデルで ancestors を確かめる」、第5章「include の挿入位置」）。素の Ruby で確かめます。

ancestors.rb と実行結果（Ruby 4.0.9）

ArticlesController に params を定義していなくても、親クラスの Base の params を呼べました。この節に出てくる ActionMailer はメールを送るための Rails の機能（第29章「メーラーの構造」）、CSRF はほかのサイトのページから利用者のブラウザーを使って勝手に送信させる攻撃です（第33章「CSRF の対策」）。

業務で書くコントローラーは、ApplicationController を通して ActionController::Base を継承しています。デモのアプリケーションで ArticlesController の祖先のうちクラスだけを取り出すと、次のようになりました。

各行は次のことをしています。

ancestors は、ArticlesController のメソッドを探す順に、クラスとモジュールを並べた配列を返します。

take_while { |k| k != Object } は、配列の先頭から Object の手前までを取り出します。Object から後ろは、Ruby のすべてのクラスに共通の祖先なので除いています。

select { |k| k.is_a?(Class) } は、そのうちクラスだけを残します。モジュールはここで除かれます。

2つ目の式の 72 は、モジュールと Object から後ろも含めた祖先の数です。3つ目の式の ActionController::Base::MODULES は、Base が include するモジュールを並べた配列の定数で、36個あります。

クラスは5つで、後ろの3つ（ActionController::Base、ActionController::Metal、AbstractController::Base）が Rails のクラスです。この3つの基底クラスは、次のように役割が分かれています。

AbstractController::Base：HTTP の処理を含まない、アクションの呼び出しの仕組み（process、action_methods など）。ActionMailer もこのクラスを使います。

ActionController::Metal：リクエストと応答のオブジェクトを持ち、Rack の応答の配列（ステータスコード、ヘッダー、本文の3つを並べた配列。第11章「Rack の取り決め」）を返す最小限のコントローラー。

ActionController::Base：Metal に36個のモジュールを include したもの。描画、Strong Parameters、Cookie、CSRF 対策、コールバック（before_action のように、アクションの前後に呼ぶ処理）、例外処理などはモジュールが持ちます。

図 16-5 の左の列は継承の関係で、下のクラスが上のクラスを継承しています。右の枠は Base が include する36個のモジュールを役割ごとに分けて、一部の名前を載せたものです。ActionController::API は、JSON だけを返すアプリケーションのために、Base より少ないモジュールを Metal に include したクラスです。

図 16-5 コントローラーのクラス階層Rails 8.1.4.1 の ActionController::Base::MODULES の36個を、本書で役割ごとにまとめた図。

祖先に並ぶ72個のクラスとモジュールの大半は、これらのモジュールです。第2章の図 2-6 で見た process_action の7つの定義は、このうち ParamsWrapper、Instrumentation、Rescue、Callbacks などのモジュールにあります。

ここまでの節で使ったメソッドが、どのクラスやモジュールに定義されているかを表にします。ファイルの場所は actionpack/lib からのパスです（rescue_from だけは activesupport/lib からのパス）。

メソッド | 定義しているクラス・モジュール | ファイル |

params | ActionController::StrongParameters | action_controller/metal/strong_parameters.rb |

render | AbstractController::Rendering。ActionController::Rendering が上書きして、2回目の render を確かめてから super で呼ぶ | abstract_controller/rendering.rb、action_controller/metal/rendering.rb |

redirect_to | ActionController::Redirecting | action_controller/metal/redirecting.rb |

session、reset_session | ActionController::Metal。どちらもリクエストのオブジェクトの同じ名前のメソッドを呼ぶだけ | action_controller/metal.rb |

cookies | ActionController::Cookies。request.cookie_jar を返す | action_controller/metal/cookies.rb |

before_action | AbstractController::Callbacks（クラスメソッド。第8章「before_action と has_many が行っていること」） | abstract_controller/callbacks.rb |

rescue_from | ActiveSupport::Rescuable（クラスメソッド）。ActionController::Rescue が include している | active_support/rescuable.rb |

Rails のソースのファイル名は、モジュール名を小文字と下線に直したものです（StrongParameters なら strong_parameters.rb）。表に無いメソッドの定義場所は、第2章「メソッドの定義場所を調べる」の owner と source_location で調べられます。

bin/rails console で、メソッドを定義しているモジュールとファイルを調べる

render と redirect_to は、ActionController::Instrumentation（action_controller/metal/instrumentation.rb）にも同じ名前の定義があります。Instrumentation は表のモジュールより後に include されていて ancestors では前にあるので、こちらの定義が先に見つかります。Instrumentation の render は描画にかかった時間を計り、redirect_to は計測のイベントを出し、どちらも super で表のモジュールの定義を呼びます。3行目の super_method は、この super で呼ばれる定義を返します。

モジュールを include する順は、process_action の連鎖の順を決めています。Base が36個のモジュールを include する部分の最後は次のとおりです。

actionpack/lib/action_controller/base.rb（include の最後の部分）

後から include したモジュールほど、ancestors では前に並びます（第5章「include の挿入位置」）。最後に include した ParamsWrapper が最も前で、Instrumentation、Rescue、Callbacks の順に続きます。同じ名前のメソッドは ancestors の前から順に呼ばれ、super で次の定義に進むので、process_action は ParamsWrapper、Instrumentation、Rescue、Callbacks の順に通ります。図 2-6 の2番目から5番目がこの順です（1番目の ActiveRecord::Railties::ControllerRuntime は、ActiveRecord が後から足したモジュールです）。

Rescue のコメントの「wrap as much as possible」は、できるだけ多くの処理を rescue の対象にするという意味です。Rescue の process_action は Callbacks の process_action より先に呼ばれ、その super の中で before_action のメソッドとアクションが実行されます。そのため、アクションの中の例外だけでなく、before_action のメソッド（「CRUD を保つコントローラーの書き方」の節の set_article が呼ぶ Article.find など）の中で起きた例外も、rescue_from で登録した処理の対象になります。

次の図は process_action の連鎖を、外側の process_action が super で1つ内側の process_action を呼ぶ入れ子として描いたものです。太い青の枠が Rescue の process_action の範囲で、before_action のメソッドとアクションはどちらもこの枠の中で実行されます。

process_action の入れ子と rescue_from の範囲Rails 8.1.4.1 の base.rb の include の順をもとにした模式図。橙の枠はモジュールの process_action で、枠の中のものは外側の process_action が呼んだ super の中で実行される。図 2-6 にある ControllerRuntime と ActionController::Rendering の定義は省略した。

## dispatch からアクションの実行まで（dispatch）

ルーティングの Dispatcher は、ArticlesController.dispatch のように、クラスに対してメソッドを呼びます（クラスメソッド）。クラスメソッドの中で new を呼んでコントローラーのインスタンスを作り、そのインスタンスの dispatch（インスタンスメソッド）がアクションを実行します。この節のコードに出てくる send は、メソッドの名前を文字列やシンボルで受け取って、そのメソッドを呼ぶメソッドです（第8章「send と public_send：名前を指定してメソッドを呼ぶ」）。アクションの名前はルートから文字列で届くので、send で呼べます。

send.rb と実行結果（Ruby 4.0.9）

def process(action, ...) の ... は、残りの引数をまとめて受け取り、次のメソッドにそのまま渡す書き方です。alias send_action send は、send に send_action という別の名前を付けます。flash は次の要求まで残しておくメッセージを入れる場所です。redirect_to @article, notice: "作成しました" と書くと、移動先の画面で flash[:notice] として読めます。flash の中身はセッションに保存されます。before_action（「before_action でアクションの前に処理を入れる」の節）を呼ぶのも、この節の process_action の連鎖です。

ルーティングの Dispatcher は、コントローラーのクラスメソッド dispatch を呼びます（第15章）。Dispatcher は、ルートに書いた articles#show から ArticlesController というクラスを求めて、処理を渡すオブジェクトです（第15章「コントローラーへの受け渡し」）。この節では、その後 show メソッドが呼ばれて応答が返るまでを、metal.rb と abstract_controller/base.rb で読みます。確かめるのはコントローラーのインスタンスがいつ作られるか、アクションの名前の文字列からメソッドがどう呼ばれるか、応答がどの形で返るかの3つです。

最初の引用には dispatch が2つあります。上の def self.dispatch がクラスメソッド、下の def dispatch がインスタンスメソッドです。

actionpack/lib/action_controller/metal.rb（331〜337行目、249〜255行目）

def self.dispatch(name, req, res)：name はアクションの名前（"show"）、req は要求を表すオブジェクト、res は応答を表すオブジェクトです。

if middleware_stack.any?：このコントローラーに use で登録したミドルウェアがあるかを調べています。登録していなければ else の側に進みます。

new.dispatch(name, req, res)：new でコントローラーのインスタンスを作り、そのインスタンスの dispatch（下のメソッド）を呼びます。

set_request!(request) と set_response!(response)：要求と応答のオブジェクトを、インスタンス変数の @_request と @_response に入れます。アクションの中で使う request、response、session は、この2つを読みます。

process(name)：アクションを実行します（次の引用で読みます）。

request.commit_flash：flash のうち次の要求に渡す内容を確定します。

to_a：メソッドの最後の式なので、この値が dispatch の戻り値になります。

クラスメソッドは、リクエストごとに new でコントローラーのインスタンスを作ります。インスタンス変数（@article など）がリクエストの間で混ざらないのはこのためです。ある要求の show で代入した @article は、その要求のためのインスタンスが持っていて、次の要求では新しいインスタンスが作られます。コントローラーにも use でミドルウェア（要求と応答の間に処理を挟む部品。第11章「ミドルウェアの形」）を登録でき、その場合はコントローラー専用のスタックを通ります。インスタンスの dispatch は、リクエストと応答を設定し、process でアクションを実行し、flash を確定してから to_a で応答の配列を返します。to_a は response.to_a を呼ぶだけで、ActionDispatch::Response が [status, headers, body] を作ります。

actionpack/lib/abstract_controller/base.rb（145〜155行目、220〜228行目）

上の process は、dispatch が process(name) で呼んだメソッドです。GET /articles/1 の場合、action には "show" が入っています。

@_action_name = action.to_s：アクションの名前を文字列にして保存します。アクションやビューの中の action_name はこの値を返します。

unless action_name = _find_action_name(@_action_name)：= は比較ではなく代入です。_find_action_name の戻り値をローカル変数の action_name に入れ、その値が nil か false なら、次の行の raise を実行します。

raise ActionNotFound.new(…)：呼べるアクションが無いときの例外です。メッセージは The action 'destroy' could not be found for ArticlesController のようになります。

@_response_body = nil：応答の本文がまだ決まっていない状態にします。render や redirect_to を済ませたかどうかの判定（「描画と応答のオブジェクト」の節の performed?）に使われます。

process_action(action_name, ...)：process_action を呼びます。ArticlesController のインスタンスに対して呼ぶので、ancestors で最も前にある定義から始まります。

下の def process_action(...) は AbstractController::Base の定義で、ancestors では最も後ろにあります。send_action(...) を呼ぶだけです。

_find_action_name は、アクション名が action_methods に含まれるかを確かめます。action_methods は、コントローラーの public メソッドから、最初の抽象クラス（abstract! を宣言した ActionController::Base）とそのモジュールの public メソッドを除いたものです。abstract! は、そのクラス自身はアクションを持たないという印を付けるクラスメソッドで、AbstractController::Base、Metal、ActionController::Base が呼んでいます。render や redirect_to は Base とそのモジュールの public メソッドなので、アクションにはなりません。private・protected のメソッドはアクションになりません。一方、ApplicationController に書いた public メソッドは、サブクラスのアクションとして扱われます。見つからなければ AbstractController::ActionNotFound（404）です。

アクションになるメソッドと、ならないメソッド

public のままでも、そのメソッドを指すルートが無ければ要求は届きません。ただしアクションとして扱われる状態なので、同じ名前のルートが足されると、URL から呼べるメソッドになります。Rails ガイドも、アクションにしないメソッドは private か protected にすることを勧めています。レビューでは、コントローラーに足されたアクション以外のメソッドが private の下にあるかを確かめます。

ActionNotFound は、ルートはあるのにメソッドが無いときに起きます。たとえば routes.rb に resources :articles と書くと destroy へのルートも作られるので、コントローラーに destroy を書いていない状態で DELETE /articles/1 を送ると、上のメッセージの例外になります。

process_action は各モジュールが super を呼ぶ形で上書きしており（第5章）、パラメーターの包み直し、計測、例外の捕捉、before_action などのコールバックを順に通った後、AbstractController::Base の定義に届きます。「コントローラーのクラス階層」の節で見たモジュールの名前でいうと、ParamsWrapper（パラメーターの包み直し）、Instrumentation（計測）、Rescue（例外の捕捉）、Callbacks（before_action などのコールバック）の順です。その send_action は send の別名なので、最後は send("show") で show メソッドが呼ばれます。

図 16-6 はここまでの呼び出しを上から順に並べたものです。上の2つが metal.rb の2つの dispatch、3つ目から5つ目が abstract_controller/base.rb の process、process_action、send_action です。6つ目の default_render は「描画と応答のオブジェクト」の節で読みます。7つ目は dispatch の最後の2行です。

図 16-6 dispatch から応答の配列までRails 8.1.4.1 の metal.rb・abstract_controller/base.rb・basic_implicit_render.rb を読んでまとめた図。process_action の連鎖の詳細は図 2-6 を参照。

この呼び出しの順は例外のバックトレース（例外が起きた場所までの、メソッドの呼び出しの履歴）に現れます。アクションの中で例外が起きると、バックトレースには app/controllers/articles_controller.rb の行に続いて、actionpack の metal/basic_implicit_render.rb（send_action）、abstract_controller/base.rb（process_action）、abstract_controller/callbacks.rb、metal/rescue.rb、metal/instrumentation.rb、metal/params_wrapper.rb などの行が並びます。図 16-6 を下から上へたどる順です。development のエラー画面では Framework Trace の欄に表示されます。これらはアクションを呼び出した側のメソッドで、誤りのある場所ではありません。原因を探すときは、app/ で始まる行から読みます。

## params と Strong Parameters（params）

「ルーティングが決めること」（第15章「ルーティングが決めること」）と「render と redirect_to」の節で見たとおり、params には、パスの値（id）、クエリ文字列の値（preview）、フォームから送られた値（article）が入ります。 フォームの値は要求の本文に入って届きます。記事の作成のフォームを curl で送ったとき、要求は次のようになりました。

フォームを送る要求（curl --trace-ascii の出力から、要求の行・Content-Type・本文を抜き出したもの）

本文は 名前=値 を & でつないだ形で、日本語は %E3%83%AB のような記号の並びに置き換えて送ります。Content-Type は本文の形式を表すヘッダーで、application/x-www-form-urlencoded はこのフォームの形式、application/json は JSON の形式です。Rails は Content-Type を見て本文を読み取り、params に入れます。

この節に出てくる一括代入は、Article.new(title: "…", body: "…") のように、ハッシュで複数の属性をまとめてモデルに入れることです。モデルに管理者かどうかを表す admin という属性があるとき、params をそのまま渡すと、利用者がフォームに無い article[admin]=1 を足して送った場合に admin も代入されます。Strong Parameters は、permit や expect で許可したキーだけをモデルに渡せるようにして、これを防ぎます。ステータスコードの 400 は、要求の形が正しくないという意味です。値の型の変換、モデルの検証、その利用者が操作してよいかの確認は、Strong Parameters とは別に行います。

コントローラーの params は、request.parameters を ActionController::Parameters で包んだものです（strong_parameters.rb の 1519〜1529 行目）。ActionController::Parameters は、ハッシュと同じように params[:id] で値を読めるクラスで、モデルに渡してよいと許可されたかどうかの状態も持ちます。request.parameters のほうは、要求から読み取った値を入れたハッシュです。

パスの :id、クエリ文字列、フォームの本文に同じ名前の値があったとき、params にどれが入るかを、request.parameters を作るコードで確かめます。

actionpack/lib/action_dispatch/http/parameters.rb（52〜64行目）

get_header("action_dispatch.request.parameters")：env（Rack が要求の情報を入れて渡すハッシュ。第11章「Rack の取り決め」）から、前に作った結果を読みます。あれば次の行の return でそれを返します。

request_parameters.merge(query_parameters)：request_parameters は本文から読み取った値、query_parameters はクエリ文字列から読み取った値のハッシュです。

rescue EOFError：EOFError は、入力を読んでいる途中でデータが終わったときの Ruby の例外です。本文を最後まで読めなかった場合は、クエリ文字列の値だけを使います。

params.merge!(path_parameters)：path_parameters はルーティングがパスから取り出した値（:id など）と、controller と action の名前です。merge! は新しいハッシュを作らず、params 自身を書き換えます。

set_header(…, params)：結果を env に保存します。

本文のパラメーター（request_parameters）にクエリ文字列のパラメーターを、さらにルーティングのパスパラメーターをマージしています。merge は後のハッシュの値で上書きするので、同じ名前ならパスパラメーターが最も優先されます。結果は env に保存され、2回目からはそれを返します。merge の動きだけを素の Ruby で確かめると、次のようになります。

merge.rb と実行結果（Ruby 4.0.9）

1回目の merge で title は query の値になり、2回目の merge! で path の値になりました。片方にしか無い b と q はそのまま残ります。デモのアプリケーションでも、3か所に同じ title を入れて確かめました。

1行目が送った要求で、パスの :title の位置に from_path、クエリ文字列に title=from_query、本文に title=from_body を入れています。最後の行が、アクションの中で読んだ params です。title はパスの from_path になりました。b は本文だけに、q はクエリ文字列だけにあるので、どちらも入っています。controller と action は、ルーティングが入れたパスパラメーターです（図 16-7）。

図 16-7 params の合成上の実行結果を図にしたもの。

この順序があるので、/articles/1?id=2 のようにクエリ文字列へ id を足して送っても、params[:id] はパスの "1" のままです。フォームの本文に id を足しても同じです。

本文が JSON の場合は、Content-Type に応じて JSON として解析されます。さらに ParamsWrapper が、JSON の値をコントローラー名のキーの下にも複製します。{"name":"json"} を送ると、params には "name" と並んで "probe" => {"name" => "json"} が入りました。送ったのは ProbeController のアクションなので、キーは probe です。フォームの入力欄の名前は article[title] のように article の下に入る形ですが、JSON を送る側は {"title":"…"} のようにキーを付けずに送ることがあります。ParamsWrapper が複製するので、どちらの形でもコントローラーの名前のキーの下から読めます。JSON の API で params.expect(article: [...]) と書けるのはこのためです。

Strong Parameters は、許可していないキーがモデルの一括代入（Article.new(hash) など）に渡るのを防ぐ仕組みです。ActionController::Parameters は、permit や expect を通すまでは「許可されていない」状態で、そのままモデルに渡すと ActiveModel が ActiveModel::ForbiddenAttributesError を投げます。Rails 8.0 で追加された expect は、必須のキーの確認と許可を1回で行います。「render と redirect_to」の節の実行結果で、expect の戻り値の表示の最後に permitted: true とあったのが、許可された状態を表しています。

expect が、書いたキー以外を捨てることと、必須のキーが無いときに例外にすることを、ソースで確かめます。

actionpack/lib/action_controller/metal/strong_parameters.rb（780〜785行目）

params.expect(article: [:title]) を、本文が article[title]=ok&article[admin]=1 の要求で呼んだ場合で、1行ずつ追います。

def expect(*filters)：*filters は引数を配列にまとめて受け取ります。filters は [{article: [:title]}] です。

params = permit_filters(filters)：空の Parameters を新しく作り、filters に書いたキーの値だけを写して、許可済みにして返します。結果は {"article" => {"title" => "ok"}} で、admin は写されません。

keys = filters.flatten.flat_map { |f| f.is_a?(Hash) ? f.keys : f }：filters から、いちばん外側のキーを取り出します。ここでは [:article] です。

values = params.require(keys)：require は、キーの値を取り出すメソッドです。値が無いか空なら ActionController::ParameterMissing を発生させます。配列を渡したので、結果も配列で返ります。

values.size == 1 ? values.first : values：キーが1つなら、配列から取り出した中身を返します。戻り値は {"title" => "ok"} を持つ許可済みの Parameters です。

本文が other=1 の場合は、permit_filters の結果に article が入らないので、require が ParameterMissing を発生させます。この例外は「例外がエラー応答になるまで」の節の表で 400 に対応しています。例外のメッセージは param is missing or the value is empty or invalid: article です。

デモのアプリケーション（production）での結果は次のとおりです。

アクションの中身 | 送った本文 | 結果 |

Article.new(params.expect(article: [:title])) | article[title]=ok&article[admin]=1 | 200。title だけが渡り、admin は捨てられる |

同上 | other=1 | 400（ActionController::ParameterMissing） |

Article.new(params[:article]) | article[title]=x | 500（ActiveModel::ForbiddenAttributesError） |

1行目のとおり、許可していないキーは例外にならず、捨てられるだけです。フォームに入力欄を足したのに、その値だけが保存されないときは、expect（または permit）のキーに足し忘れていないかを最初に確かめます。3行目は expect も permit も通さずに params[:article] をそのままモデルに渡した場合です。article の値が送られていれば、その中身に関係なく 500 になります。

Rails 7.2 との違い

params.expect は Rails 8.0 で追加されたもので、Rails 7.2.4 にはありません。7.2 では params.require(:article).permit(:title) と書きます。require と permit の組み合わせは、article がハッシュでなく文字列だった場合などに 400 ではなく 500 になることがあります。expect のドキュメントは、この組み合わせより安全な書き方として expect を勧めています。

## 描画と応答のオブジェクト（render）

「コントローラーとアクション」の節で見たとおり、render を書かないアクションでは、アクションと同じ名前のテンプレートが使われます。この節ではその仕組みと、テンプレートが無いときの動きを見ます。 要求の Accept ヘッダーは受け取りたいデータの種類を表します。ブラウザーがページを開くときは text/html（HTML）を求め、JavaScript から呼ぶ API では application/json（JSON）を求めることがよくあります。

この節に出てくるステータスコードの 406 は、求められた種類で応答を作れないこと、204 は成功したが本文が無いことを表します。head :no_content は本文を付けずにステータスコードだけを返すメソッドです。

show アクションは @article = Article.find(params[:id]) だけで、render を書いていません。それでも show.html.erb が描画されるのは、ImplicitRender が include している BasicImplicitRender が send_action を上書きしているためです。

actionpack/lib/action_controller/metal/basic_implicit_render.rb（7〜15行目）

send_action は、「dispatch からアクションの実行まで」の節の最後で、アクションのメソッドを呼んでいたメソッドです。

def send_action(method, *args)：method にはアクションの名前（"show"）が入ります。

ret = super：上書きする前の send_action（send の別名）を呼びます。ここで show メソッドが実行され、その戻り値が ret に入ります。

default_render unless performed?：performed? は、render か redirect_to を済ませたかどうかを返すメソッドです（metal.rb では response_body || response.committed?）。済ませていなければ default_render を呼びます。

下の def default_render は BasicImplicitRender の定義で、本文の無い 204 を返します。ImplicitRender にも default_render があり、ancestors では ImplicitRender のほうが前にあるので、Base を継承したコントローラーでは ImplicitRender の定義が呼ばれます。

アクションのメソッドから戻った時点で、まだ応答の本文が決まっていなければ（performed? が偽なら）default_render を呼びます。ActionController::Base では ImplicitRender の default_render が使われ、アクション名のテンプレートがあれば render します。テンプレートが無い場合は、ブラウザーからの通常の GET（HTML を求めるリクエスト）なら ActionController::MissingExactTemplate（406）、それ以外は head :no_content（204）になります（implicit_render.rb の 37〜54 行目）。デモのアプリケーションで、テンプレートの無いアクションに HTML を求めると 406、JSON を求めると 204 が返りました。

ImplicitRender の default_render は、上から順に次の4つの条件を調べます。

条件 | 結果 | 例外のメッセージやログ |

要求の形式に合う、アクション名のテンプレートがある | そのテンプレートを render する | 「コントローラーとアクション」の節の Rendering と Rendered の行 |

要求の形式のテンプレートは無いが、同じアクションのほかの形式のテンプレートはある | ActionController::UnknownFormat（406） | ArticlesController#show is missing a template for this request format and variant. |

テンプレートが1つも無く、ブラウザーでページを開く要求である（GET で、HTML を求めている。X-Requested-With ヘッダーに XMLHttpRequest と書いて送る JavaScript からの要求は除く） | ActionController::MissingExactTemplate（406） | ArticlesController#show is missing a template for request formats: text/html |

テンプレートが1つも無く、上の要求でもない | head :no_content（204） | No template found for ArticlesController#show, rendering head :no_content（ログ） |

2行目は show.html.erb しか無いアクションに JSON を求めたときなどに起きます。メッセージの後ろには、要求が求めた形式（request.formats）が付きます。「missing a template」のメッセージを見たら、app/views のコントローラーの名前のディレクトリに、アクションの名前と要求の形式に合うファイルがあるかを確かめます。

ImplicitRender は、アクションの名前からメソッドを決める method_for_action も上書きしています。アクションのメソッドが無くても、同じ名前のテンプレートがあれば default_render を呼ぶメソッドとして扱うので、ActionNotFound にならず、テンプレートが描画されます。SessionsController の new のような中身が空のアクションで、メソッドを消しても画面が表示されるのはこのためです。

render の結果は response_body= で応答のオブジェクトに入ります。2回 render すると AbstractController::DoubleRenderError です。redirect_to も応答の本文を決めるので、render と redirect_to を両方呼んでも同じ例外になります。head :ok は本文を空にしてステータスだけを決めます。ビューの描画の内部は第27章で扱います。

DoubleRenderError は、条件を付けた redirect_to の後に処理を止め忘れたときによく起きます。「render と redirect_to」の節で見たとおり、redirect_to も render も、アクションのコードの実行を止めないためです。

DoubleRenderError になる書き方と、直した書き方

例外のメッセージは Render and/or redirect were called multiple times in this action. で始まり、redirect_to の後に return を書くようにという説明が続きます。before_action のメソッドが redirect_to して終わった場合は、Rails がアクションを呼ばないので、アクションの中の render と重なってこの例外になることはありません（「before_action でアクションの前に処理を入れる」の節）。

応答のオブジェクト ActionDispatch::Response は、ステータス、ヘッダー（Rack 3 では Rack::Headers。第11章「Rack 3 での変更点」）、本文を持ちます。dispatch の最後の to_a がこれを Rack の配列にし、ミドルウェアを逆にたどって Puma に返ります（第11章）。

## HTML と JSON をリクエストで切り替える（response-formats）

同じ記事を、ブラウザーには HTML で、JavaScript やほかのプログラムには JSON で返したいことがあります。respond_to は同じ操作に対する応答形式を選びます。Rails はルートの拡張子（/articles/42.json）や要求の Accept ヘッダーなどから形式を決めます。Content-Type は要求本文をどう読み取るかを表すヘッダーで、応答としてほしい形式を伝える Accept と役割が異なります。

ArticlesController の show の例

respond_to do |format| … end：ブロックの中に、このアクションが返せる形式を並べます。Rails は要求が求めた形式に合う行だけを実行します。

format.html：ブロックを付けていないので、HTML を求められたときは render を書かない場合と同じ動きになり、show.html.erb が描画されます。

format.json { render json: … }：JSON を求められたときは、このブロックを実行します。render json: は、渡した値を JSON の文字列にして本文に入れます。

@article.as_json(only: %i[id title])：記事の属性のうち id と title だけを持つハッシュを作ります。%i[id title] は [:id, :title] と同じです。

HTML のときは既定のテンプレートを描画し、JSON では返す属性を絞っています。render json: @article と書くと、記事のすべての列が JSON に入るので、外に出してよい属性だけを only で指定しています。JSON を求めるには、/articles/1.json のように拡張子を付けるか、curl -H "Accept: application/json" のように Accept ヘッダーを付けて送ります。

どの形式でもアクセス条件を先に確認します。ログインの確認のような、その要求を受け付けてよいかの確認は、format.html や format.json のブロックの中に形式ごとに書かず、before_action や respond_to より前の行に置きます。片方の形式にだけ確認を書き忘れることを防げます。

要求に合う形式をアクションが提供しないときは ActionController::UnknownFormat になり、既定の例外処理では 406 が返ります。上の show に /articles/1.xml を送った場合がこれにあたります。

## 例外がエラー応答になるまで（exceptions）

例外は、処理を続けられない誤りが起きたことを表す Ruby のオブジェクトです。raise で例外を発生させると、その後のコードは実行されず、begin の中なら、例外の種類が合う rescue に移ります。rescue が無ければ、呼び出し元のメソッドへ順にさかのぼります。

rescue.rb と実行結果（Ruby 4.0.9）

Rails のコントローラーでは例外の種類ごとの処理を rescue_from で登録できます。デモのアプリケーションの ProbeController は、記事が見つからないときに Article.find が発生させる ActiveRecord::RecordNotFound を、not_found メソッドで処理しています。

app/controllers/probe_controller.rb（一部）

rescue_from で処理しない例外は、コントローラーの外のミドルウェアまで伝わり、エラーの画面になります。development では誤りの場所を示す詳しい画面、production では public/404.html や public/500.html のような、前もって用意したページが返ります。ステータスコードの 404 は見つからない、400 は要求の形が正しくない、422 は送られた内容を処理できない、500 はサーバーの中で誤りが起きたことを表します。

production で利用者に 404 や 500 のページが表示されたとき、そのページを誰が、どのステータスコードで返したのかを、この節で追います。アクションの中で起きた例外は、まず process_action の連鎖にある ActionController::Rescue で捕捉されます。rescue_from で登録した処理がどこで呼ばれ、登録が無い例外がどうなるかを、次のコードで確かめます。

actionpack/lib/action_controller/metal/rescue.rb（35〜40行目）

def process_action(*)：process_action の連鎖の1つです。(*) は引数を名前を付けずに受け取る書き方で、super にそのまま渡ります。

super：連鎖の次の定義を呼びます。この先で before_action のメソッドとアクションが実行されます。

rescue Exception => exception：def の中に begin を書かずに rescue を書くと、メソッド全体が対象になります。Exception は Ruby のすべての例外の親クラスなので、super の中で起きたどの例外もここに来ます。

request.env["action_dispatch.show_detailed_exceptions"] ||= show_detailed_exceptions?：詳しいエラーページを出すかどうかの値を env に入れます。||= は左の値が nil か false のときだけ代入します。

rescue_with_handler(exception) || raise：rescue_with_handler が真の値を返せば、|| の右は実行されず、例外はここで終わります。nil を返したときだけ、右の raise が実行されます。引数の無い raise は、いま rescue している例外をもう一度発生させます。

rescue_with_handler は ActiveSupport::Rescuable のメソッドで、rescue_from で登録した例外処理用のメソッドやブロック（ハンドラ）を探して呼びます。見つからなければ raise で例外を投げ直します。最後の行の動きを、ハンドラの登録を1つだけにした素の Ruby で確かめます。

handler_or_raise.rb と実行結果（Ruby 4.0.9）

KeyError は handle が処理して true を返したので、process_action の外には出ませんでした。ArgumentError は handle が nil を返したので raise で発生し直し、外側の rescue に届きました。Rails では、この外側にあたるのがミドルウェアです。

投げ直された例外はコントローラーの外に出て、ミドルウェアをさかのぼります。ミドルウェアは外側のものが内側のものの call を呼ぶ形で重なっているので（第11章「ミドルウェアの形」）、コントローラーから出た例外は、内側のミドルウェアの call から外側のミドルウェアの call へ順に伝わります。第11章のスタックでは、DebugExceptions がログに出力し、config.consider_all_requests_local が true（development の既定）なら詳細なエラーページを返します。そうでなければ外側の ShowExceptions に届きます。ShowExceptions の call が、production のエラーページを返す場所です。

actionpack/lib/action_dispatch/middleware/show_exceptions.rb（31〜45行目、48〜56行目）

上の call がミドルウェアとして呼ばれるメソッド、下の render_exception が call から呼ばれるメソッドです。GET /articles/999999 で ActiveRecord::RecordNotFound が起きた場合で読みます。

@app.call(env)：@app は1つ内側のミドルウェアです。この呼び出しの中で、残りのミドルウェア、ルーティング、コントローラーが実行されます。例外が起きなければ、その応答がそのまま call の戻り値になります。

rescue Exception => exception：内側のどこでも rescue されなかった例外が、ここに届きます。

wrapper = ExceptionWrapper.new(backtrace_cleaner, exception)：例外を ExceptionWrapper のオブジェクトで包みます。wrapper の status_code を呼ぶと、この例外に対応するステータスコードが返ります。

request.set_header "action_dispatch.exception", …：例外を env に入れます。後で呼ばれる exceptions_app は、ここから例外を読めます。

if wrapper.show?(request)：例外をエラー応答にするかどうかを、config.action_dispatch.show_exceptions の設定で決めます（この節の最後の補足）。しない場合は raise exception で外側へ投げ直します。

status = wrapper.status_code：ステータスコードを求めます。RecordNotFound なら 404 です。

request.path_info = "/#{status}" と request.request_method = "GET"：要求のパスを /404 に、メソッドを GET に書き換えます。元のパスとメソッドは、その前の2行で env に残しています。

response = @exceptions_app.call(request.env)：書き換えた要求で exceptions_app を呼びます。exceptions_app は、GET /404 を受け取ったアプリケーションとして応答を作ります。

最後の行：exceptions_app が X-Cascade ヘッダーに pass と書いた応答を返したときは、本文が空でそのステータスコードの応答を返します。それ以外は、exceptions_app の応答をそのまま返します。

ExceptionWrapper は、例外のクラス名から rescue_responses の表でステータスを決めます。表に無い例外は 500 です。ActiveRecord の Railtie（gem が Rails の起動時の設定を登録するためのクラス。第13章「Railtie・Engine・Application」）は ActiveRecord::RecordNotFound を 404 として追加しています。ShowExceptions は、パスを /404 のように書き換えて exceptions_app を呼びます。既定の exceptions_app は PublicExceptions で、public/404.html のようなファイルを返します。config.exceptions_app = routes とすると、エラーページを通常のルートとコントローラーで作れます。パスが /404 に書き換わっているので、routes.rb に /404 や /500 のルートを書けば、そのアクションがエラーページを作ります。

図 16-8 は例外が通る順を上から下へ並べたものです。左の列を上から順に見ます。Rescue と DebugExceptions の箱から右へ出る矢印は、その段階で応答が決まる場合です。右下の枠は ShowExceptions がステータスコードを決めるときに使う rescue_responses の一部です。

図 16-8 例外の行き先Rails 8.1.4.1 の rescue.rb・debug_exceptions.rb・show_exceptions.rb・exception_wrapper.rb を読んでまとめた図。

デモのアプリケーションを production で動かしたときの結果をまとめます。

リクエスト | 起きたこと | 応答 |

GET /articles/999999 | RecordNotFound（rescue_from なし） | 404、public/404.html |

GET /probe/find_rescued | RecordNotFound を rescue_from で処理 | 404、ハンドラが返した文字列 |

GET /nope | ルートが無い（RoutingError） | 404、public/404.html |

GET /probe/boom | RuntimeError | 500、public/500.html |

GET /probe/double | DoubleRenderError | 500、public/500.html |

1行目と2行目は同じ RecordNotFound ですが、応答を作った場所が違います。1行目は rescue_from の登録が無いので、例外が ShowExceptions まで届き、public/404.html が返りました。2行目は Rescue の process_action の中でハンドラが応答を作ったので、例外はミドルウェアまで届いていません。4行目と5行目は rescue_responses の表に無い例外なので 500 です。

production の画面には public の HTML が出るだけで、例外の内容は表示されません。利用者から「エラーの画面が出た」と報告されたときは、ログからその要求を探し、DebugExceptions が出力した例外のクラス名とメッセージを読みます。クラス名が分かれば、この表と rescue_responses から、404 のように利用者の操作で起きる応答なのか、500 のようにコードの修正が必要な誤りなのかを区別できます。

補足

config.action_dispatch.show_exceptions は、:all（既定。すべての例外をエラー応答にする）、:rescuable（rescue_responses にある例外だけ）、:none（すべて投げ直す）を取ります（exception_wrapper.rb の 185〜198 行目）。テスト環境の既定は :rescuable （生成される config/environments/test.rb に書かれている）で、500 になるはずの例外はテストの中で例外として見えます。

## Cookie とセッション（cookies-session）

「Cookie とセッションでログインを覚える」の節で、セッションの中身が暗号化されて _demo_session という Cookie に入ることを見ました。この節ではその Cookie をどこで読み書きし、どう守るかを見ます。署名は値と秘密の鍵から計算した文字列を値に付けたものです。鍵を知らない人が値を書き換えると署名と合わなくなるので、書き換えを見つけられます。暗号化は、鍵を知らない人が中身を読めないように値を変換することです。

この節に出てくる secret_key_base は、アプリケーションごとの秘密の文字列で、署名と暗号化の鍵はこれから作られます（第33章「secret_key_base と credentials」）。ソルトは同じ secret_key_base から用途ごとに違う鍵を作るために混ぜる文字列、AES-256-GCM は暗号化の方式の名前です。

セッションのほかに、コントローラーの cookies で、Cookie を1つずつ読み書きすることもできます。表示の設定のような、ログインとは関係の無い小さな値を覚えるときに使います。

アクションの中での cookies の使い方

cookies[:theme] = … と書いた値が、いつ応答の set-cookie ヘッダーになるかを見ます。 Cookie の読み書きは、ミドルウェアの ActionDispatch::Cookies と、リクエストに付く cookie jar が分担します。cookie jar は1つの要求で読み書きする Cookie をまとめて持つオブジェクトです。コントローラーの cookies は、最初に使われたときに作られる cookie jar で、書き込んだ値は jar に記録されるだけです。アクションが終わって応答がミドルウェアに戻ってきたとき、Cookies が jar の内容を set-cookie ヘッダーに書き出します。

actionpack/lib/action_dispatch/middleware/cookies.rb（721〜734行目）

response = @app.call(env)：先に内側のミドルウェアとコントローラーを実行し、応答を受け取ります。アクションの中の cookies[:theme] = "dark" は、この呼び出しの中で実行されます。

if request.have_cookie_jar?：この要求の処理の中で cookie jar が作られたかを調べます。作られていなければ、応答をそのまま返します。

unless cookie_jar.committed?：jar の内容をまだ書き出していないことを確かめます。

response = Rack::Response[*response]：内側から返った [status, headers, body] の配列を、ヘッダーを足しやすい Rack::Response のオブジェクトに変えます。*response は、配列の3つの要素を3つの引数として渡す書き方です。

cookie_jar.write(response)：jar に記録された書き込みと削除を、応答の set-cookie ヘッダーに書きます。

response.to_a：応答を配列に戻して、外側のミドルウェアに返します。

cookies.signed は値に署名を付けて改ざんを検出し、cookies.encrypted はさらに暗号化して中身を読めなくします。鍵は secret_key_base から用途ごとのソルトで導出され、暗号化の既定は AES-256-GCM です。secret_key_base が変わると、既存の Cookie はすべて読めなくなります。セッションの Cookie も読めなくなるので、ログインしていた利用者は全員、ログインしていない状態に戻ります。Rails ガイドも、CookieStore を使っているときに secret_key_base を変えると、既存のセッションがすべて無効になると説明しています。本番の secret_key_base を作り直す作業は、この影響を確かめてから進めます。

セッションの既定の保存先 ActionDispatch::Session::CookieStore は、セッションの中身全体を cookies.signed_or_encrypted（新しいアプリケーションでは暗号化される jar）に保存します（session/cookie_store.rb の 121〜122 行目）。サーバー側には何も保存しないので、Puma のプロセスやサーバーが複数あっても、どのプロセスでも同じセッションを読めます。本番では、Rails を動かすプログラム（プロセス）を複数起動しておき、要求ごとにそのうちの1つが処理する構成がよく使われます（第39章「クラスタモードの構成」）。セッションをプロセスのメモリーに持つ方式では、ログインを処理したプロセスと次の要求を処理するプロセスが違うと、セッションを読めません。Cookie に入れる方式では、どのプロセスも同じ secret_key_base で復号するので、この問題が起きません。

次の図はログインの要求1をプロセス A が、次の要求2をプロセス B が処理した場合を、2つの方式で比べたものです。左がセッションをプロセスのメモリーに持つ方式、右が Cookie に入れる方式です。

セッションをメモリーに持つ方式と Cookie に入れる方式本文の説明をもとにした模式図。左の方式の応答と、右の方式で要求2に返る応答は省略した。

デモのアプリケーションで session[:user_id] = 42 と flash[:notice] を設定すると、production では次のヘッダーが返りました（値の大部分は省略）。

Cookie の値は410バイトでした。secure（https の接続でだけ Cookie を送らせる属性）は config.force_ssl（http の要求を https へ移すなどして、https だけで通信させる設定）が有効なため、ミドルウェアを組み立てるときにセッションのオプションへ追加されたものです（default_middleware_stack.rb の 76〜81 行目）。development では secure が付きませんでした。

Cookie は1つあたり 4096 バイトまでで、超えると ActionDispatch::Cookies::CookieOverflow になります（cookies.rb の 213〜216 行目）。Rails ガイドも、CookieStore に保存できるのは 4 kB 程度なので大きなデータやモデルのオブジェクトを入れないように説明しています。デモのアプリケーションでセッションに 5000 文字を入れると、暗号化と符号化の後で 9137 バイトになり、この例外で 500 になりました。符号化は暗号化した結果を、Cookie の値に使える文字だけの文字列に直すことです。暗号化と符号化で元の値より大きくなるので、入れた値が 4096 バイトより小さくても上限を超えることがあります。flash は、セッションの中の "flash" というキーに保存され、dispatch の request.commit_flash で次のリクエストに渡す内容が確定します。

セッションに入れるのは、session[:author_id] = author.id のような id や短い文字列にします。session[:author] = author のようにモデルのオブジェクトを入れたり、検索結果の配列や長い文章を入れたりすると、この上限に近づきます。flash もセッションの中に入るので、flash に長いメッセージを入れた場合も同じです。CookieOverflow のログを見たら、その要求でセッションと flash に何を入れたかを確かめます。

補足

CSRF 対策（protect_from_forgery）と、Cookie を使った認証の注意点は第33章で扱います。ロードバランサーの後ろで secure 属性やリダイレクト先のスキームが正しく決まるための設定は第41章で扱います。

## まとめ（summary）

アクションは params で要求の値を受け取り、モデルでデータを読み書きし、インスタンス変数に入れた値をビューに渡します。render を書かなければ、アクションと同じ名前のテンプレートで HTML を作ります。

render は同じ要求の中でテンプレートから応答を作り、redirect_to は location ヘッダーと 302 を返してブラウザーに次の GET を送らせます。保存に成功したら redirect_to、失敗したら render と 422 を使います。

Cookie はサーバーが set-cookie で渡し、ブラウザーが次からの要求の cookie で送り返す値です。session はこれを使って要求をまたいで値を覚え、ログインした著者の id などを入れます。ログインの後は reset_session でセッションを作り直します。

before_action はアクションの前にメソッドを呼びます。その中で render か redirect_to を呼ぶと、アクションは呼ばれません。

AbstractController::Base がアクションの呼び出しを、Metal がリクエストと応答を、Base が36個のモジュールで実用の機能を担当します。

dispatch はリクエストごとにインスタンスを作り、process → process_action の連鎖 → send_action でアクションを呼び、to_a で Rack の配列を返します。

params は本文、クエリ文字列、パスパラメーターの順に上書きで合成されます。許可していないパラメーターをモデルに渡すと ForbiddenAttributesError になります。

render を書かないアクションは、テンプレートがあれば描画し、無ければ 406 か 204 になります。

例外は rescue_from で処理されなければミドルウェアに伝わり、ShowExceptions が rescue_responses でステータスを決めて public の HTML を返します。

Cookie は Cookies ミドルウェアが応答の時点で書き出し、セッションは既定で暗号化された Cookie に保存されます。上限は 4096 バイトです。
