# ブロック・Proc・lambda とスコープ

配列の each に渡した処理は要素ごとにすぐ動きます。一方、Rails には、受け取った処理を後で呼ぶメソッドもあります。ブロックをいつ、どのオブジェクトを相手に実行するかで、同じ書き方の意味がどう変わるかを確かめます。

- do と end で囲んだ処理に、どの値がいつ渡るかを追える

- ブロックを Proc として保存する例を読み、Proc と lambda の引数や return の違いを説明できる

- ブロックから読めるローカル変数と、実行時の self が持つ値を区別できる

- routes.rb の中で、誰に対して get などのメソッドを呼んでいるかを確かめられる

## メソッドにブロックを渡す（block-basics）

Ruby の配列には、要素を1つずつ取り出して処理する each メソッドがあります。each の後ろに do … end で囲んだコードを書くと、each は配列の要素を1つずつそのコードに渡して実行します。このように、メソッドを呼ぶときに付けて渡すコードのまとまりをブロック（block）と呼びます。

block_basics.rb

実行結果（Ruby 4.0.9）

each は要素の数だけ、つまり3回ブロックを実行し、そのたびに要素を title に入れました。|title| はブロックの引数です。縦棒の間に書いた名前で、メソッドから渡された値を受け取ります。名前は自由に決められます。

ブロックは do … end のほかに、{ … } でも書けます。どちらも同じブロックです。この例では1行で書けるブロックを { … } で、複数行のブロックを do … end で書いています。

map は要素ごとにブロックを実行し、ブロックの最後の式の値を集めた新しい配列を返します（図 6-1）。title.size は文字数を返すので、[6, 7, 5] になりました。select はブロックの値が真になった要素だけを集めます。start_with?("R") は文字列が R で始まるかどうかを返します。3.times は 0、1、2 を順にブロックに渡して3回実行します。どのメソッドでも、ブロックを何回、どの値で実行するかはメソッドが決め、1回ごとに何をするかは呼び出す側がブロックに書きます。

図 6-1 map がブロックを要素ごとに実行するblock_basics.rb の titles.map の流れ。

## Rails でブロックを書く場面（rails-blocks）

Rails のアプリケーションでも、ブロックを渡すメソッドを多く使います。どのメソッドも受け取ったブロックをいつ、何回実行するかを自分で決めています。デモのアプリで代表的な例を確かめます。

routes.rb の draw

config/routes.rb は、URL とコントローラーのアクションの対応（ルーティング）を書くファイルです。ファイルの全体が Rails.application.routes.draw に渡すブロックになっています。

config/routes.rb（デモのアプリ。一部を省略）

draw は config/routes.rb を読み込むときにこのブロックを1回実行します。ブロックの中の resources や get の呼び出しが、URL とアクションの対応を1つずつ登録します。登録された対応は bin/rails routes で表示できます。

bin/rails routes の出力（デモのアプリ。一部を省略）

Verb は HTTP の要求の種類で、GET はページの取得、POST はフォームの送信などに使います。URI Pattern の :id の部分には記事の番号などが入ります。resources :articles, only: [:index, :show] の1行から、/articles を articles#index（ArticlesController の index アクション）に、/articles/:id を articles#show に対応させる2つのルートができました。resources に渡したブロックの中の resources :comments からは、記事の URL の下に続く /articles/:article_id/comments のルートができています。

transaction

データベースのトランザクションは、複数の変更をまとめて、すべて成功したときだけ確定し、途中で失敗したらすべて取り消す仕組みです（第20章「Transaction：まとめて確定し、まとめて取り消す」）。Rails では transaction メソッドにブロックを渡して使います。デモのアプリで、実行した SQL のログを画面に出しながら試しました。

bin/rails runner で実行（デモのアプリ）

出力（ログの書式を整え、末尾の /*application='Demo'*/ を省略）

BEGIN はトランザクションを始める SQL、COMMIT は確定する SQL です。transaction はブロックをすぐに1回実行し、ブロックの中で送った2つの SQL は BEGIN と COMMIT の間に入りました。ログでは、BEGIN はブロックの1行目より後、最初の SQL の直前に出ています。transaction の戻り値はブロックの最後の式の値（ここでは [first, second]）です。

respond_to

コントローラーの respond_to は、要求が求める形式（HTML か JSON かなど）に合わせて、返す応答を選ぶメソッドです。たとえばコメントを保存した後、HTML の要求にはリダイレクトを返し、JSON の要求には作成したコメントの ID を返せます。

CommentsController#create の例（保存に成功した場合）

format.html と format.json に形式ごとの処理を登録すると、Rails が選んだ形式の処理が実行されます。動きを確かめるため、HTML と JSON を返す小さなコントローラーを bin/rails runner の中で定義し、要求の形式を変えて呼びました。要求の形式は要求に付ける Accept ヘッダー（ブラウザーなどが受け取りたい形式を伝える情報）で指定します。

コードの後半では、Rack::MockRequest.env_for で要求の内容を表す Hash を作り、Basics04Controller.action(:show).call(env) でその要求に対して show アクションを実行しています。戻り値はステータスコード、ヘッダー、本文の3つで、最後の puts がこの3つを1行に表示します。要求を Hash で渡して3つの値を受け取る呼び出し方は第11章で説明します。

bin/rails runner で実行（デモのアプリ）

出力

respond_to のブロックはどちらの要求でも1回実行されました。format には、Rails が用意した ActionController::MimeResponds::Collector のオブジェクトが入っています。text/html を求める要求では format.html のブロックが、application/json を求める要求では format.json のブロックが実行され、応答の本文が変わりました。

before_action のブロック

