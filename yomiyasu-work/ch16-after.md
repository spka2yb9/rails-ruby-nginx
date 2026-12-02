# ビューの描画とアセット

記事のタイトルが HTML のどこに入るかを、小さな ERB テンプレートで確かめます。テンプレートの選び方、フォームの入力が保存されるまでの流れ、CSS や画像が別の要求で届く仕組みも追います。

- 記事1件の表示を、レイアウト・テンプレート・パーシャルの各ファイルに対応付けられる

- テンプレートが見つからないときに、要求の形式と探索先を確認できる

- フォームの入力名からコントローラーが受け取る値を読み取り、保存に失敗した画面を描画できる

- HTML に値を安全に表示する方法と、そこから参照する CSS や画像の配信経路を説明できる

## HTML と ERB のテンプレート（html-erb）

Web のページは HTML という書き方の文字の並びでできています。HTML では文章の各部分をタグ（tag）ではさんで、その部分の役割を表します。タグは < と > で名前を囲んだもので、<h1>記事の一覧</h1> なら「記事の一覧」が大見出しになります。開始タグ（<h1>）から終了タグ（</h1>）までのひとまとまりを要素と呼びます。h1 は大見出し、p は段落、ul は箇条書きの全体、li はその1項目です。

<li id="article_1"> の id="article_1" のように、開始タグの中に書く「名前="値"」を属性と呼びます。ブラウザーは受け取った HTML を読み、見出しを大きな文字で表示するなどして画面を描きます。

記事のページの HTML は、記事ごとに見出しや本文が違います。記事が1万件あっても、HTML のファイルを1万個用意するわけではありません。Rails は要求を受けるたびに、HTML の型に記事の値を埋め込んで HTML を作ります。この型をテンプレート（template）と呼び、app/views の下に置きます。記事の show アクションのテンプレートなら app/views/articles/show.html.erb のように、コントローラーの名前のディレクトリに、アクションの名前のファイルを置きます。拡張子の .erb は ERB という書き方で Ruby のコードを埋め込んだファイルであることを表します。

ERB の3種類のタグを使ったテンプレートを、デモのアプリケーションに置きました。

app/views/basics16/erb_demo.html.erb（デモ）

bin/rails runner（アプリケーションを読み込んだ状態で Ruby のコードを実行するコマンド）で記事を1件読み込んで @article に入れ、このテンプレートを描画しました。published は記事が公開済みかどうかを表す列で、id が 1 の記事は true、3 の記事は false です。

bin/rails runner で描画した結果（Rails 8.1.4.1。開発環境でファイル名の注釈を付ける設定は外しています）

<%= 式 %> は式を評価した結果を文字列にして、その位置に出力します。@article.title は「変更後のタイトル」に、@article.comments_count は 8 になりました。

<% コード %> は Ruby のコードを実行するだけで、何も出力しません。if で出力する部分を選んだり、each で繰り返したりするときに使います。published が true の記事では「公開中の記事です」だけが、false の記事では「下書きです」だけが出力され、each の中の li は配列の要素の数（2回）だけ出力されました。<% %> だけを書いた行は、行ごと出力から消えています。

<%# %> はコメントで、何も出力せず、中のコードも実行しません。

<%= "<b>太字</b>" %> は太字にならず、&lt;b&gt;太字&lt;/b&gt; と出力されました。HTML で特別な意味を持つ < と > を、&lt; と &gt; という書き方に置き換えたためです。ブラウザーはこれを「<」「>」という文字として表示します。この置き換えをエスケープ（escape）と呼び、利用者が入力した文字列にタグが含まれていても、タグとして働かないようにします。仕組みは「自動エスケープと SafeBuffer」の節で扱います。

ここでは @article を runner で入れましたが、実際の要求では、コントローラーのアクションが入れます。デモの ArticlesController の show アクションは、@article = Article.find(params[:id]) の1行だけです。アクションが終わると、Rails は render を書かなくても articles/show.html.erb を描画します（第16章「コントローラーとアクション」）。アクションの中で @ で始まる変数（インスタンス変数）に入れた値は、テンプレートの中でも同じ名前で使えます。ブラウザーが受け取るのは描画した後の HTML で、ERB のタグや Ruby のコードは送られません。

## レイアウトとパーシャルの書き方（layout-basics）

どのページにも共通する部分（<html> や <head>、CSS と JavaScript を読み込むタグなど）を、アクションごとのテンプレートに毎回書くと、変更するときにすべてのファイルを直すことになります。Rails では共通の外枠をレイアウト（layout）のファイル app/views/layouts/application.html.erb に書き、アクションのテンプレートにはページごとの部分だけを書きます。レイアウトの <%= yield %> の位置に、アクションのテンプレートを描画した結果が入ります。

app/views/layouts/application.html.erb（デモ。rails new が作ったもの、一部を省略）

content_for(:title) は、アクションのテンプレートの中で <% content_for :title, "記事の一覧" %> のように入れておいた値を取り出します。何も入れていなければ nil なので、|| "Demo" により「Demo」になります。stylesheet_link_tag などはヘルパー（helper）と呼ぶメソッドで、テンプレートの中から呼んで HTML のタグや URL を作ります。Rails が用意したヘルパーのほかに、app/helpers のファイルに自分で書くこともできます。

パーシャル（partial）はテンプレートの一部を別のファイルに分けたものです。同じ HTML を複数の画面で使うときや、繰り返し出力する1件分の HTML を分けて書きたいときに使います。ファイル名を _ で始め、render で呼び出します。記事の一覧のページでは記事1件分の HTML をパーシャル _article.html.erb に書き、index.html.erb から記事の数だけ描画しています。

ArticlesController#index と、そのテンプレート（デモ）

render @articles は、@articles の記事を1件ずつ article というローカル変数に入れて _article.html.erb を描画し、結果をつなげます。article_counter は0から数えた順番、dom_id(article) は "article_1" のような id を作るヘルパーです。次のコードは curl で GET /articles を要求したときの応答の HTML です。開発環境では、どのファイルが出力した部分かを示すコメント（<!-- BEGIN … --> と <!-- END … -->）が入ります。

curl http://127.0.0.1:3300/articles の出力（head の中を省略）

レイアウトの出力の中に index.html.erb の出力が入り、その <ul> の中にパーシャルの出力が3回入っています（図 27-1）。サーバーのログにも、レイアウトとテンプレートとパーシャルを描画したことが出ます。

docker logs rbdemo-dev（開発環境のログ。SQL の行は一部を省略）

Rendered collection の行が、パーシャルを3回描画したことを示しています。パーシャルには名前を付けてローカル変数を渡すこともできます。<%= render "form", article: @article %> と書くと、_form.html.erb の中で article という名前で使えます（「フォームから保存まで」の節の例）。

図 27-1 レイアウト・テンプレート・パーシャルの組み合わせデモのアプリケーションの GET /articles の応答（開発環境の注釈のコメント）をもとにした模式図。

## CSS・JavaScript・画像を取りに来る要求（asset-requests）

HTML で決めるのは、ページの内容と構造です。文字の色や配置などの見た目は CSS、クリックしたときの動きなどは JavaScript という別のファイルに書きます。CSS・JavaScript・画像のように、HTML から参照して読み込むファイルを、Rails ではアセット（assets）と呼びます。前の節の応答の <head> には次のタグがありました。

GET /articles の応答の head（一部を省略）

stylesheet_link_tag :app が CSS のファイルを指す <link rel="stylesheet"> を、javascript_importmap_tags が JavaScript のファイルを読み込むタグをまとめて出力しています。アイコンの <link rel="icon"> はレイアウトに直接書いたタグです。ブラウザーは HTML を読んでこれらのタグを見つけると、指している URL に、HTML とは別の要求を送ってファイルを取得します。Chrome で /articles を開き、ブラウザーが送った要求を記録しました。

Chrome で /articles を開いたときの要求（Playwright で記録した出力の抜粋）

1つのページを表示するのに、HTML が1つ、CSS が1つ、JavaScript が7つ、アイコンの画像が2つで、合わせて11の要求が送られました（図 27-2）。テンプレートから作られるのは最初の HTML だけです。/assets/ で始まる URL は、app/assets/stylesheets や app/javascript などに置いたファイルを Rails がそのまま返したもので、/icon.png は public ディレクトリのファイルです。ファイル名の -8b441ae0 のような部分は、ファイルの内容から計算した値（ダイジェスト）です。

同じブラウザーで新しいタブを開き、もう一度 /articles を開きました。

2回目に開いたとき（Chrome の記録。fromDiskCache は、ブラウザーのキャッシュから読んだかどうか。一部を省略）

2回目にサーバーへ送られたのは HTML の要求だけで、CSS・JavaScript・画像は、ブラウザーが1回目に保存しておいたものが使われました。このように、取得したものを保存しておいて再び使うことをキャッシュ（cache）と呼びます。ファイルの内容を変えるとダイジェストも変わって URL が変わるので、ブラウザーは新しい URL のファイルを取りに来ます。この仕組みと本番環境での配信の方法は「アセットの配信」の節で扱います。

ここまでで、1つの画面は、Rails がテンプレートから HTML を作る処理と、ブラウザーがその HTML に書かれたファイルを取りに来る処理からできていることを見ました。次の節からは、Rails がテンプレートから HTML を作る処理を詳しく追います。アクションが終わってから、Rails がどのテンプレートを選び、ERB をどのように実行して HTML の文字列を作るのかを、Rails のソースコードとともに確かめます。

図 27-2 1つの画面を表示するときの要求Chrome（Playwright）で記録したデモのアプリケーションの要求をもとにした模式図。

## render から出力まで（flow）

「HTML と ERB のテンプレート」の節では、コントローラーのアクションで @article に入れた記事を、テンプレートの中で同じ名前で使いました。@ で始まる変数（インスタンス変数）は、本来はそのオブジェクトの中でしか使えません。 テンプレートを実行するのはコントローラーとは別のオブジェクト（この章ではビューのインスタンスと呼びます）なので、Rails は描画のたびに、コントローラーのインスタンス変数の名前と値を集め、ビューのインスタンスに同じ名前で設定し直します。

このコピーにはインスタンス変数を名前で扱う Ruby のメソッドを使います。instance_variables は名前の一覧を返し、instance_variable_get は名前を指定して値を読み、instance_variable_set は名前を指定して値を設定します。

インスタンス変数を名前で読み書きする（Ruby 4.0.9 で実行）

この節で読む render_to_body・view_context・view_assigns は、Rails がこのコピーと描画を行うメソッドです。どれも Rails の内部のメソッドで、アプリケーションのコードから直接呼ぶことはありません。

第16章「描画と応答のオブジェクト」で見たとおり、アクションが render を呼ばなければ、アクション名と同じテンプレートが暗黙に描画されます。描画の本体は ActionView::Rendering の render_to_body です。 次のコードでは、render_to_body から _render_template に進み、view_context でビューのインスタンスを作るところを確かめます。

actionview/lib/action_view/rendering.rb（109〜111行目、119〜137行目）

view_context は、描画のたびにビューのクラスのインスタンスを新しく作ります。テンプレートの中の self はこのインスタンスで、コントローラーとは別のオブジェクトです。コントローラーで代入した @article がテンプレートで使えるのは、view_assigns がコントローラーのインスタンス変数を集めて Hash にし、ビューの assign が同じ名前のインスタンス変数として設定し直すからです。

actionpack/lib/abstract_controller/rendering.rb（58〜68行目）・actionview/lib/action_view/base.rb（228〜231行目）

コピーされるのは値への参照なので、ビューで @article.title = ... とするとコントローラー側の同じオブジェクトが変わります。逆に、ビューで新しく @x = 1 と代入しても、コントローラーのインスタンス変数は増えません。

次の図は記事のページを描画するときに、コントローラーとビューのインスタンスが持つインスタンス変数を左右に並べたものです。左の @article から右の @article へ、view_assigns と assign が値をコピーします。破線の矢印をたどると、どちらの @article も下の1つの Article のオブジェクトを指しています。

コントローラーからビューへのインスタンス変数のコピー上の view_assigns と assign のコードをもとにした模式図。実線の矢印はコピーの処理、破線の矢印はオブジェクトへの参照を表す。@_action_name のように _protected_ivars に入っている名前はコピーしない。

ビューのインスタンスができた後は、TemplateRenderer がテンプレートを決め、レイアウトと一緒に描画します（図 27-3）。TemplateRenderer は、テンプレートを1つ選んで描画する処理を受け持つ Rails のクラスです。次のコードでは、テンプレートを決める render と、テンプレートとレイアウトを描く順番を決める render_with_layout を読みます。

actionview/lib/action_view/renderer/template_renderer.rb（5〜11行目、58〜84行目から抜粋）

記事のページなら、determine_template で記事用のテンプレートを決めます。render_with_layout の中の yield(layout) は、このメソッドに渡されたブロックを実行する式で、ここでテンプレートが描画されます。 レイアウトを使う場合は、テンプレートで作った本文を view.view_flow.set(:layout, …) で保存します。view_flow は、描画の途中でできた HTML を名前ごとに入れておくオブジェクトです。 続く layout.render が共通のレイアウトを描きます。レイアウトのテンプレートに書いた <%= yield %> の位置には、保存した本文が入ります。