ブロックをすぐには実行せず、保存しておいて後で実行するメソッドもあります。デモの ArticlesController の先頭には before_action { request.variant = :phone if params[:phone] } と書いてあります（URL に phone が付いていれば、スマートフォン用のテンプレートを選ぶ設定です）。before_action はこのブロックを保存し、アクションを実行する前に毎回実行します。

図 6-2 に、ここまでのメソッドがブロックを実行する時点をまとめます。ブロックを受け取るメソッドを読むときは、そのメソッドがブロックをすぐに実行するのか、保存して後で実行するのか、何回実行するのかを確かめます。

図 6-2 ブロックを実行する時点この節の実行例と、各メソッドの説明書をもとにまとめた表。

## ローカル変数が見える範囲（local-scope）

total = 0 のように、名前に値を代入して作る変数をローカル変数（local variable）と呼びます。ローカル変数を使える範囲は、作った場所によって決まっています。この範囲をスコープ（scope）と呼びます。ブロックの内側と外側、メソッドの内側と外側で確かめます。

block_scope.rb

実行結果（Ruby 4.0.9）

ブロックの中から、ブロックの外で作った total を読み書きできました。3回の実行で値段と税を足し、total は 825 になっています。一方、ブロックの中で作った tax と、ブロックの引数の price は、ブロックの外では使えません。defined? は名前が変数やメソッドとして使えるかを調べるもので、使えなければ nil を返します。

def で定義したメソッドの中からは、メソッドの外のローカル変数は見えません。show_total の中の total はローカル変数としてもメソッドとしても見つからず、NameError（名前が見つからないことを示す例外）になりました。メッセージの末尾の for main は、名前を探した相手がトップレベルの self である main だったことを表します（第4章「self の決まり方」）。メソッドの中で外の値を使いたいときは、引数で渡します。

ブロックの中から外のローカル変数を使えるので、each や transaction のブロックでは、ブロックの前に用意した変数をそのまま使えます。ブロックが外の変数を参照する性質は、ブロックを保存して後で実行するときにも残ります。これは「クロージャ：作られた場所の変数を参照する」の節で扱います。

ここまでは、each や transaction のように Ruby や Rails が用意したメソッドにブロックを渡してきました。次の節ではブロックを受け取るメソッドを自分で定義し、受け取ったブロックを yield で実行します。

## ブロックと yield（block-yield）

「メソッドにブロックを渡す」の節では、each や map にブロックを渡しました。each は、メソッドの中で受け取ったブロックを要素ごとに実行しています。 自分で定義するメソッドでも、呼び出し側から渡されたブロックを実行できます。そのために使うのがyieldです。 メソッドの中で yield を書いた行まで進むと、渡されたブロックが実行されます。

ブロックを受け取るメソッドを書くと、前後に行う処理はメソッドの中に1回だけ書き、間に行う処理は呼び出す側がブロックで渡せます。Rails のコードでは transaction do ... end や run_callbacks(:save) { ... } がこの形です。run_callbacks は、保存の前後などに実行するよう登録しておいた処理（コールバック）を、ブロックの前と後で実行するメソッドです（第8章「ActiveSupport::Callbacks の仕組み」）。

この形を小さなメソッドで確かめます。次の with_log はブロックを実行する前と後にメッセージを表示します。

yield_before_after.rb

実行結果（Ruby 4.0.9）

次の図は、yield_before_after.rb の前半で with_log を呼んでから total に 750 が入るまでを、上から下へ時間の順に並べたものです。列は左から呼び出し側、with_log の本体、ブロックで、横向きの矢印は実行がほかの列へ移る所を表します。

with_log と yield の実行順模式図です。縦の矢印は同じ列の中で次の行へ進むこと、強調色の矢印は with_log の本体とブロックの間で実行が移ることを表します。箱の2行目は、その行の出力や値です。

最初の3行は「集計を開始」「ブロックの中」「集計を終了」の順に出ています。with_log の本体が yield の行まで進み、そこでブロックを実行し、ブロックが終わると yield の次の行から続きを実行しました。ブロックの最後の式の値 750 は yield の戻り値として result に入り、with_log の戻り値になっています。「Rails でブロックを書く場面」の節の transaction も、ブロックの実行が終わった後に COMMIT を送り、ブロックの最後の式の値を戻り値にしていました。メソッドがブロックの実行の前後に処理を足すという形は with_log と同じです。

最後の行の LocalJumpError は、ブロックを付けずに呼んだメソッドの中で yield を実行したときの例外です。no block given (yield) というメッセージが出たら、呼び出し側でブロックを付け忘れていないかを確かめます。

ブロックが無くても動くメソッドにするときは、block_given? で処理を分けます。block_given? はブロックが渡されていれば true を、渡されていなければ false を返します。次の with_timing は、ブロックが無ければ yield まで進まずに文字列を返します。また、yield 3 のように yield に値を渡しています。

yield に渡した 3 はブロックの引数 n に入ります。ブロックの最後の式 n * 2 の値 6 が yield の戻り値になり、result に入ります。with_timing は引数を1つも定義していませんが、ブロックを付けて呼べます。ブロックはメソッドの引数とは別に渡されるからです。1回の呼び出しに付けられるブロックは1つだけです。

## ブロックと Proc を受け渡す（block-to-proc）

yield は、受け取ったブロックをその場で実行します。一方、「Rails でブロックを書く場面」の節の before_action は、受け取ったブロックを保存しておき、アクションを実行する前に毎回実行していました。 ブロックを後で実行するには、ブロックを変数などに入れておく必要があります。しかし、ブロックそのものはオブジェクトではないので、そのままでは変数に入れられません。