図 27-3 render から出力までRails 8.1.4.1 の rendering.rb・template_renderer.rb・template.rb・base.rb を読んでまとめた模式図。

図 27-4 では図 27-3 の流れを5つの段階に分け、/articles を1回目に要求したときと2回目に要求したときを切り替えて順に確かめられます。2回目の要求ではテンプレートのメソッドが定義済みなので、コンパイルの段階はありません。探索とコンパイルの詳しい仕組みは、次の2つの節で扱います。

要求

1回目の GET /articles2回目の GET /articles

render を呼ぶ

テンプレートを探す

コンパイルする

実行する

レイアウトに入れる

index アクションは render を呼ばないので、アクションの後で暗黙の render が呼ばれ、render_to_body に進みます。view_context が ActionView::Base を継承したクラスのインスタンスを作り、view_assigns と assign で @articles をコピーします。

前の段階1 / 5次の段階

図 27-4 render から出力までの段階（段階送り）GET /articles の描画を、Rails 8.1.4.1 の rendering.rb・template_renderer.rb・template.rb・base.rb と、「ERB が Ruby のメソッドになるまで」の節のイベントの記録をもとに5つの段階に分けた概念モデルです。実際の処理は入れ子になっていて、レイアウトのファイルはテンプレートを実行する前に探し、パーシャルの探索とコンパイルはテンプレートの実行の途中で行います。

## テンプレートの探索（lookup）

同じ show アクションでも、/articles/1 には HTML を、/articles/1.json には JSON を返したい場合があります。 ブラウザーなどのクライアントは要求の Accept ヘッダーで受け取りたい形式を伝えます（第11章「HTTP の要求と応答」）。 Rails は要求の形式（format）・言語（locale）・派生（variant。スマートフォン用など、同じ形式の別の版）を条件にして、テンプレートのファイルを選びます。 ファイル名の show.html+phone.erb は、アクションが show、形式が html、派生が phone、ERB で処理するファイル、という情報を名前に含めています。

ファイル名をこれらの部分に分けるために、Rails は正規表現を使います。正規表現は文字列の形を表す書き方で、(?<名前>…) で囲んだ部分は、合った文字列から名前で取り出せます。 この節で読む正規表現を簡単にした例です。

名前付きの部分で文字列を分ける（Ruby 4.0.9 で実行）

\A は文字列の先頭、\z は末尾、.*? は任意の文字の並び、(?:…)? は省略できる部分を表します。 ファイルを置いたのにテンプレートが見つからないときは、ファイル名のどの部分が探索の条件と合っていないかを確かめます。

テンプレートを探すのは ActionView::LookupContext（LookupContext） です。探すときには名前（show）と接頭辞（articles、application）を使います。接頭辞はビューを置くディレクトリ（app/views など）の下で探すディレクトリの名前です。articles は ArticlesController に、application は親クラスの ApplicationController に対応します。 LookupContext はこのほかに、次の4つの条件（details）を持っています。デモのアプリケーションで既定値を表示しました。

handlers は、テンプレートを Ruby のコードに変換する方法の一覧で、ファイルの拡張子（.erb なら erb）で選ばれます。 リクエストを処理するときは、formats は Accept ヘッダーや URL の拡張子（.json）から、locale は I18n.locale から、variants はコントローラーで設定した request.variant から決まります。ファイル名は、次の正規表現で各部分に分解されます。名前付きの部分 prefix・partial・action・locale・format・variant・handler が、ファイル名のどこに当たるかを読みます。

actionview/lib/action_view/template/resolver.rb（22〜33行目）

デモで articles/show のテンプレートを3つ置き、条件を変えて find_all で探しました。show.html+phone.erb は派生 phone 用、show.text.erb はテキスト形式用です。

派生を指定すると、派生付きのファイルが先に、派生の無いファイルが後に並びます。先頭のファイルが使われるので、派生用のファイルが無いアクションでは通常のファイルが使われます。リクエストでも確かめました（コントローラーで params[:phone] があれば request.variant = :phone を設定）。

最後の GET /articles/1.json は、JSON 用のテンプレートが無いので、暗黙の描画で 406（求められた形式で応答を返せないことを表すステータスコード）になりました。第16章「描画と応答のオブジェクト」で見たのは、どの形式のテンプレートも無い場合（HTML を求めれば 406、それ以外は 204）でした。今回は show.html.erb のように別の形式のテンプレートがあります。この場合、implicit_render.rb は ActionController::UnknownFormat という例外を投げ、これが 406 になります。

アクションの中で render を明示的に呼んだ場合は、ActionView::MissingTemplate という例外になります。そのメッセージには、探した条件と場所が出ます。

Missing template の後には探した名前（articles/show と application/show）と条件が出ます。Searched in には探したディレクトリが並び、アプリケーションの app/views のほかに、ビューを提供する gem のディレクトリも出ます。テンプレートが見つからないときは、このメッセージの formats と Searched in を見れば、どの条件でどこを探したかがわかります。

図 27-5 ファイル名と探索の条件Rails 8.1.4.1 のデモアプリケーションでの実測（find_all の結果）。

## ERB が Ruby のメソッドになるまで（compile）

「HTML と ERB のテンプレート」の節の出力は、テンプレートの HTML の部分をそのまま並べ、<%= %> の位置に式の結果を入れたものでした。 Rails はこれを描画のたびにテンプレートの文字を読み直して行うのではなく、最初の描画のときに、テンプレートを「HTML の文字列を足す」「式の結果を足す」を順に行う Ruby のメソッドに変換しておきます。 この変換をコンパイルと呼びます。

Ruby では文字列に書いたコードから、実行中にメソッドを定義できます。module_eval は渡した文字列を Ruby のコードとしてそのクラスの中で実行するメソッドです。

文字列からメソッドを定義する（Ruby 4.0.9 で実行）

この節では ERB から作ったコードの文字列を、Rails が同じ方法でメソッドにするところを確かめます。 定義したメソッドを使い回しても、呼ぶたびに渡す値が違えば出力は変わります。コンパイルを1回で済ませることと、描画した HTML を保存して使い回すキャッシュ（第34章「フラグメントキャッシュ」）とは別のものです。

見つかったテンプレートは、最初に描画するときに Ruby のメソッドに変換されます。変換するのは拡張子ごとのハンドラー（「テンプレートの探索」の節の handlers）で、ERB のハンドラーは Erubi という gem（Ruby のライブラリを配布する単位）を使います。Rails は Erubi の変換の一部を上書きしています。次のコードは、テンプレートの HTML の部分（add_text）と <%= %> の部分（add_expression）を、それぞれどんな Ruby のコードにするかを決めるメソッドです。

actionview/lib/action_view/template/handlers/erb/erubi.rb（30〜55行目）

HTML の部分は safe_append=（そのまま足す）、<%= %> の部分は append=（エスケープしてから足す）になります。次のパーシャルで実際に確かめました。

app/views/articles/_article.html.erb

Template の compiled_source が返した文字列です（開発環境でファイル名の注釈を付ける設定は外しています）。

メソッド名はファイルのパスから作った名前に、パスから計算した数値（ハッシュ値）とオブジェクトの ID を付けたものです。ローカル変数（article、article_counter）は、local_assigns から取り出す代入文としてメソッドの先頭に入ります。このため、同じテンプレートでも渡すローカル変数の組が違えば、別のメソッドとしてコンパイルされます。定義は次のように行います。

actionview/lib/action_view/template.rb（424〜442行目、507〜509行目）

Puma は複数のスレッド（第39章「スレッドと同時に進む処理」）で要求を同時に処理するので、2つの要求が同じテンプレートを同時に初めて描画することがあります。compile! は、Mutex（ある処理を同時に1つのスレッドだけが実行できるようにする Ruby のクラス）の synchronize の中でコンパイルします。後から来たスレッドは待ち、順番が来ると @compiled が true になっているのを見て、何もせずに戻ります。こうしてコンパイルは1回にまとめられます。

module_eval の第2引数にはテンプレートのパスを渡しています。このため、テンプレートの中で例外が起きると、バックトレース（例外が起きるまでに呼ばれたメソッドの、ファイル名と行番号の一覧）に .erb のファイル名と行番号が出ます。

Rails は「テンプレートをコンパイルした」「描画した」などの出来事を、ActiveSupport::Notifications という仕組みで、名前の付いたイベントとして知らせます。イベントの名前を指定すれば、その出来事を記録できます（第34章「ActiveSupport::Notifications」）。このイベントを記録しながら /articles を2回要求しました。

コンパイルは1回目だけで、2回目は定義済みのメソッドを呼ぶだけです。メソッドは、ActionView::Base を継承した無名のクラス（compiled_method_container）に定義されています（図 27-6）。開発環境では、テンプレートのファイルを変更すると、このクラスごと作り直されて再びコンパイルされます。

図 27-6 ERB がメソッドになるまでRails 8.1.4.1 の erubi.rb・template.rb・base.rb を読み、デモアプリケーションの出力で確かめてまとめた模式図。

開発環境の注釈

開発環境の設定ファイルには config.action_view.annotate_rendered_view_with_filenames = true があり、HTML に <!-- BEGIN app/views/articles/_article.html.erb --> のようなコメントが入ります。ブラウザーの開発者ツールで、どのテンプレートが出力した部分かを確かめるときに使えます。

## レイアウト・パーシャル・コレクション（layout-partial）

「レイアウトとパーシャルの書き方」の節で、レイアウトの yield の位置にテンプレートの出力が入り、render @articles が記事の数だけパーシャルを描画することを見ました。 この節ではその順番と、パーシャルに渡るローカル変数の決まり方を、Rails のコードで確かめます。

render @articles の @articles は、Article.order(:id).limit(3) が返した ActiveRecord::Relation です。 Relation は SQL の条件を持ったオブジェクトで、each などで中身が必要になったときに初めて SQL を実行します（第22章「Relation は SQL をすぐに実行しない」）。 そのため、「レイアウトとパーシャルの書き方」の節のログでは、index.html.erb の描画が始まった後に SELECT が出ていました。to_partial_path は、モデルのオブジェクトが自分を描画するパーシャルのパスを返すメソッドで、Article なら "articles/article" を返します。

Rails はアクションのテンプレート（一覧なら index.html.erb）を先に描画し、その後でレイアウトを描画します。この順番を決めているのは、ActionView の render_with_layout というメソッドです。このメソッドはテンプレートを描画した結果を view_flow の :layout に入れてから、レイアウトを描画します。view_flow は描画の途中でできた HTML を名前ごとに入れておくオブジェクトです。レイアウトの <%= yield %> は、この入れておいた本文を取り出します。テンプレートの中で content_for(:title) に入れた値をレイアウトの <title> で使えるのも、テンプレートが先に描画されるからです。render_with_layout のコードは 第27章「render から出力まで」 で、描画のイベントが記録される順は 第27章「ERB が Ruby のメソッドになるまで」 で確かめています。

次の図は「レイアウトとパーシャルの書き方」の節のログの行を、出た順に上から並べたものです。右の括弧は Rendering で始まる行から Rendered で始まる行までのイベントの範囲を表します。Rendering layout の行が最初に出ますが、レイアウトの ERB を実行するのは、テンプレートの描画が終わった後です。

ログの行と描画の順「レイアウトとパーシャルの書き方」の節のログ（SQL の行は短くしています）と、render_with_layout のコードをもとにした模式図。破線の箱はログに出ない処理です。括弧の右の時間は Rendered の行に出た Duration です。

一覧の index.html.erb では <%= render @articles %> と書きました。Relation を渡すと、Rails は各要素の to_partial_path（Article なら "articles/article"）からパーシャルを決め、コレクションとしてまとめて描画します。パーシャルの中では、要素が article、0から始まる番号が article_counter、先頭・末尾の判定に使えるオブジェクトが article_iteration というローカル変数になります。次のコードは、コレクションの要素ごとにこの3つのローカル変数を用意して、パーシャルを描画するところです。

actionview/lib/action_view/renderer/collection_renderer.rb（182〜197行目）

cache[path] ||= … により、パーシャルの探索（find_template）は同じパスについて最初の要素で1回だけ行われます。残りの要素では、見つけたテンプレート（Template のオブジェクト）の render を呼ぶだけです。ログでも、3件分の描画が Rendered collection of articles/_article.html.erb [3 times] の1行にまとまります。each で繰り返しながら各要素で <%= render partial: "article", locals: { article: a } %> と書くと、要素の数だけパーシャルの描画の処理が繰り返されます。

パーシャルの中で関連をたどると、第23章「N+1 問題」の N+1 が起きます。たとえば _article.html.erb の中で article.comments を表示すると、記事1件ごとにコメントを読む SELECT が1回ずつ実行されます。パーシャルに分けると SQL を発行している場所がテンプレートからは見えにくくなるので、コントローラーで includes を付けるか、strict_loading で検出します。