そこで、ブロックを Proc というクラスのオブジェクトに変えます。Proc のオブジェクトは処理を中に持っていて、数値や文字列と同じように変数に入れられます。中の処理は call メソッドで実行します。proc { ... } と書くと、ブロックから Proc のオブジェクトを作れます。

処理を作る時点と実行する時点

double には「受け取った数を2倍にする処理」が入っています。1行目を実行した時点では計算は行われず、double.call(3) を呼んだ時点で number に 3 が入って計算されます。同じ処理を、渡す値を変えて何度でも実行できます。

メソッドに渡されたブロックを Proc として受け取るには、仮引数（def の括弧の中に書く、引数を受け取る変数）に &block と書きます。渡されたブロックが Proc オブジェクトに変換されて、変数 block に入ります。Proc にすると、変数に保存したり、ほかのメソッドに渡したり、後で何度でも呼び出したりできます。

capture は受け取ったブロックを Proc にして、そのまま返すだけのメソッドです。pr.class が Proc なので、ブロックがオブジェクトになって変数 pr に入ったことが分かります。pr.call(1) はブロックの引数 x に 1 を渡して実行します。apply_twice は yield の代わりに block.call でブロックを2回実行しています。内側の block.call(1) が 10 を返し、その 10 を外側の block.call に渡すので、結果は 100 になります。

Proc に保存した処理を map のブロックとして渡す

配列の map は、各要素をブロックに渡し、その結果を集めた新しい配列を返します。 次の例では、word に順に "a" と "b" が入り、upcase で大文字にします。

この「受け取った文字列を大文字にする処理」を、proc { ... } で Proc オブジェクトにして、変数 uppercase に保存することもできます。uppercase.call("a") は、その処理に "a" を渡して実行します。

最後の行の &uppercase は、「この Proc を、map に渡すブロックとして使う」という指定です。 上の map { |word| word.upcase } と、各要素に行う処理は同じです。 メソッド定義の def capture(&block) ではブロックを Proc として受け取り、呼び出しの map(&uppercase) では Proc をブロックとして渡します。& がどちらに書かれているかで役割を区別します。

map(&:upcase) を分解する

:upcase は、upcase という名前を表すシンボルです。 これに to_proc を呼ぶと、「受け取ったオブジェクトの upcase メソッドを呼ぶ Proc」が得られます。 その時点では、文字列の変換はまだ実行しません。次の call("a") で "a".upcase が実行されます。

最後の &:upcase は、& と :upcase に分けて読みます。 呼び出しの & にシンボルを渡すと、Ruby がその to_proc を呼び、得られた Proc をブロックとして使います。 そのため、この例の words.map(&:upcase) は words.map { |word| word.upcase } と同じ結果になります。

ブロックの引数名を省略する記法

ブロックの引数に |n| のような名前を付けず、決まった名前で参照する書き方もあります。_1 は番号指定パラメーターと呼ばれ、Ruby 2.7 以降で使えます。it は引数が1つのブロックで使える暗黙のパラメーターで、Ruby 3.4 以降で使えます。どちらもブロックの第1引数を表します。

Rails のメソッドには、ブロックの代わりに Proc を引数として受け取るものもあります。before_action -> { ... } や scope :published, -> { ... } がその例です。-> { ... } は次の節で説明する lambda を作る書き方で、lambda も Proc の一種です。Rails は受け取った Proc を保存しておき、要求を処理するたびや、スコープを呼ぶたびに実行します。

## Proc と lambda の違い（proc-lambda）

前の節では、ブロックに書いた処理を Proc オブジェクトにして変数に保存し、call で実行しました。Proc を使うと、処理をすぐには実行せずに保存しておき、必要なときに実行できます。lambda（ラムダ）も、同じように処理を保存して実行するためのものです。まず、数を2倍にする処理で比べます。

どちらも、call に渡した数を2倍にする

|number| は受け取る値の名前です。call(3) の3が number に入り、number * 2 が実行されます。 どちらも、最後に実行した式の値である6を返します。ここでは return を書く必要はありません。

lambda も Proc クラスのオブジェクトです。この節では、proc { ... } で作るものを「通常の Proc」、lambda { ... } で作るものを「lambda」と呼び分けます。 主な違いは渡す引数の数が合わないときの動作と、中で return を書いたときに終了する範囲の2つです。

違い①：引数の数が合わないとき

次の処理は、|name| と書いているので、名前を1つ受け取るつもりで作っています。 通常の Proc は値が渡されなければ name を nil にし、余分な値があれば使わずに処理を続けます。

通常の Proc：足りない値は nil、余分な値は使わない

lambda は必要な引数が足りないと処理の中身を実行せず、ArgumentError（引数の渡し方が不正なことを示す例外）になります。 次の例では、必要な名前を渡し忘れた時点で分かります。

lambda：1つ必要なのに0個なら、その呼び出しでエラーになる

エラーの given 0 は「渡された数は0個」、expected 1 は「必要な数は1個」という意味です。 この lambda に名前を2つ渡した場合も、今度は1個多いので ArgumentError になります。 通常の Proc は引数が不足しても呼び出せますが、その後の処理が nil を扱えずに失敗することはあります。

違い②：return で終了する範囲

普通のメソッドに書く return は、そのメソッドを途中で終了し、呼び出し元へ値を返します。 通常の Proc の中に書いた return も、その Proc を作ったメソッドを終了します。 次の例では greet_with_proc の中で Proc を作っているので、終了するのは greet_with_proc です。

通常の Proc：greeting.call から、そのままメソッドの外へ戻る

greet_with_proc を呼ぶと、Proc を作って greeting に保存します。この時点では中の return は実行しません。

greeting.call で Proc を実行すると、return "こんにちは" に到達します。

そこで greet_with_proc 全体が終了し、呼び出し元へ "こんにちは" を返します。message への結果の代入も、最後の行も実行されません。

次は proc を lambda に変えた例です。 lambda の中の return は、その lambda の実行だけを終了します。 そのため、greeting.call が値を返した後、メソッドの続きを実行します。

lambda：greeting.call の結果を受け取り、次の行へ進む

greeting.call で lambda を実行し、中の return "こんにちは" に到達します。

lambda が終了し、call の結果である "こんにちは" が message に入ります。

続く行で "こんにちは、Ruby" を作ります。これがメソッドの最後の式なので、greet_with_lambda の戻り値になります。

この違いが出るのは、例のように明示的な return を書いたときです。 通常の Proc でも proc { "こんにちは" } のように最後の式だけを書けば、call に値を返して、呼び出した側の処理が続きます。

比べること | 通常の Proc | lambda |

処理を実行する方法 | call で実行する | call で実行する |

必要な引数の数と違う場合 | 足りない値は nil、余分な値は使わない | ArgumentError になる |

中に return を書いた場合 | その Proc を作ったメソッドを終了する | その lambda だけ終了し、call の後の処理へ進む |

Rails でよく見る -> も lambda

-> は lambda を作る短い書き方です。引数は丸括弧に書き、実行する処理は波括弧に書きます。 次の2つは、どちらも引数を1つ受け取る lambda を作ります。

lambda と -> の書き方を対応させる

引数がなければ -> { ... } と書けます。 Article モデルに書く scope :published, -> { where(published: true) } にもこの記法が使われています。この行は、公開済みの記事を探す条件に published という名前を付けて、Article.published で呼べるようにする宣言です。 Rails が保存した処理をいつ、どのオブジェクトに対して実行するかは、後の Rails の DSL の節で説明します。

自分で「値を受け取り、計算結果を返す処理」を変数に保存するなら、引数の渡し忘れを検出でき、return がその処理の中だけで完結する lambda を選ぶと扱いやすくなります。 ライブラリや Rails に処理を渡すときは、その機能が求める引数と書き方に合わせます。

Proc を作ったメソッドが終わった後に実行する場合

通常の Proc の return が、作ったメソッドを終了することは説明しました。 では、そのメソッドが終わった後に Proc を実行するとどうなるでしょうか。次の例では、Proc を作る時点と、実行する時点を分けています。

終了済みの build_proc へ return しようとして失敗する

build_proc の最後の式は Proc オブジェクトなので、それが task に入ります。 次の行で task を実行すると、return が終了済みの build_proc へ戻ろうとするため、LocalJumpError（戻ろうとした先へ戻れないことを示す例外）になります。 lambda にすると、return はその lambda の実行だけを終了するため、この問題は起きません。

lambda なら、作ったメソッドが終わった後もこの return を使える

通常の Proc も、保存して後で実行できます。上の build_proc を proc { "完了" } と書けば、 明示的な return を使わず、最後の式の値を call の結果として返せます。

配列1つを渡したときの引数の扱い

call(10, 20) は値を2つ渡しています。一方、call([10, 20]) は、2つの値が入った配列を1つ渡しています。 引数を2つ受け取る次の通常の Proc では、配列の中身を分けて left と right に入れます。

引数を2つ受け取る通常の Proc：配列の要素をそれぞれに入れる

同じ引数の書き方をした lambda はこの配列を自動では分けません。 必要な引数は2つなのに配列を1つだけ渡しているので、引数が足りないエラーになります。

引数を2つ受け取る lambda：配列1つでは引数が1つ足りない

## クロージャ：作られた場所の変数を参照する（closure）

「ローカル変数が見える範囲」の節で見たとおり、ブロックの中からは、ブロックの外で作ったローカル変数を読み書きできます。 ブロックを Proc にして後で実行するときも、ブロックの中から外の変数を使えます。このとき Proc が持っているのは、作った時点の値のコピーではなく、変数そのものです。 そのため、Proc を作った後で変数に別の値を入れると、実行結果も変わります。

Procを作った後に外側の変数を変更する

label が参照するのは、Proc を作った時点の文字列 "記事: " ではなく、prefix という変数です。prefix に "下書き: " を入れ直した後は、同じ label.call("Ruby") でも結果が変わりました。 後で実行されるブロックを読むときは、ブロックを書いた時点ではなく、実行される時点で変数に何が入っているかを考えます。

作られた場所のローカル変数を、値のコピーではなく変数そのものとして参照し続ける処理のまとまりをクロージャ（closure）と呼びます。Ruby のブロック・Proc・lambda はどれもクロージャです。次のコードの前半では、変数を作ったメソッドが終わった後も lambda がその変数を使えることを確かめます。後半では、lambda が変数の今の値を使うことを確かめます。

コードの前半の counter は、ローカル変数 count と、count を使う2つの lambda を作り、lambda を配列に入れて返します。inc, read = counter は、返された配列の1つ目を inc に、2つ目を read に代入します。inc を2回呼ぶと count は 2 になり、read は同じ count を読むので 2 を返します（図 6-3）。counter をもう一度呼ぶと、新しい count と新しい2つの lambda が作られ、最初の count とは別に 0 から数えます。

図 6-3 クロージャが変数を参照する模式図。counter が終わった後も、lambda が参照している count は残り続ける。

counter メソッドの実行が終わっても、count は消えずに残ります。2つの lambda が count を参照しているためです。