## パーシャルが受け取る値を宣言する（partial-interfaces）

一覧では記事の見出しだけ、詳細画面では見出しと本文の抜粋を表示するとします。同じパーシャルに「どの記事か」と「短い表示にするか」を渡せば、両方の画面で使えます。 パーシャルが受け取る名前と既定値を先頭の locals: コメントに書く仕組みを strict locals と呼びます。宣言しておくと、パーシャルを開いただけで呼び出し側が何を渡せばよいかが分かり、渡し忘れや名前の書き間違いは描画するときのエラーで見つかります。

articles/_card.html.erb

render "articles/card", article: @article, compact: true と呼ぶと、記事はローカル変数 article に入り、unless compact の段落は表示されません。compact: を省くと既定値の false が使われ、本文の抜粋も表示されます。article: には既定値がないので省くと描画時にエラーになります。宣言にない名前を渡した場合もエラーになります。

このように画面をまたいで使う部分や、描画した HTML を部分ごとに保存して使い回す（キャッシュする）部分（第34章「フラグメントキャッシュ」）は、パーシャルに分ける候補です。必要な引数が多く、いつも一緒に変わる部分は、同じテンプレートに置くと変更箇所を追いやすくなります。

## ヘルパーとビューのクラス（helpers）

ヘルパーはモジュールに書いたメソッドです。モジュールはメソッドをまとめたもので、クラスに include すると、そのクラスのインスタンスからモジュールのメソッドを呼べます。ancestors はメソッドを探す順にクラスとモジュールを並べた配列を返します（第5章「include の挿入位置」）。

モジュールを include する（Ruby 4.0.9 で実行）

テンプレートの中のコードは、コントローラーとは別のオブジェクトの中で実行されます（第27章「render から出力まで」）。この章では、そのオブジェクトのクラスをビューのクラスと呼びます。 Rails はビューのクラスに app/helpers のモジュールや、URL を作るヘルパーのモジュールを include します。この節で表示する祖先の一覧は、この仕組みで並んだものです。Class.new は名前の無いクラスを作るメソッドで、一覧の #<Class:0x…> はこの名前の無いクラスです。

テンプレートの中で link_to や articles_path、自分で書いた ApplicationHelper のメソッドを呼べるのは、ビューのクラスがそれらのモジュールを include しているからです。ビューのクラスはコントローラーごとに作られます。ビューのクラスを作るのは次のメソッドです。

actionview/lib/action_view/rendering.rb（59〜74行目）

klass は ActionView::Base を継承した無名のクラスです。Rails は ERB のテンプレートを初めて描画するときに Ruby のメソッドへ変換し、このクラスに定義します（変換の仕組みは 第27章「ERB が Ruby のメソッドになるまで」）。build_view_context_class は、klass の子クラスを作り、そこにルーティングの URL ヘルパーとコントローラーのヘルパーのモジュールを include します。ArticlesController のビューのクラスの祖先を先頭から6つ表示しました。

ApplicationController::HelperMethods は、コントローラーで helper_method :current_user と宣言したメソッドを、ビューからコントローラーへ転送するためのモジュールです。ログイン中の利用者を返す current_user のように、コントローラーに定義したメソッドをテンプレートでも使いたいときに宣言します。

config.action_controller.include_all_helpers の既定値は true です。この設定が true だと、ActionController::Base を直接継承するクラス（通常は ApplicationController）に helper :all が適用され、その子クラスのコントローラーはそれを引き継ぎます。このため、app/helpers にあるすべてのヘルパーが、どのコントローラーのビューからも呼べます。別のファイルに同じ名前のメソッドがあると、後から include されたほうが使われるので、ヘルパーのメソッド名はファイルが違っても重ならないようにします。

## フォームから保存まで（form）

HTML のフォームは <form> 要素で、action 属性に送信先の URL を、method 属性に HTTP のメソッドを書きます。 中の入力欄（<input> や <textarea>）は name 属性を持ち、送信するとブラウザーは「name=入力した値」を & でつないで要求の本文に入れます。 name が article[title] の入力欄なら、Rails の params では params[:article][:title] で取り出せます（第16章「params と Strong Parameters」）。

応答のステータスコードは要求の結果を表す3桁の数字です（第1章「ステータスコードの分類と Rails が返す値」）。この節には次の3つが出てきます。 200 は成功です。302 は「別の URL を取得し直してください」という指示（リダイレクト）で、移動先の URL は Location ヘッダーに入ります。422 は送られた内容を処理できなかったことを表します。

form_with はモデルのオブジェクトからフォームの HTML を作るヘルパーです。保存前の記事なら送信先を /articles に、保存済みなら /articles/記事の id にし、入力欄の name を article[title] の形にします。 ヘルパーが作る name、ルーティングが選ぶアクション、params の形、モデルに渡す属性が順につながって、1つの保存処理になります。

フォームを送信すると、ルーティング（第15章）、コントローラー（第16章）、モデルの保存（第21章「基本操作と使い分け」）、ビューの描画が順に実行されます。記事の作成画面を例に、保存ボタンを押してから記事の画面が表示されるまでを追います。この節の確認のため、デモのアプリケーションに次のコードを加えました。

config/routes.rb・app/models/article.rb（追加した行）

app/controllers/articles_controller.rb（追加したアクション）

app/views/articles/new.html.erb・_form.html.erb

resources の new・create・edit・update は、それぞれ GET /articles/new、POST /articles、GET /articles/:id/edit、PATCH /articles/:id へのルートを作ります。作成画面を開いてから保存するまでの流れは、図 27-7 のとおりです。

図 27-7 フォームの送信から保存までデモのアプリケーション（development）で、作成画面を開き、空のタイトルと正しいタイトルで送信した結果をまとめた図。

form_with が作る HTML

GET /articles/new で返った HTML のうち、フォームの部分です（トークンの値は省略）。

form_with model: article は、article が保存前（new_record? が真）なので、送信先を /articles、メソッドを POST にしました。

f.text_field :title は、入力欄の名前を article[title] にします。この名前が、次に見る params の形を決めます。

authenticity_token は、このアプリケーションが出したフォームからの送信であることを確かめるための値です。別のサイトに置いたフォームから、利用者の知らないうちに送信させる攻撃（CSRF）を防ぎます（第33章「CSRF の対策」）。トークンを付けずに POST すると、保存されずに 422 が返りました。

ラベルの Title とボタンの Create Article は、属性名とモデル名から作られた英語の文字列です。日本語にするには config/locales の翻訳ファイルに書きます。

送信された値が params に届くまで

タイトルに「フォームの例」、本文に「本文」を入れて送信すると、create アクションの params は次のようになりました（authenticity_token は省略）。

ブラウザーは article[title]=フォームの例&article[body]=本文 の形で値を送り、Rails は角かっこの名前を入れ子の Hash に組み立てます。params.expect(article: [:title, :body]) は、"article" の中から title と body だけを取り出して許可します（第16章「params と Strong Parameters」）。その値を Article.new に渡してオブジェクトを作り、save を呼びます。

成功したとき：リダイレクト

save が true を返すと、redirect_to @article が 302 の応答を返します。@article を渡すと、Rails はモデル名と id から記事の画面のパス /articles/10009 を作ります。ブラウザーはこのパスを GET で取得し直し、show アクションが記事を表示します。notice: に渡した文字列は flash（次のリクエストまで保存される値）に入り、リダイレクト先の画面で表示できます。

保存に成功したときに描画ではなくリダイレクトを返すのは、ページを再読み込みしたときに POST が送り直されないようにするためです。POST の応答をそのまま表示していると、再読み込みでブラウザーが同じ POST を送り直し、記事が二重に作られることがあります。リダイレクトした後の画面は GET で取得したものなので、再読み込みしても GET が送られるだけです。

失敗したとき：422 とエラーの表示

タイトルを空にして送信すると、422 の応答で次のフォームが返りました。SQL は1つも実行されていません。

render :new は、create アクションの中で new のテンプレートを描画します。@article は送信された値とエラーを持ったままなので、入力した本文が残り、エラーの一覧が表示されます。リダイレクトすると次のリクエストで @article が作り直されるので、入力した値とエラーは失われます。

エラーのある項目は field_with_errors というクラスの div で囲まれます。Rails 8.1.4.1 の ActionView::Base.field_error_proc の既定の処理です（base.rb の 162 行目）。CSS でこのクラスに色を付ければ、エラーの項目を目立たせられます。

ステータスコードを 422 にすると、フォームの内容を処理できなかったことが応答から分かります。Rails 8.1.4.1 は :unprocessable_content と :unprocessable_entity をどちらも 422 に変換します（response.rb の 51〜59 行目）。

編集のフォームと _method

保存済みの記事で GET /articles/10009/edit を開くと、フォームは次のようになりました（抜粋）。

記事が保存済みなので、送信先は /articles/10009 になり、入力欄には現在の値が入り、ボタンは Update Article になりました。HTML のフォームは GET と POST しか送れないため、form_with は POST のフォームに _method=patch を加えます。Rails では、要求はルーティングに届く前に、ミドルウェアと呼ぶ部品を順に通ります。その1つの Rack::MethodOverride がこの値を見て、要求のメソッドを PATCH に変えます（第15章「URL のパスと HTTP のメソッド」）。そのため、ルーティングは update アクションを選びます。送信すると params に "_method" => "patch" が入った状態で update が呼ばれ、302 が返りました。

## 親子を一つのフォームで編集する（nested-form）

デモのアプリケーションには、どの記事にどのタグが付いているかを、article_id と tag_id の組で1件1行に記録する taggings テーブルがあります（第23章「has_many :through」）。記事に「Ruby」というタグを付けると、記事とタグを結ぶ行が taggings に1件できます。この行を「タグ付け」と呼びます。 記事の編集画面で、見出しの変更と、タグの追加・変更・取り外しを1回の送信で済ませたいとします。記事を親、タグ付けを子と考えると、親のフォームの中に子の入力欄を並べて、まとめて送れます。

そのために、親の Article で has_many :taggings と accepts_nested_attributes_for :taggings, allow_destroy: true, reject_if: :all_blank を宣言します。accepts_nested_attributes_for により、親が子の属性を taggings_attributes という名前で受け取れるようになります。reject_if: :all_blank はすべての項目が空の新規行を無視し、allow_destroy: true は指定された既存のタグ付けを外せるようにします。fields_for は関連にある子の数だけ入力欄を出すので、新規画面では、表示したい入力行の数だけ @article.taggings.build で保存前の子を用意します。

form_with のブロック内

@tags は、選択欄に並べるタグの一覧としてコントローラーで用意した変数です。fields_for が最初の選択欄に付ける名前は article[taggings_attributes][0][tag_id] です。ここでタグ 5 を選ぶと「記事の、先頭のタグ付けの、タグ番号」に文字列 "5" が届きます。0 はフォーム内の番号で、データベースの id ではありません。保存済みのタグ付けを特定する値は、別に送る id です。

コントローラーでは params.expect(article: [:title, taggings_attributes: [[:id, :tag_id, :_destroy]]]) で各行の項目を許可します。[[…]] と二重のかっこで囲むのは、同じ項目を持つ行が複数並ぶことを表す書き方です。 あわせて、送られた tag_id がその利用者の選べるタグかも確かめます。既存のタグ付けに対して「外す」を選ぶと、親の保存時にそのタグ付けが消え、タグ本体は残ります。タグ ID の配列だけを受け取る場合は tag_ids: []、関連が1件なら profile_attributes: [:id, :display_name] のように形が変わります。

フォームで行う操作

追加する変更する外す空欄で送る

送信した子1件分

tag_id: "5"

関連の処理

id がないので、新しいタグ付けを組み立てる

保存後の taggings

tag_id が 5 の行を追加

フォームで送った値からタグ付けの変更を決める模式図。記事に id が 12 のタグ付けがあり、allow_destroy と reject_if は本文の設定です。保存が成功し、タグ付けを外す場合に消えるのは taggings の行です。タグそのものは残ります。

失敗時は、入力とエラーが入った同じオブジェクトで描画します。フォームの先頭に errors.full_messages で全体を示し、入力欄の近くに errors.full_messages_for(:title) でその項目の理由を示すと、修正する場所が見つけやすくなります。Rails がエラー対象の入力を包む field_with_errors の出力は config.action_view.field_error_proc で調整できます。

## 自動エスケープと SafeBuffer（escape）

「HTML と ERB のテンプレート」の節で、<%= %> が < と > を &lt; と &gt; に置き換えて出力することを見ました。 この置き換えをしないと何が起きるかの例です。コメントの本文に <script>alert(1)</script> と書いて投稿されたとします。 テンプレートがこの本文をそのまま HTML に入れると、コメントを表示した人のブラウザーで、投稿者が書いた JavaScript が実行されます。 このように、他人が入力した文字列を通じてページに JavaScript を入れられる攻撃を XSS（クロスサイトスクリプティング）と呼びます。 エスケープしていれば、本文は「<script>alert(1)</script>」という文字として表示されるだけです。