コードの後半では、lambda を作った後で x を 20 に変えています。add.call(1) が 11 にならず 21 になるのは、lambda が作られた時点の値 10 を保存しておらず、変数 x を参照しているからです。最後の行の binding は、lambda を作った場所のローカル変数や self などをまとめて持つオブジェクトを返します。そこから local_variable_get(:x) で変数 x の今の値を取り出すと、20 が返ります。

Rails には、モデルの scope や has_many のように、受け取ったブロックや lambda を保存しておき、後で実行するメソッドがあります。保存されたブロックの中からも、ブロックを書いた場所のローカル変数を参照できます。次の節では scope の実装でこの性質を確かめます。「Rails の DSL でブロックが実行される仕組み」の節では、ルートを定義するブロックの中から、ブロックの外で作ったローカル変数 prefix を使います。

## スコープゲート：新しいスコープが作られる場所（scope-gate）

class、module、def の3つは、新しいローカル変数のスコープを作ります。その内側からは、外側のローカル変数が見えません。この境界をスコープゲート（scope gate）と呼ぶことがあります。一方、ブロックは新しいスコープを作らず、外側のローカル変数をそのまま参照できます。

コードの前半の Gate は class と def で書いています。class の本体でも show の中でも defined?(level) は nil を返していて、トップレベルの level は見えていません。「ローカル変数が見える範囲」の節で、def の中から外の total が見えなかったのと同じ動作です。

後半は同じ形のクラスを Class.new と define_method で書いています。Class.new do … end は、ブロックをクラスの本体として実行し、新しいクラスを作るメソッドです（第4章「クラスもオブジェクトである」）。define_method(:show) { level } は、show という名前のメソッドを、ブロックを本体として定義するメソッドです。どちらに渡したものもブロックなので、中から level が見えています。図 6-4 では、左の太い枠が外側の変数を見えなくする class と def、右の破線の枠が外側の変数を引き継ぐブロックです。

図 6-4 スコープゲートとブロックclass・module・def は新しいスコープを作る。Class.new や define_method に渡すブロックは外側のスコープを引き継ぐ。

class キーワードの代わりに Class.new を、def の代わりに define_method を使うと、ブロックを使ってクラスやメソッドを定義できるため、外側の変数を内側に持ち込めます。外側の変数を使えることは、Rails が define_method を多用する理由の1つです。たとえば第5章「クラスメソッドの実体」で見た scope の実装では、define_method のブロックの中から、scope メソッドの引数 body と、ブロックから作ったローカル変数 extension を参照しています。該当する行をもう一度引用します。

activerecord/lib/active_record/scoping/named.rb（171〜178行。scope メソッドの一部）

モデルに scope :published, -> { where(published: true) } と書いた場合で読みます。

name は :published、body は -> { where(published: true) } の lambda です。どちらも scope メソッドの引数で、scope メソッドのローカル変数です。

1行目の extension は scope にブロックも付けて呼んだときだけモジュールが入るローカル変数です。この書き方ではブロックを付けていないので nil のままです。

singleton_class.define_method(name) do |*args| … end は、published という名前のクラスメソッドを、ブロックを本体として定義します。ブロックの中の body と extension は、ブロックの外にある scope メソッドのローカル変数です。def で定義していたら、この2つは見えません。

scope メソッドの実行はモデルのクラスを読み込んだ時点で終わります。それでも、後で Article.published を呼ぶたびに、定義されたメソッドの本体は body を参照して lambda を実行できます。前の節の counter が終わった後も count が残ったのと同じで、ブロックが参照している body は残り続けるためです。

繰り返しの中でメソッドを定義する

アプリケーションのコードでも、配列の要素ごとに似たメソッドを作るときに define_method を使うことがあります。次の例は状態の名前から draft? と published? を定義します。比較のため、同じことを def で書いた Broken クラスも実行します。

define_method_loop.rb

実行結果（Ruby 4.0.9）

Article では each のブロックを2回実行し、1回目に draft?、2回目に published? を定義しています。define_method のブロックは each のブロックの引数 name を参照しています。そのため draft? は status を "draft" と比べ、published? は "published" と比べます。status が "draft" の記事では、1行目が true、2行目が false になりました。

Broken の def check = name は、def が新しいスコープを作るので、each のブロックの引数 name が見えません。メソッドを定義した時点ではエラーにならず、check を呼んだ時点で NameError になります。コードレビューで each と define_method の組み合わせを見たときは、ブロックの外の変数をメソッドの中で使うために def を避けている、と読めます。

## self を切り替えてブロックを実行する（self-switch）

self は、いま実行しているコードがどのオブジェクトを相手に動いているかを表す値です（第4章「self の決まり方」）。 レシーバ（メソッドを呼ぶ相手）を省略したメソッド呼び出しは self に対して行われ、@name のようなインスタンス変数は self が持つものを指します。

ブロックの中の self は、通常はブロックを書いた場所の self と同じです。ところが instance_exec を使うと、指定したオブジェクトを self にしてブロックを実行できます。 self が変わるので、レシーバを省略したメソッドの呼び出し先と、@name の持ち主が変わります。一方、ブロックから見えるローカル変数は変わりません。

ローカル変数を保ち、メソッドの呼び出し先を変える

ブロック内の upcase はレシーバを省略しているので、self になった文字列 "rails"（text が指す文字列）への呼び出しです。一方、suffix は外側のローカル変数を参照しています。 self を変えても、ブロックの外のローカル変数は見えたままです。

Rails は、ブロックの中でメソッドをレシーバなしで呼べるようにするために、この仕組みを使っています。routes.rb の get や、設定ファイルの config がその例です。この節の後半と次の節で確かめます。

self を別のオブジェクトに切り替えてブロックを実行するメソッドには、instance_exec を含めて次の3つがあります。