一方で、link_to が作る <a> タグのように、ヘルパーが組み立てた HTML はタグとして出力する必要があります。 Rails はエスケープしなくてよい文字列に印を付けて区別します。この節の html_safe? はその印を調べるメソッドで、SafeBuffer は印の付いた文字列のクラスです。

Rails はテンプレートを最初に描画するときに Ruby のコードに変換し、HTML の部分を safe_append= の呼び出しに、<%= %> の部分を append= の呼び出しにします（第27章「ERB が Ruby のメソッドになるまで」）。 どちらも ActionView::OutputBuffer（描画中の HTML を足していくオブジェクト）のメソッドです。append= は << の別名で、値が html_safe? でなければエスケープしてから足します。safe_append= は、値をそのまま足します。

actionview/lib/action_view/buffers.rb（42〜60行目）

普通の String の html_safe? は false です。html_safe を呼ぶと、String を継承した ActiveSupport::SafeBuffer（SafeBuffer） が返り、こちらの html_safe? は true です。SafeBuffer に普通の文字列を足すと、追加する文字列がエスケープされます。実際に確かめました。次の出力は、左に試した操作を、右に結果を並べたものです。

SafeBuffer に <<・+・% のどれで普通の文字列を足しても、エスケープされるのは普通の文字列の側だけで、SafeBuffer の側の <p> や <b> はタグのまま残ります。 OutputBuffer の行では、<script> の文字列はエスケープされ、<br><i>ok</i> はタグのまま残っています。

link_to や content_tag は、引数の文字列をエスケープしたうえで、結果を SafeBuffer として返します。そのため、ヘルパーの戻り値を <%= %> で出力しても二重にエスケープされません。upcase や gsub のように内容を変えるメソッドを SafeBuffer に呼ぶと、変えた後の内容が安全とは限らないので、結果は安全でないものとして扱われます（output_safety.rb の UNSAFE_STRING_METHODS）。

raw と html_safe は、文字列を「エスケープ済み」と宣言するだけで、中身を検査しません。利用者の入力に使うと XSS になります。利用者が書いた HTML の一部を許可したい場合は、許可したタグと属性以外を取り除く sanitize を使います。上の例では href="javascript:..."、onclick、<script> のタグが取り除かれました。XSS の対策全体は第33章で扱います。

## アセットの配信（assets）

「CSS・JavaScript・画像を取りに来る要求」の節で、ブラウザーがアセットを HTML とは別の要求で取得し、2回目からはキャッシュから読むことを見ました。 この節ではファイル名のダイジェストの作り方と、開発環境と本番環境でのファイルの返し方を扱います。

ダイジェストの計算には SHA1 というハッシュ関数を使います。ハッシュ関数はどんな長さのデータからも決まった長さの値を計算する関数で、同じ内容からは同じ値が、少しでも違う内容からはまったく違う値が出ます。

内容が1語違うときの SHA1 の先頭8文字（Ruby 4.0.9 で実行）

red を blue に変えただけで、先頭8文字はまったく違う値になりました。ファイル名にこの値を付けておけば、内容を変えたファイルは別の名前になります。

Rails 8 の新規アプリケーションは、アセットを配信するために Propshaft という gem を使います。Propshaft がすることは2つです。1つは、読み込みパス（アセットを探すディレクトリの一覧）にあるファイルを、内容のダイジェストを付けた名前で配信することです。 もう1つは、CSS の中で画像などを指す url() を、ダイジェスト付きのパスに書き換えることです。参照先のファイル名にもダイジェストが付くので、CSS に書いた元の名前のままでは見つかりません。

Propshaft は、Sass や TypeScript で書いたファイルを CSS や JavaScript に直す変換も、複数のファイルを1つにまとめる結合も、空白などを削ってファイルを小さくする圧縮もしません。ダイジェストは内容の SHA1 の先頭8文字です。

propshaft/lib/propshaft/asset.rb（47〜49行目）

デモのアプリケーション（開発環境）で、ヘルパーの出力と配信の結果を確かめました。

開発環境では、Propshaft::Server が /assets へのリクエストを受け、読み込みパスからファイルを探して返します。Propshaft::Server はミドルウェアの1つです。ミドルウェアは、要求がコントローラーに届く前に順に通る部品で、自分で応答を返すことも、次の部品に渡すこともできます（第11章「ミドルウェアの形」）。 応答の cache-control ヘッダーの max-age=31536000 は、ブラウザーにこのファイルを1年間（31536000 秒）保存して使ってよいと伝える指定です。内容が変わればダイジェストも変わるので、1年間キャッシュさせても、新しい内容は別の URL になります。古いダイジェストの URL や、ダイジェストの無い URL は 404 になりました。

本番環境では、デプロイ時に bin/rails assets:precompile がファイルを public/assets に書き出します。

本番環境のヘルパーは、元のファイル名とダイジェスト付きのファイル名の対応表（マニフェスト）である .manifest.json から URL を引きます（Propshaft の assembly.rb は、マニフェストのファイルがあれば Resolver::Static を使います）。public/assets のファイルは、Rails の前に置いた Nginx（Web サーバー）が、Rails を通さずに直接返すように設定するのが一般的です（第40章「静的ファイルとアセット」）。Nginx を置かない場合は、Rails の ActionDispatch::Static が public のファイルを返します。

図 27-8 開発環境と本番環境のアセット配信propshaft 1.3.2 の server.rb・assembly.rb・railtie.rb と、デモアプリケーションでの実測をもとにした模式図。

JavaScript のファイルは、import "…" と書いて別のファイルを読み込めます。この仕組みを ES モジュールと呼びます。デモでは ES モジュールのファイルをまとめずにそのまま配信する import maps を使いました。javascript_importmap_tags は、"application" のような論理名とダイジェスト付きの URL の対応表を HTML に埋め込みます。ブラウザーは import "application" をこの表で URL に置き換えて読み込めます。

ファイルが多いと要求の数が増えるので、あらかじめ複数のファイルを1つにまとめる（バンドルする）方法もあります。バンドルには Node.js（ブラウザーの外で JavaScript を実行するプログラム）の上で動く esbuild などのツールを使います。 アセットの扱い方は、次の4つの gem の組み合わせで決まります。

gem | すること | しないこと・前提 |

Sprockets（sprockets-rails） | //= require などの指示による結合、Sass（CSS に変数などの書き方を加えた言語）などの変換、ダイジェスト付きの配信 | Rails 7.2 までの既定。ES モジュールの import の解決はしない |

Propshaft | ダイジェスト付きの配信、CSS の url() の書き換え | Rails 8 の既定。変換・結合・圧縮はしない。読み込み順の管理もしない |