obj.instance_eval { ... }：self を obj にしてブロックを実行します。中で def すると、obj の特異メソッド（その1つのオブジェクトだけに定義されたメソッド。第5章「特異メソッドと特異クラス」）になります。

obj.instance_exec(args) { |...| ... }：instance_eval と同じですが、ブロックに引数を渡せます。

Klass.class_eval { ... }（別名 module_eval）：self を Klass にしてブロックを実行します。中で def すると、Klass のインスタンスメソッドになります。クラスを再オープン（定義済みのクラスにもう一度 class 〜 end を書いてメソッドを足すこと）するのと同じ効果です。

Widget には @secret を外から読むためのメソッドがありません。それでも w.instance_eval { @secret } が 42 を返すのは、ブロックの中の self が w になり、@secret が w のインスタンス変数を指すからです。instance_exec の行では、引数の 8 がブロックの引数 n に入り、42 + 8 で 50 になります。

残りの3組はブロックの中で def したメソッドがどこに定義されるかを比べています（図 6-5）。w.instance_eval の中で定義した only_me は w だけが持つメソッドで、w.singleton_methods に出ます。別に作った Widget のインスタンスからは呼べません。図の #<Class:w> は w の特異クラスで、特異メソッドの定義先になるクラスです。

図 6-5 self とメソッドの定義先instance_eval はレシーバの特異クラスに、class_eval はレシーバのクラス自身に def の結果を定義する。

instance_eval と class_eval は、どちらもブロック内の self をレシーバにします。違いは def したメソッドの定義先です。Widget.instance_eval では Widget の特異クラスに定義されるのでクラスメソッドになり、Widget.class_eval では Widget 自身に定義されるのでインスタンスメソッドになります。

これらのメソッドはブロックの代わりに文字列を受け取ることもできます（class_eval "def foo; end"）。Rails はメソッドを生成するときに文字列版の class_eval をよく使います。その理由は第8章「define_method と文字列の class_eval：メソッドを作る」で説明します。

設定ファイルの configure のブロック

アプリケーションのファイルにも、self を切り替えて実行されるブロックがあります。config/environments/development.rb などの環境ごとの設定ファイルは、次の形をしています。

config/environments/development.rb（rails new が作るファイルの形。一部を省略）

ブロックの中の config はローカル変数としてどこにも代入されておらず、レシーバを省略したメソッド呼び出しです。どのオブジェクトの config が呼ばれるのかを、configure の実装で確かめます。

railties/lib/rails/railtie.rb（254〜256行）

Rails.application はアプリケーション全体を表すオブジェクトです。そのクラスは Rails::Railtie を継承しているので、この configure が呼ばれます。

def configure(&block) の &block は、development.rb に書いたブロックを Proc として受け取ります。

instance_eval(&block) は、レシーバを省略しているので self（Rails.application）に対する呼び出しです。受け取った Proc をブロックとして渡し、self を Rails.application にして実行します。

# :nodoc: はこのメソッドを API の説明書に載せないことを示すコメントで、動作には関係しません。

ブロックの中の self は Rails.application なので、config.eager_load = false は Rails.application.config.eager_load = false と同じ呼び出しになります。設定ファイルの中で config に続けて書ける項目を調べるときは、Rails.application.config が返すオブジェクトのメソッドを調べます。

## Rails の DSL でブロックが実行される仕組み（dsl）

DSL（ドメイン固有言語）は、特定の用途の内容を短く書けるように作った書き方です。Rails では、routes.rb に書くルーティングの定義や、モデルに書く has_many・scope などが DSL に当たります。 Rails の DSL は Ruby のメソッド呼び出しでできています（第8章「宣言の形で書く Rails の DSL」）。

routes.rb の get は、Ruby 言語に最初からある予約語ではなく、Rails が用意するメソッドです。draw do ... end のブロック内で get を呼べるのは、Rails がそのブロックを、ルートを定義するためのオブジェクトを self にして実行するからです。 一方、scope :published, -> { where(published: true) } では、検索条件を作る処理を lambda として渡します。

whereは SQL をすぐには実行せず、条件を持ったオブジェクトを返します。このオブジェクトを Relation と呼びます。 Relation は検索の条件や並び順を集めておき、結果が必要になったときに SQL を組み立てて実行します（第22章「Relation は SQL をすぐに実行しない」）。

bin/rails runner で実行（デモのアプリ）

DSL に渡したブロックを読むときは、2つのことを確かめます。1つは、メソッドがブロックをすぐに実行するのか、保存して後で実行するのかです（「Rails でブロックを書く場面」の節）。 もう1つは、どのオブジェクトを self にしてブロックを実行するのかです。この2つが分かれば、DSL の短い記述を通常の Ruby のメソッド呼び出しとして追えます。 この節では、routes.rb、scope、has_many の3つの例で確かめます。

routes.rb：Mapper を self としてブロックを実行する

config/routes.rb の Rails.application.routes.draw do ... end に渡したブロックの中では、get や resources をレシーバなしで呼べます。これは、Rails が Mapper（ルートの定義を受け付けるオブジェクト）を self として、そのブロックを instance_exec で実行しているからです。

Rails.application.routes は、ActionDispatch::Routing::RouteSet というクラスのオブジェクトを返します。draw はこのクラスのメソッドで、受け取ったブロックを同じクラスの eval_block に渡します。ブロックを実行しているのは eval_block なので、その実装を読みます。

actionpack/lib/action_dispatch/routing/route_set.rb（472〜479行）

引数の block には routes.rb に書いた do … end のブロックが Proc として入っています。

mapper = Mapper.new(self) は、Mapper のオブジェクトを作ります。ここの self は RouteSet で、Mapper はルートを登録する先としてこの RouteSet を受け取ります。

if default_scope はすべてのルートに共通で付ける指定を RouteSet に設定している場合の分岐です。モデルに書く default_scope とは別のものです。設定していなければ nil なので、else の行に進みます。設定している場合に呼ばれる with_default_scope も、その中で同じ instance_exec(&block) を実行します。

mapper.instance_exec(&block) は、Proc をブロックとして渡し、self を mapper にして実行します。routes.rb のブロックの中に書いた resources :articles は、mapper.resources(:articles) と同じ呼び出しになります。

図 6-6 はこの流れを routes.rb から順にたどったものです。右の列を上から下へ読むと、ブロックが draw、eval_block、instance_exec の順に渡されます。左へ戻る矢印は instance_exec が routes.rb のブロックの中身を実行することを表しています。

図 6-6 routes.draw のブロックが実行される流れブロックは routes.rb で作られたクロージャのまま、self だけが Mapper のインスタンスに切り替わって実行される。

routes.rb で使えるメソッドを調べるときは、Mapper のメソッドを探します。routes.rb でメソッド名を書き間違えたときの例外のメッセージも、末尾が for an instance of ActionDispatch::Routing::Mapper になります。この部分は、メソッドを探した相手が Mapper のオブジェクトだったことを表しています。

同じ仕組みを、小さな例で再現すると次のようになります。

この例の draw が Rails の eval_block に、RouteMapper が Mapper に当たります。ブロックの中の get は self になった mapper の get メソッドを呼び、@routes に文字列を1つずつ足します。draw は最後に mapper.routes を返すので、戻り値は足された2つの文字列の配列です。

2つ目の get では、ブロックの外のローカル変数 prefix を使えています。instance_exec が切り替えるのは self だけで、ブロックが外側のローカル変数を参照する性質は変わりません。routes.rb でも、ブロックの中で作ったローカル変数を、入れ子の resources のブロックの中から使えます。

scope：Relation を self としてブロックを実行する

scope は、渡されたものが呼び出し可能（call を持つ）かどうかを最初に検査します。

activerecord/lib/active_record/scoping/named.rb（154〜157行）

scope :published, -> { … } と書いた場合、引数の name は :published、body は2番目に渡した lambda です。body.respond_to?(:call) は body が call メソッドを持つかどうかを返します。持たなければ、ArgumentError を発生させて scope の実行をやめます。

scope :published, where(published: true) と書くと、クラスの読み込み時に where を実行し、その戻り値を scope に渡します。 この戻り値は、検索条件や並び順を保持する Relation オブジェクトで、call を持たないためエラーになります。-> { where(published: true) } と書けば、where を実行する処理を lambda として渡せるので、スコープを呼ぶたびに条件を組み立てられます。

次に、この lambda を実行するときの self と、where の呼び出し先を確認します。「スコープゲート：新しいスコープが作られる場所」の節で引用した scope の実装は、all._exec_scope(*args, &body) を呼んでいました。

この呼び出しは、scope が定義したクラスメソッド（Article.published）の本体にあります。all は Article のすべての行を対象にした Relation を返すメソッドです。*args は Article.published に渡した引数で、&body は scope に渡した lambda をブロックとして渡す指定です。つまり _exec_scope は、Article.all が返した Relation に対して、lambda をブロックとして付けて呼ばれます。_exec_scope は次のとおりです。

activerecord/lib/active_record/relation.rb（566〜572行）

(...) は受け取った引数とブロックをすべてそのまま転送する記法です。つまり instance_exec(*args, &body) が実行され、lambda の中の self は Relation（Article.all）になります。where は Relation のメソッドとして呼ばれます。|| self により、lambda が nil や false を返した場合は、条件を加えない Relation がそのまま返ります。

残りの行は次のように読みます。

@delegate_to_model = true と、ensure の下の @delegate_to_model = false は、インスタンス変数 @delegate_to_model を lambda の実行中だけ true にします。ensure の下の行は、途中で例外が起きても必ず実行されます。この変数は、次の節の末尾の注意書きにある、モデルのクラスメソッドへの転送で使われます。

_scoping(nil, registry) { … } の _scoping は、渡したブロックを実行してその値を返すメソッドです。実行の前後で、モデルごとに記録している「現在のスコープ」という値を入れ替えて元に戻します。前の行の registry はその記録を持つオブジェクトです。lambda の self を決めているのは、ブロックの中の instance_exec(...) のほうです。

スコープの lambda が引数を取る場合も、同じ経路で読めます。たとえば scope :published_after, ->(time) { where("published_at > ?", time) } と書いて Article.published_after(1.week.ago) を呼ぶと、引数は *args で受け取られ、instance_exec(*args, &body) を通って lambda の引数 time に入ります。self は同じく Relation なので、where は Relation のメソッドとして呼ばれます。

has_many のスコープ：引数の数で実行方法を変える

Article モデルの has_many :comments は、記事が複数のコメントを持つことを宣言し、article.comments でその記事のコメントを読めるようにします。このようなモデルどうしのつながりを関連と呼びます。has_many :comments, -> { order(:created_at) } のように lambda を付けると、関連で読み込むコメントに条件や並び順を付けられます。Rails は、この lambda の引数の数（arity）を見て、実行方法を変えています。

activerecord/lib/active_record/associations/builder/association.rb（53〜59行）

引数の scope は、has_many の2番目の引数に書いた lambda です。モデルの scope メソッドのことではなく、同じ名前の変数です。arity は Proc や lambda が受け取る引数の数を返します。

arity は引数の数を返す

if scope && scope.arity == 0 は、lambda が渡されていて、その引数が0個の場合です。has_many に lambda を書かなかったときは scope が nil なので、else に進みます。