importmap-rails | import maps の表を出力し、ブラウザーに ES モジュールを直接読み込ませる | TypeScript や JSX の変換はできない。npm のパッケージは vendor/javascript に置く |

jsbundling-rails・cssbundling-rails | esbuild・Bun・rollup・webpack などで結合した結果を app/assets/builds に出力し、配信は Sprockets か Propshaft に任せる | Node.js などが必要。assets:precompile の前に build が実行される |

業務のアプリケーションでどれを使っているかは、Gemfile（sprockets-rails か propshaft か）、config/importmap.rb の有無、package.json の build スクリプトの有無で判断できます。

Rails 7.2 との違い

ビューの描画（探索・コンパイル・SafeBuffer）の仕組みは、Rails 7.2.4 の actionview でも同じです。違うのはアセットで、7.2 の rails new は --asset-pipeline の既定値が sprockets です。8.0 から Propshaft が既定になりました（railties の 8.0.0 の CHANGELOG）。Sprockets のアプリケーションでは、本番のファイルは public/assets に .sprockets-manifest-（ランダムな文字列）.json と一緒に書き出されます。

## 表示用のヘルパーと Slim（view-helpers-slim）

テンプレートの中に表示を整えるための Ruby のコードが増えると、HTML の構造が読みにくくなります。そうした処理は名前を付けたヘルパーのメソッドに移せます。たとえば記事の公開状態をバッジとして表示するヘルパーなら、tag.span(label, class: css_class) で <span> の HTML を作ります。 ヘルパーに書くのは表示の仕方だけにして、記事を公開してよいかどうかの条件は、モデルやポリシー（利用者に操作を許すかを判断するクラス）に置きます。

Rails にはよく使う表示のためのヘルパーが用意されています。

数値：number_to_currency（金額）、number_with_delimiter（桁区切り）、number_to_human（大きな数を読みやすい単位で表す）

時刻：l（言語の設定に合わせた書式で表す）、time_ago_in_words（今からどれだけ前かを言葉で表す）

文字列：truncate（長い文字列を切り詰める）、pluralize（数に合わせて単語を複数形にする）、simple_format（改行を段落や改行のタグにする）

HTML の id：dom_id（"article_1" のような id を作る）

利用者が書いた本文をこれらのヘルパーで整形するときは、「自動エスケープと SafeBuffer」の節の規則で、本文の中のタグがどう扱われるかを確かめます。

別の画面へ移動するだけなら、link_to でリンクを作ります。リンクをクリックしたときにブラウザーが送るのは GET の要求です。削除のようにデータを変える操作には、button_to "削除", @article, method: :delete でフォームとボタンを作ります。 button_to は、メソッドを表す _method=delete と、CSRF を防ぐ authenticity_token を、hidden の入力欄としてフォームに入れます（「フォームから保存まで」の節）。tag.div do … end のようにブロックを渡すと、ブロックの中で作った HTML が div の中に入ります。

複数のタグを返すヘルパーでは、各要素を tag.span(name) で作り、safe_join で連結できます。safe_join は、要素が普通の文字列ならエスケープしてからつなぎ、結果を SafeBuffer で返します。表示用のクラス名やラベルを変更したら、ヘルパーのテストで、生成した HTML の要素と内容を確かめます。

Slim は、ERB の代わりに使えるテンプレートの書き方の1つで、同じ名前の gem で提供されます。終了タグを書かず、要素の入れ子を行頭の字下げ（インデント）で表します。Slim の gem を入れたアプリケーションでは、拡張子が .html.slim のファイルもテンプレートとして使えます。 次は記事の画面を Slim で書いた例です。

articles/show.html.slim

行頭の article や h1 は要素の名前で、字下げした行がその要素の中に入ります。= はエスケープ付きの出力（ERB の <%= %> に当たる）、- は出力しない Ruby の処理（<% %> に当たる）、| はテキストです。== や明示的な未エスケープの補間はエスケープしないので、信頼できる HTML に限って使います。/ のコメントは HTML に出力されず、/! は HTML コメントを出力します。

ERB の一部を Slim に移す場合は、パーシャル単位で置き換え、渡すローカル変数やルートはそのまま保ちます。移行前と移行後で描画した HTML を比べ、空白・コメント・フォームのブロックの出力が変わっていないかを確かめます。 特に、空白が必要な箇所や複数行の Ruby では、空白や改行が消えて隣り合うテキストがつながっていないかを表示結果で照合します。ERB でも、出力末尾の改行を削る -%> と通常の %> では、生成される HTML の空白が変わります。

## まとめ（summary）

テンプレートは HTML に Ruby のコードを埋め込んだ型です。<%= %> は式の結果を出力し、<% %> はコードを実行するだけで出力しません。ブラウザーが受け取るのは描画した後の HTML です。

レイアウトの yield の位置にアクションのテンプレートの出力が入り、render で呼んだパーシャルの出力がその中に入ります。

ブラウザーは HTML の link や script のタグを読み、CSS・JavaScript・画像を別の要求で取得します。2回目からは、ダイジェスト付きの URL のファイルをキャッシュから読みます。

form_with model: は、保存前なら POST /articles、保存済みなら _method=patch 付きで /articles/:id に送るフォームを作ります。入力欄の名前 article[title] が、params の入れ子の Hash になります。

保存に成功したら redirect_to で 302 を返して記事の画面を GET させ、失敗したら render :new, status: :unprocessable_content で入力値とエラーを残したフォームを 422 で返します。

render_to_body が描画のたびにビューのインスタンスを作り、コントローラーのインスタンス変数を同じ名前でコピーします。

テンプレートは、名前と接頭辞、locale・formats・variants・handlers の条件で探されます。ファイル名の各部分がこの条件に対応します。

ERB は Erubi で Ruby のコードに変換され、最初の描画のときに無名のクラスのメソッドとして定義されます。2回目以降はそのメソッドを呼ぶだけです。

テンプレートを描画してからレイアウトを描画します。コレクションの描画では、パーシャルの探索は1回で、要素・番号・iteration がローカル変数になります。

ビューのクラスはコントローラーごとに作られ、URL ヘルパーとヘルパーのモジュールを include しています。既定では app/helpers のすべてが使えます。

<%= %> の出力は html_safe? でなければエスケープされます。raw と html_safe は中身を検査しないので、利用者の入力には使いません。

Propshaft はダイジェスト付きの配信だけを行い、結合や変換が必要なら jsbundling を、結合せずに ES モジュールのまま配信するなら importmap を組み合わせます。本番のファイルは assets:precompile で public/assets に出力され、Nginx から配信できます。