proc { instance_exec(&scope) } は、新しい通常の Proc を作って返します。この Proc は、実行されたときの self（関連を読み込むときは Relation）を self にしたまま、元の lambda を引数なしで実行します。

else の scope は引数を取る lambda（または nil）をそのまま返します。

引数のない lambda だけを通常の Proc で包む理由は、関連を読み込むときの呼び出し方にあります。関連を読み込むとき、Rails は relation.instance_exec(owner, &scope) の形でスコープを実行します（activerecord/lib/active_record/reflection.rb の scope_for）。owner は関連の持ち主であるモデルのインスタンスで、article.comments なら article です。つまり、スコープには必ず引数が1つ渡されます。

引数を取らない lambda をこの形で直接実行すると、引数が1つ多いので ArgumentError になります（「Proc と lambda の違い」の節）。通常の Proc は余分な引数を使わずに処理を続けるので、包んだ Proc は owner を渡されても実行できます。そして、中の instance_exec(&scope) が元の lambda を引数なしで実行します。

次の図は、has_many に書いた lambda が build_scope を通って保存され、関連を読み込むときに実行されるまでを、引数の数で左右に分けたものです。上から順に、has_many に書いた lambda、build_scope の分岐、保存されるもの、関連を読み込むときの呼び出し、lambda の実行され方を並べています。

has_many のスコープを arity で分けて実行する模式図です。実線の矢印は処理の流れを表します。scope_for の scope に入るのは build_scope が返したものです。has_many に lambda を書かなかったとき（scope が nil）も右の分岐に進みますが、図では省略しています。

引数のない lambda は通常の Proc で包まれ、Relation を self として実行されます。->(article) { where(...) } のように引数を1つ取る lambda はそのまま保存され、関連を読み込むときにモデルのインスタンスを引数として受け取ります。Proc の arity で引数の数が分かるので、Rails は書き方を区別できます。

## self を切り替えるブロックの注意点（pitfalls）

instance_exec で実行されるブロックでは、ローカル変数は外側のものが見えますが、self は切り替わります。インスタンス変数は self のものを指すので、外側のインスタンス変数は見えなくなります。

次の例は前の節の小さな例で定義した RouteMapper と draw をそのまま使います。draw はブロックを、self を RouteMapper のインスタンスにして実行するメソッドでした。Page クラスのメソッドの中から draw を呼び、ブロックの中で Page のインスタンス変数とメソッドを使ってみます。

build のブロックの中の @title は、self になった mapper のインスタンス変数として読まれます。mapper は @title を持たないので nil になり、パスは "/" だけになりました。例外は出ないので、戻り値を確かめないと気付けません。build2 は draw を呼ぶ前に @title をローカル変数 t に入れています。ローカル変数はブロックの中からも見えるので、タイトルが入りました。

外側のオブジェクトのメソッドをレシーバなしで呼んだ場合も同じで、メソッドは self になったオブジェクト（routes.rb なら Mapper、scope の lambda なら Relation）から探されます。同じ RouteMapper と draw で確かめます。

ブロックの中から外側のオブジェクトのメソッドを呼ぶ

build3 のブロックの中の path は、self になった mapper のメソッドとして探され、見つからないので NameError になりました。メッセージの末尾の for an instance of RouteMapper は、名前を探した相手が Page ではなく RouteMapper のインスタンスだったことを表しています。build4 は外側の self をローカル変数 page に入れ、page.path とレシーバを書いて呼んでいます。

Rails のブロックの中で「定義したはずのメソッドが見つからない」というエラーが出たときは、メッセージの for の後ろに書かれたクラスを読みます。そこが自分のクラスと違い、Mapper や Relation などになっていれば、そのブロックは self を切り替えて実行されています。self を切り替えるブロックの中で外側の値やメソッドを使いたいときは、build2 や build4 のように、ブロックの前でローカル変数に入れてから参照します。

注意

スコープの lambda の中で、モデルのクラスメソッドを呼べるのは、Relation が見つからないメソッドをモデルクラスに転送する仕組み（_exec_scope の @delegate_to_model など）があるからです。この転送の仕組みは第22章「スコープとクラスメソッドの委譲」で扱います。

## まとめ（summary）

ブロックはメソッドを呼ぶときに渡すコードのまとまりで、do … end か { … } で書きます。each や map は要素ごとにブロックを実行し、map はブロックの値を集めます。

Rails の transaction・respond_to はブロックをすぐに1回実行し、routes.rb の draw は読み込むときに1回実行し、before_action はブロックを保存してアクションの前に毎回実行します。

ブロックの中からは外のローカル変数を読み書きできますが、ブロックの中で作った変数は外から使えません。def の中からは外のローカル変数が見えません。

ブロックは yield で実行します。&block で受けると Proc オブジェクトになり、保存して後で呼べます。

通常の Proc と lambda はどちらも処理を保存して call で実行できます。lambda は引数の数を検査し、中の return は lambda の実行だけを終了します。通常の Proc の return はその Proc を作ったメソッドを終了します。

ブロックはクロージャで、作られた場所のローカル変数そのものを参照します。class・module・def は新しいスコープを作り、外側のローカル変数を見えなくします。

instance_eval・instance_exec はレシーバを self にしてブロックを実行し、class_eval はレシーバ（クラス）自身にメソッドを定義する状態でブロックを実行します。

routes.rb のブロックは Mapper を self として、scope の lambda は Relation を self として instance_exec されます。has_many のスコープは lambda の arity で実行方法が変わります。

self が切り替わるブロックでは、外側のインスタンス変数とメソッドは見えません。ローカル変数に移してから使います。
