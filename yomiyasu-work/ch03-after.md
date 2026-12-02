# モジュールと特異クラス

コントローラーは、自分のファイルに定義されていないメソッドも呼べます。親クラスから受け継ぐ場合と、複数のクラスでメソッドを共有する場合を比べ、同じ名前のメソッドがあるときの呼び出し順を追います。

- 親クラスやモジュールからどのメソッドを使えるか、ancestors の表示から読み取れる

- include と prepend で呼び出し順がどう変わり、super がどの定義へ進むかを説明できる

- 記事1件に対する呼び出しと Article クラスに対する呼び出しを区別し、クラスメソッドの定義場所を調べられる

## 継承でメソッドを受け継ぐ（inheritance）

Rails のコントローラーのファイルは、class ArticlesController < ApplicationController のように始まります。この < は継承（inheritance）を表します。class A < B と書くと、クラス A はクラス B に定義されたメソッドを使えるようになります。B を A のスーパークラス（superclass）、A を B のサブクラス（subclass）と呼び、親クラス、子クラスとも呼びます。

Rails のコントローラーをまねた小さな例で、親クラスのメソッドを子クラスから呼ぶ場合と、親と子に同じ名前のメソッドがある場合を確かめます。BaseController は Rails が用意する親クラスの代わり、PostsController はアプリケーションで書くコントローラーの代わりです。

inherit.rb

実行結果（Ruby 4.0.9）

PostsController には render を定義していませんが、index の中の render("記事の一覧") は親クラス BaseController の render として実行されました。greeting は両方のクラスに定義されているので、子クラス PostsController の定義が使われます。子クラスの greeting の中の super は、親クラスにある同じ名前のメソッドを呼びます。ここでは BaseController の greeting が返した「ようこそ」に、「（記事のページ）」を付け足しています。super を使うと、親クラスの処理を書き写さずに、その結果に子クラスの処理を加えられます。

c.index を呼ぶと、Ruby はまず c のクラスの PostsController で index を探します。見つからなければ親クラスの BaseController、その親の Object…と順にたどり、最初に見つかった定義を実行します（図 5-1）。ancestors は、この探す順番を配列で返します（第4章「メソッド探索」）。superclass が返すのは、すぐ上の親クラス1つだけです。

BaseController のように親を書かずに定義したクラスの親クラスは、Object になります。ancestors の末尾の Object・Kernel・BasicObject は Ruby に最初からあるもので、Kernel には puts や p のように、どのクラスの中でも呼べるメソッドが定義されています。BasicObject はすべてのクラスの最上位にあるクラスです（第4章「Object・Kernel・BasicObject」）。Kernel はクラスではなく、次の節で説明するモジュールです。

デモのアプリのクラスでも、親クラスをたどりました。

bin/rails runner で実行（デモのアプリ）

rails new で作ったアプリケーションでは、コントローラーは ApplicationController を継承し、ApplicationController は Rails の ActionController::Base を継承します。モデルも同じ形で、Article は ApplicationRecord を、ApplicationRecord は ActiveRecord::Base を継承します。すべてのコントローラーで使う処理は ApplicationController に、すべてのモデルで使う処理は ApplicationRecord に書けば、継承によってそれぞれのクラスから呼べます。 Article.superclass の表示の (abstract) は、ApplicationRecord が抽象クラスであることを表します。抽象クラスはほかのクラスに継承されるためだけに作るクラスで、ApplicationRecord には対応するテーブルがありません。

ArticlesController では、HTML と JSON のどちらを返すかを選ぶ respond_to や、Cookie を読み書きする cookies も呼べます。これらはどこに定義されているのでしょうか。instance_method(:名前).owner は、そのメソッドを定義しているクラスやモジュールを返します（第2章「メソッドの定義場所を調べる」）。

bin/rails runner で実行（デモのアプリ）

1行目と2行目のとおり、respond_to の定義元は ActionController::MimeResponds、cookies の定義元は ActionController::Cookies で、どちらも図 5-1 の右側に並ぶクラスではありません。3行目は ActionController::Base の ancestors に69個が並ぶことを示しています。4行目の select は配列の要素を1つずつブロックに渡し、ブロックが真を返した要素だけを集めます。ここでは instance_of?(Class) でクラスだけを取り出し、結果は5つでした。残りの64個はモジュールです。

継承では親クラスを1つしか指定できません。そこで Rails は、Cookie の読み書き、HTML と JSON の切り替え、リダイレクトのような機能を別々のモジュールとして作り、それらを ActionController::Base に組み込んでいます。次の節では、モジュールの作り方と組み込み方を確かめます。

図 5-1 継承とメソッドを探す順番左は inherit.rb の PostsController、右はデモのアプリで superclass をたどった結果（Rails 8.1.4.1）。

## モジュールを include してメソッドを共有する（module-include）

モジュール（module）はメソッドをまとめて名前を付けたものです。module 名前 … end の中にメソッドを定義し、クラスの本体に include モジュール名 と書くと、そのクラスのインスタンスからモジュールのメソッドを呼べます。継承と違って、1つのクラスに複数のモジュールを include でき、親子の関係が無いクラスどうしでも同じモジュールを使えます。

次の例では、利用者を表す User と店を表す Shop の両方に、自己紹介の文を返す hello を持たせます。2つのクラスに親子の関係はありません。

module_share.rb

実行結果（Ruby 4.0.9）

User と Shop には継承の関係がありませんが、どちらのインスタンスからも Greeting の hello を呼べました。hello の中の name は、hello を呼んだインスタンスの name メソッドを呼ぶので、User では「田中」、Shop では「Ruby書店」になります。

ancestors を見ると、include したモジュールがクラスのすぐ後ろに入っています（図 5-2）。User のインスタンスで hello を探すと、User には無く、次の Greeting で見つかります。include はモジュールのメソッドをクラスにコピーするのではなく、メソッドを探す順番にモジュールを加えます。include? はモジュールが ancestors に入っているかを返します。owner が Greeting を返したことから、include した後も hello の定義元は Greeting のままだと分かります。

ActionController::Base も同じ書き方で機能ごとのモジュールを include しています。

actionpack/lib/action_controller/base.rb（272〜289行）

前の節で owner として出てきた MimeResponds と Cookies が、ここで include されています。base.rb のこの部分は module ActionController の中に書かれているので、ActionController:: を省略できます（この書き方は「モジュールの2つの用途」の節で説明します）。ArticlesController のインスタンスで respond_to を呼ぶと、Ruby は ArticlesController、ApplicationController、ActionController::Base の順に探し、その後ろに並ぶモジュールの中で MimeResponds の respond_to を見つけます。モデルの ActiveRecord::Base も同じで、保存、バリデーション（保存の前に値を検査する機能）、コールバック（保存などの前後に自動で呼ばれる処理）を、それぞれ Persistence・Validations・Callbacks というモジュールに分けて include しています。

図 5-2 include したモジュールの位置左は module_share.rb の実行結果、右はデモのアプリでの ActionController::Base.ancestors の一部（Rails 8.1.4.1）。

## クラスに対して呼ぶメソッド（class-method-intro）

Rails のコードには Article.find(1) や Article.where(...) のようにクラスの名前に続けて呼ぶメソッドと、article.title や article.save のように、find などで取り出したインスタンスに対して呼ぶメソッドがあります。クラスに対して呼ぶものをクラスメソッド（class method）、インスタンスに対して呼ぶものをインスタンスメソッド（instance method）と呼びます。ここまでの2つの節で扱ったメソッドは、すべてインスタンスメソッドです。

class_method.rb

実行結果（Ruby 4.0.9）

def self.table のように、メソッド名の前に self. を付けて定義すると、クラスメソッドになります。クラスの本体では self はそのクラス自身（ここでは Book）を指すので（第4章「self の決まり方」）、def self.table は Book に対して呼ぶ table を定義します。Book.table はクラスに対して呼べますが、インスタンスに対しては呼べません。title はその逆です。エラーの文の for class Book はクラスに対して呼んだこと、for an instance of Book はインスタンスに対して呼んだことを表しています。singleton_methods はクラスメソッドの名前の一覧を、instance_methods(false) はそのクラス自身に定義したインスタンスメソッドの名前の一覧を返します。

デモのアプリの Article で、クラスメソッドの定義元を調べました。

bin/rails runner で実行（デモのアプリ。表示の一部を省略）

method(:名前).owner は、そのオブジェクトに対して呼べるメソッドの定義元を返します。モデルの本体に書く has_many も、Article というクラスに対して呼ぶクラスメソッドで（第4章「Rails でよく見る Ruby の書き方」）、インスタンスに対しては呼べません。find と has_many の定義元は、どちらも ClassMethods という名前のモジュールでした。前の節の include ではモジュールのメソッドがインスタンスメソッドになりましたが、モジュールのメソッドをクラスメソッドとして加える方法もあり、Rails はそれを使っています（「extend：特異クラスへの include」の節）。

デモの Article には scope :recent, -> { order(published_at: :desc) } と書いてあり、この行で recent というクラスメソッドができます。その定義元は #<Class:Article (...)> と表示されました。これは Article というクラスのためだけに Ruby が用意するクラスで、特異クラスと呼びます。#<Class:名前> という表示は「その名前のクラスの特異クラス」と読みます。Article の後ろの括弧は Rails がモデルの表示に付け足す部分で、ここでは中身を (...) と省略しています。クラスメソッドが特異クラスに定義される仕組みは、「特異メソッドと特異クラス」と「クラスメソッドの実体」の節で説明します。

この章ではここまでの3つの節で見た継承、モジュールの include、クラスメソッドを詳しく扱います。モジュールが ancestors のどこに入るか、super が次にどこを探すか、クラスメソッドがどこに定義されるかを順に確かめます。最初に、モジュールの2つの用途を整理します。

## モジュールの2つの用途（module-basics）

「モジュールを include してメソッドを共有する」の節では、User と Shop で hello を共有するためにモジュールを使いました。 モジュールにはもう1つ、クラスの名前を区別する使い方があります。

Ruby では、同じ名前でclass Reportを2回書くと、2回目は新しいクラスにならず、1回目の Report にメソッドを書き足す意味になります（第4章「クラスの再オープンと Rails のコア拡張」）。 次の例の2つの Report をモジュールに入れずに書くと、2回目の title が1回目の title を置き換え、Report は1つしか残りません。 管理者向けの集計と公開用の集計を、どちらも Report という名前で別々に作るには、それぞれを別のモジュールの中に定義します。

モジュールで名前を区別する（Ruby 4.0.9 で実行）

::は、モジュールの中に定義したクラスや定数（大文字で始まる名前に入れた値）を指定する書き方で、Admin::Reportは「Admin の中の Report」と読みます。 Rails のActiveRecord::BaseとActionController::Baseはどちらも Base という名前のクラスですが、ActiveRecord と ActionController という別々のモジュールの中にあるので区別できます。

ここまでに見たモジュールの2つの使い方には、それぞれ名前があります。

名前空間（namespace）：ActiveRecord::Base の ActiveRecord のように、クラスや定数をモジュールの中に入れて、名前の衝突を防ぐ使い方です。

Mix-in：include などでクラスに組み込み、モジュールのメソッドをそのクラスのインスタンスのメソッドとして使えるようにする使い方です。

モジュール（module）は、メソッドや定数をまとめたものです。クラスと違って、new でインスタンスを作ることも、class A < M のように継承することもできません。クラスはすべて Class クラスのインスタンスで、Class は Module のサブクラスです（第4章「クラスもオブジェクトである」）。クラスは、インスタンスを作る機能と継承の機能を持つモジュールとも言えます。

Rails では両方の使い方をしています。ActiveRecord や ActionController は名前空間で、Rails のクラスをその中にまとめています。一方、「継承でメソッドを受け継ぐ」の節で見た ActionController::Base の ancestors に並ぶ64個のモジュールは、Mix-in として組み込まれたものです。モデルの側も同じで、Article の ancestors には、保存、バリデーション、コールバックといった機能ごとのモジュールが、ActiveRecord::Base の後ろに65個並びます（第4章「Rails のモデルで ancestors を確かめる」）。

## include の挿入位置（include）

「モジュールを include してメソッドを共有する」の節で見たとおり、include したモジュールは ancestors のクラスのすぐ後ろに入ります。 ActionController::Base のように1つのクラスに多くのモジュールを include すると、同じ名前のメソッドを複数のモジュールが定義していることがあります。 そのときにどの定義が実行されるかは、ancestors の並び順で決まります。

この節では1つのクラスに複数のモジュールを include したときの並び方と、モジュールとクラスに同じ名前のメソッドがあるときにどちらが先に見つかるかを確かめます。

複数のモジュールを include すると、後から include したものほどクラスに近い位置に入ります。次の例では、Post に Publishable と Searchable を順に include します。どちらのモジュールも publish という同じ名前のメソッドを定義しています。

take(4) は配列の先頭から4つを取り出すメソッドで、ここでは ancestors の先頭だけを表示するために使っています。後から include した Searchable が、先に include した Publishable より前に並んでいます。

次の図は上のコードの include を上から順に実行したときの ancestors を、左の列から並べたものです。新しく include したモジュールは、どの列でも Post のすぐ後ろに入ります。

include を1行ずつ実行したときの ancestorsObject より後ろの Kernel と BasicObject は省略しています。

Post.new.publish では、まず Post で publish を探します。定義が無いので次の Searchable を探すと見つかります。Searchable#publish（Searchable に定義された publish を表す書き方）の中の super は、ancestors で次にある Publishable の publish を呼びます。

include したモジュールはクラスより後ろにあるので、クラス自身に同じ名前のメソッドを定義すると、クラスのメソッドが先に見つかります。モデルで save などのメソッドを定義すると ActiveRecord の定義を上書きでき、その中で super を呼べば元の処理を実行できるのは、このためです。

## prepend：クラスより先に探されるモジュール（prepend）

すでにあるメソッドの前後に、処理を書き足したいことがあります。 たとえば、あるクラスの save の前後にログを出したい場合です。 save の中身は書き換えず、元の save はそのまま実行したいとします。

include したモジュールに同じ名前の save を書いても、この目的は果たせません。 モジュールはクラスの後ろに入るので、クラスにある save が先に見つかり、モジュールの save は実行されないからです。prependは、モジュールをクラスより前に入れる組み込み方です。 モジュールの save が先に実行され、その中のsuperでクラスの save を呼べるので、保存前のログ、元の save、保存後のログの順に実行できます。

includeとprependのどちらで組み込んでも、モジュールに書くメソッドは同じです。 違うのは、ancestors の中でモジュールが入る位置だけです。

次の例では、Draft の save の前後にメッセージを表示する Logging を、Draft に prepend します。

Draft.ancestors の先頭は Logging で、Draft はその次です。Draft.new.save を呼ぶと、Ruby は先頭の Logging で save を見つけて実行します。Logging の save は「保存前」を表示し、super で次の Draft の save を呼びます。Draft の save が返した :ok を result に入れ、「保存後」を表示してから、同じ値を返します。コメントに書いた出力の3行は、この順に対応しています。

図 5-3 include と prepend の挿入位置include したモジュールはクラスの後ろ、prepend したモジュールはクラスの前に入る。

上の例の prepend Logging を include Logging に変えると、ancestors は [Draft, Logging, Object] になります。Draft の save が先に見つかるので、Logging の save は実行されず、「保存前」も表示されません。既存のクラスのメソッドに前後の処理を追加したい場合は prepend を使います。

あるメソッドを呼んだとき、クラスに書いた定義より先に別の処理が実行されているように見える場合は、gem などが prepend したモジュールが無いかを確かめます。ancestors でクラスより前に並んでいるモジュールが、prepend されたモジュールです。instance_method(:名前).owner は最初に見つかる定義の定義元を返し、super_method はその定義の中の super が呼ぶ次の定義を返します（第2章「メソッドの定義場所を調べる」）。

上の Draft で、save の定義元を順に調べる

Rails では、非推奨（deprecated。将来のバージョンで削除する予定であること）になったメソッドに警告を追加する処理で prepend が使われています。対象のメソッドと同じ名前のメソッドを持つモジュールを作り、警告を出してから super で元のメソッドを呼びます。引用の中の define_method は、名前を指定してメソッドを定義するメソッドです（第8章「define_method と文字列の class_eval：メソッドを作る」）。次の引用では、モジュールを作る行、その中にメソッドを定義する行、prepend する行の3つを確かめます。

activesupport/lib/active_support/deprecation/method_wrappers.rb（53〜64行）

この引用は deprecate_methods(target_module, *method_names) というメソッドの後半です。target_module は警告を付ける対象のクラスかモジュール、method_name は対象のメソッドの名前（シンボル）です。引用したのは、target_module にその名前のメソッドがまだ定義されていない場合に実行される分岐です。すでに定義されている場合は、手前の43〜51行が、警告を出してから元の処理を呼ぶメソッドに定義し直します。

mod ||= Module.new：名前の無い新しいモジュールを作り、変数 mod に入れます。||= は mod が nil のときだけ代入するので、対象のメソッドが複数あっても、作るモジュールは1つです。

mod.module_eval do … end：self を mod にしてブロックを実行します（第6章「self を切り替えてブロックを実行する」）。そのため、ブロックの中の define_method は mod にメソッドを定義します。

define_method(method_name) do |*args, &block| … end：対象と同じ名前のメソッドを定義します。*args は呼び出しのときに渡された引数のすべて、&block は渡されたブロックです。

deprecator.deprecation_warning(method_name, message)：DEPRECATION WARNING: で始まる警告を出します。

super(*args, &block)：受け取った引数とブロックをそのまま渡して、ancestors で mod より後ろにある同じ名前のメソッドを呼びます。mod は最後の行で target_module の手前に入るので、次に探されるのは target_module と、その後ろに並ぶクラスやモジュールです。

ruby2_keywords(method_name)：*args で受け取ったキーワード引数を、super に渡すときにもキーワード引数として渡すための指定です。

target_module.prepend(mod) if mod：mod が作られていれば、target_module に prepend します。prepend はメソッドなので、クラスの本体の外からもレシーバを付けて呼べます。

alias_method による包み込みとの違い

alias_method で save の前に処理を足す

prepend が使えるようになる前は、上の例のように、元のメソッドに別名を付けてから同じ名前で再定義する方法（alias_method）が使われていました。ancestors は変わらず、Memo に save_without_log というメソッドが1つ増えます。この方法は、複数の gem が同じメソッドを包むと別名が衝突しやすく、包んだ順序も追いにくいものでした。prepend では包み込みの順序が ancestors にそのまま表れるので、ancestors と super_method で確認できます。

## super は ancestors の次から探す（super）

「継承でメソッドを受け継ぐ」の節では、子クラスの greeting の中のsuperで、親クラスの greeting を呼び、その戻り値に文字列を付け足しました。 その例では、次に見つかる定義が親クラスにありました。クラスとその親クラスの間にモジュールが入っていると、次の定義がモジュールにある場合もあります。 この節ではその場合の呼ばれ方と、super に引数を渡す書き方を確かめます。

super を実行すると、Ruby は次の手順で呼び出す定義を決めます。

メソッドを呼ばれたオブジェクト（レシーバ。obj.foo の obj）のクラスの ancestors を取り出します。

その中から、いま実行しているメソッドを定義しているクラスかモジュール（owner）を見つけます。

owner より後ろの要素から同じ名前のメソッドを探し、最初に見つかった定義を呼びます。

そのため、super が親クラスのメソッドを呼ぶとは限りません。クラスと親クラスの間にモジュールがあれば、そのモジュールのメソッドが呼ばれます。

super に渡す引数は書き方で変わります。

super（括弧も引数もなし）：いまのメソッドが受け取った引数をそのまま渡します。ブロックも渡されます。

super()：引数を渡しません（ブロックは渡されます）。

super(a, b)：指定した引数を渡します。

次の例では、名前を受け取って挨拶の文字列を返す greet を、Base・Loud・Trim の3か所に定義します。Loud は戻り値を大文字にし、Trim は名前の前後の空白を取り除きます。Child は Base を継承し、Loud と Trim を include します。

図 5-4 super による呼び出しと戻り値黒の矢印が呼び出し、青の矢印が戻り値。各メソッドは super の前後に自分の処理を加えている。

図 5-4 を上から順に見ます。図の Trim#greet は「Trim に定義された greet」を表す書き方です。

Child に greet の定義は無いので、ancestors で次にある Trim の greet が実行されます。引数は " ruby " と polite: true です。

Trim の greet は name.strip で前後の空白を取り除き、super("ruby", polite: true) にあたる呼び出しをします。いま実行しているメソッドの定義元は Trim なので、Ruby は Trim より後ろの Loud から greet を探します。

Loud の greet は括弧なしの super なので、受け取った引数をそのまま渡します。Loud の次にある Base の greet が呼ばれます。

Base の greet は "こんにちは、rubyさん" を返します。Loud はその戻り値に upcase を呼んで "こんにちは、RUBYさん" を返し、Trim はそれをそのまま返します。

Child の親クラスは Base ですが、Trim の中の super が呼ぶのは Base ではなく Loud です。super の行き先は、super を書いたモジュールだけを見ても決まりません。そのモジュールを組み込んだクラスの ancestors で決まります。

括弧なしの super と super() の違いでエラーになるのは、受け取る引数の数が親と子で違う場合です。次の例では、子クラスの initialize は引数を1つ受け取り、親クラスの initialize は引数を受け取りません。

super と super() の違い

Kid の super は name を親の initialize に渡すので、引数を受け取らない親の側で ArgumentError になります。エラーの文の given 1 は渡した引数の数、expected 0 は受け取れる引数の数です。super() と書いた Kid2 では親の initialize が引数なしで実行され、@items と @name の両方が設定されています。

第2章「メソッドの定義場所を調べる」で調べた process_action（コントローラーがアクションを実行するときに通るメソッド）の7つの定義が上から順に呼ばれるのも、同じ規則によるものです。ApplicationController.ancestors から process_action を定義しているものだけを取り出すと、その節で並べた7つと同じ順序になります。

bin/rails runner で実行

select のブロックは、ancestors の要素（クラスかモジュール）を1つずつ m に受け取り、その要素自身が process_action を定義しているかを調べます。instance_methods(false) が返すのは public と protected のメソッドだけなので、private のメソッドを private_instance_methods(false) でも調べています。結果の7つは ancestors の順のままです。先頭の ControllerRuntime の process_action が最初に実行され、それぞれの定義が super を呼ぶたびに、次の要素の定義へ進みます。

どのモジュールがどの順で組み込まれるかは、各モジュールを include する順序で決まります。ActionController::Base がモジュールを include する部分は第16章で読みます。

自分のコントローラーやモデルで Rails のメソッドを上書きして super を書いたときも、次に呼ばれる定義は同じ規則で決まります。実際の行き先は、インスタンスに対して method(:名前).super_method を呼ぶと確かめられます（第2章「メソッドの定義場所を調べる」）。

## 特異メソッドと特異クラス（singleton）

クラスにメソッドを定義すると、そのクラスのすべてのインスタンスで使えます。 Ruby では、これとは別に、特定の1つのオブジェクトだけにメソッドを定義することもできます。def obj.greetのように、def の後ろにオブジェクトと「.」を書いて定義します。 同じクラスのほかのオブジェクトには、このメソッドは加わりません。

この書き方は次の節で扱うクラスメソッドの定義def self.tableと同じ形をしています。 Article.find のようなクラスメソッドがどこに定義されているかを調べるために、この節では1つのオブジェクトだけのメソッドがどこに置かれるかを先に確かめます。

このように1つのオブジェクトだけに定義したメソッドを特異メソッド（singleton method）と呼びます。次の例では obj にだけ greet を定義し、同じ Object クラスのインスタンスの other と比べます。

singleton_methods はそのオブジェクトの特異メソッドの名前の一覧を返し、respond_to? はその名前のメソッドを呼べるかを返します。other では false なので、greet は obj だけのメソッドです。

メソッドはクラスに定義されるものでした（第4章）。しかし greet を obj のクラスの Object に定義すると、other からも呼べてしまいます。そこで Ruby は obj のためだけのクラスを用意し、greet をそこに定義します。このクラスを特異クラス（singleton class）と呼びます。特異クラスは obj.class の結果には現れず、singleton_class で取り出せます。

2行目の instance_methods(false) は、特異クラス自身に定義されたメソッドが greet だけであることを示しています。3行目の ancestors では特異クラスが先頭にあり、その次が obj のクラスの Object です。

特異クラスはそのオブジェクトのメソッド探索で最初に探される場所です。obj.class は Object のままですが、探索は特異クラスから始まり、その後に Object へ進みます（図 5-5）。そのため obj.greet は、普通のメソッドと同じ書き方で呼べます。

#<Class:...> は特異クラスを表す表記で、コロンの後ろには、どのオブジェクトの特異クラスかが入ります。上の実行結果と、この章のほかの節に出てくる表示を並べると、次のように読めます。

表示 | 読み方 |

#<Object:0x00007f2b54e186e8> | Object クラスのインスタンス。obj を p で表示したときの形です。0x で始まる部分はオブジェクトを区別するための値で、実行するたびに変わります |

#<Class:#<Object:0x00007f2b54e186e8>> | 上のインスタンス（obj）の特異クラス。コロンの後ろに obj の表示がそのまま入っています |

#<Class:Book> | Book というクラスの特異クラス。Book のクラスメソッドが定義される場所です（次の節） |

#<Class:Article(...)> | Article というモデルのクラスの特異クラス。括弧は Rails がモデルの表示に付け足す部分です（次の節） |

owner の結果や TracePoint の出力にこの表示が出てきたら、コロンの後ろのオブジェクトだけに定義されたメソッドを指している、と読めます。

図 5-5 オブジェクトの特異クラス青の矢印が obj のメソッド探索の始まり。other には特異クラスに定義されたメソッドが無いので、Object から探索する。

## クラスメソッドの実体（class-methods）

「クラスに対して呼ぶメソッド」の節では、def self.tableで Book のクラスメソッドを定義しました。 Ruby ではクラスもオブジェクトで、Book というクラスは Class クラスのインスタンスです（第4章「クラスもオブジェクトである」）。 クラスの本体では self は Book なので、def self.tableはdef Book.tableと書いたのと同じで、Book という1つのオブジェクトだけにメソッドを定義しています。 前の節のdef obj.greetと同じ形です。

インスタンスメソッドを探す順番はArticle.ancestorsで調べられますが、Article.findのようなクラスメソッドを探す順番は別にあります。 この節では、クラスメソッドがクラスの特異クラスに定義されることと、その探す順番を確かめます。

クラスもオブジェクトなので、特異クラスを持ちます。クラスメソッドは、クラスというオブジェクトの特異メソッド、つまりクラスの特異クラスに定義されたメソッドです。次の例では、def self. と、class << self という別の書き方の2通りで Record にクラスメソッドを定義し、子クラスの User から呼びます。

class << self は、self（ここでは Record）の特異クラスを開く構文です。中で def したメソッドは、特異クラスのインスタンスメソッド、つまり Record のクラスメソッドになります。

子クラス User で親のクラスメソッド all を呼べるのは、User の特異クラスの superclass が Record の特異クラスになっているからです。クラスの継承と並行して、特異クラスの継承関係が作られます。User.all の中の table と name は self（User）に対して呼ばれるので、結果は "users" になります。name はクラスの名前を文字列で返すメソッドで、User.name は "User" です。同じ all を Record.all として呼ぶと、self は Record なので "SELECT * FROM records" が返ります。

実行結果の User.method(:all).owner が #<Class:Record> なのは、all を定義した場所が Record の特異クラスだからです。最後の行の User.singleton_class.ancestors は、User のクラスメソッドを探す順番です。User.all を呼ぶと、Ruby は #<Class:User>、#<Class:Record> の順に探し、2番目で all を見つけます。

図 5-6 の左の列は、User から superclass をたどった並びです。右の列はそれぞれのクラスの特異クラスで、User のクラスメソッドはこの列を上から順に探します。横の破線は、左のクラスの特異クラスが右にあることを表します。右の列を下までたどると Class と Module に着きます。User.new や User.name のように、どのクラスに対しても呼べるメソッドは、この Class と Module に定義されています。

図 5-6 クラスと特異クラスの並行する継承User.all の探索は #<Class:User> から始まり、#<Class:Record> で見つかる（青の経路）。

Rails のモデルで確かめる

第2章「実行中の処理を追う」の TracePoint（実行されたメソッドを記録する Ruby の機能）の出力で、published の定義元が #<Class:Article(...)> と表示されていました。scope は、Article の特異クラスにメソッドを定義します。ActiveRecord::Scoping::Named の該当部分を引用します。この引用では、メソッドをどこに定義しているかと、定義したメソッドが呼ばれたときに何を実行するかを確かめます。

引用は scope(name, body, &block) というクラスメソッドの中にあります。モデルに scope :published, -> { where(published: true) } と書くと、name に :published が、body に -> で作った lambda（後で実行する処理をまとめたオブジェクト）が入ります。この行は Article の本体で実行されるので、scope の中の self は Article です。

activerecord/lib/active_record/scoping/named.rb（173〜178行）

singleton_class.define_method(name) は「自分（Article）の特異クラスに、name という名前のインスタンスメソッドを定義する」という意味で、結果として Article.published というクラスメソッドができます。define_method とブロックの扱いは第6章と第8章で説明します。

引用を上から順に読みます。

if body.respond_to?(:to_proc)：body をブロックとして渡せるかを調べています。lambda は to_proc を持つので、-> で書いた scope はこの分岐に入ります。

singleton_class.define_method(name) do |*args| … end：レシーバを省略した singleton_class は self.singleton_class のことで、Article の特異クラスを返します。そこに published という名前のメソッドを定義します。do から end までが、Article.published を呼んだときに実行される処理です。*args は呼び出しのときに渡された引数のすべてです。

scope = all._exec_scope(*args, &body)：all は Article.all のことで、全件を対象にした問い合わせを表すオブジェクト（Relation。第22章「Relation は SQL をすぐに実行しない」）を返します。_exec_scope は、self をその Relation に切り替えて lambda を実行します。そのため、lambda の中の where(published: true) は Relation に対して呼ばれます（第6章「Rails の DSL でブロックが実行される仕組み」）。

scope = scope.extending(extension) if extension：extension は、scope にブロックを渡したときだけ作られるモジュールです。ブロックを渡していなければ nil なので、この行は何もしません。

scope：lambda を実行して得た Relation を返します。これが Article.published の戻り値です。

第2章「実行中の処理を追う」の TracePoint の出力にあった named.rb:174 は、この引用の2行目です。define_method に渡したブロックがメソッドの本体になるので、Article.published を呼ぶと、174行目から実行が始まります。

次の図は上の引用の処理を、scope の行を実行した時点と Article.published を呼んだ時点に分けて並べたものです。左の列で特異クラスに定義した published が、右の列の呼び出しで見つかり、その本体が実行されます。

scope を定義する時点と呼び出す時点青の矢印が Article.published を呼んだときの経路です。引用の extension の行は、scope にブロックを渡していないときは何もしないので省略しています。

Article の特異クラスの ancestors の先頭も見ておきます。

bin/rails runner で実行

#<Class:ActiveRecord::Base> の手前にモジュールが1つあります。これは ActiveRecord::Base の特異クラスに prepend されたモジュールです。特異クラスもクラスなので、include や prepend でモジュールを組み込めます。

先頭の2つは Article と ApplicationRecord の特異クラスです。Rails のモデルのクラスを表示すると、クラス名の後ろに括弧が付きます。テーブルを持つモデルでは Article(id: integer, title: string, …) のようにカラムの一覧が入り、抽象クラスでは (abstract) が入ります。特異クラスの表示にはこの文字列がそのまま入るので、本書ではカラムの一覧を (...) と省略しています。テーブルの情報をまだ読み込んでおらず、データベースにも接続していない時点では、カラムの一覧の代わりに (call 'Article.load_schema' to load schema informations) という文が入ります。

クラスメソッドの定義元を Article.method(:名前).owner で調べたときは、表示を次のように読み分けます。

#<Class:Article(...)>：Article 自身に定義されたクラスメソッドです。app/models/article.rb の def self.、class << self、scope などを探します。

#<Class:ApplicationRecord(abstract)>：ApplicationRecord に定義されたクラスメソッドです。

ActiveRecord::Core::ClassMethods のようなモジュール名：Rails や gem が特異クラスに組み込んだモジュールのメソッドです。source_location でファイルと行を調べます（第2章「メソッドの定義場所を調べる」）。

## extend：特異クラスへの include（extend）

「モジュールを include してメソッドを共有する」の節では、Greeting を User に include して、User.new.helloのようにインスタンスから hello を呼びました。User.helloのようにクラスに対して呼べるようにしたいときは、include の代わりに extend を使います。 「クラスに対して呼ぶメソッド」の節で、find や has_many の定義元は ClassMethods という名前のモジュールでした。 Rails は extend を使って、これらのモジュールのメソッドをクラスメソッドにしています。

extend も include も、モジュールのメソッドを使えるようにする操作です。 include はそのクラスのすべてのインスタンスにメソッドを加え、extend は指定した1つのオブジェクトだけにメソッドを加えます。

obj.extend(M) は、モジュール M を obj の特異クラスに include します。その結果、M のメソッドが obj の特異メソッドとして使えるようになります。

前半は1つの文字列 s だけに extend した例です。+"str" の + は変更できる（凍結されていない）文字列を作ります。凍結された文字列には extend できません。Ruby は引用符で書いた文字列を将来のバージョンで凍結する予定なので、この例では + を付けています。s.hello は呼べるようになり、s の特異クラスには Greeting が include されています。後半はクラス本体で Tool 自身に extend した例です。

最後の行の ancestors では、Greeting が #<Class:Tool> のすぐ後ろに入っています。クラスに include したモジュールがクラスのすぐ後ろに入るのと同じ位置です。Tool の特異クラスの ancestors は Tool のクラスメソッドを探す順番なので（前の節）、Tool.hello と呼ぶと Greeting の hello が見つかります。Tool 自身の ancestors には Greeting が入らないので、Tool.new.hello は NoMethodError になります。

次の図は Tool に対する2つの呼び出しで、メソッドを探す順番を並べたものです。左の列が Tool.new.hello、右の列が Tool.hello の探索で、Greeting は右の列にだけ入っています。

extend したモジュールが入る場所縦の矢印は探索の順序、横の破線は Tool の特異クラスへの参照です。右の列は take(3) で表示した3つまでを描いています。

クラス本体で extend M と書くと、M のメソッドがそのクラスのクラスメソッドになります。Rails のモデルで使う has_many の定義元 ActiveRecord::Associations::ClassMethods も、この形で組み込まれています。実際に Article.singleton_class.ancestors を調べると、このモジュールが含まれています。どのようにして extend されるかは、第8章の ActiveSupport::Concern で説明します。

Rails のソースに base.extend(ClassMethods) が出てきたら、base に入っているクラスに、ClassMethods のメソッドをクラスメソッドとして加えている、と読めます。次の節の例のように、base にはモジュールを include したクラスが入ります。ClassMethods は特別な構文ではなく、普通のモジュールの名前です。

書き方 | モジュールが入る場所 | モジュールのメソッドの使われ方 |

include M | クラスの ancestors の、クラスの直後 | インスタンスメソッド（クラス自身の定義が優先） |

prepend M | クラスの ancestors の、クラスの直前 | インスタンスメソッド（モジュールの定義が優先） |

extend M | レシーバの特異クラスの ancestors | レシーバの特異メソッド（クラスで書けばクラスメソッド） |

## フック：組み込まれたとき・継承されたときの処理（hooks）

include したモジュールのメソッドは、インスタンスメソッドになります。ところが Rails には、モデルに include を1行書くだけで、インスタンスメソッドに加えて、クラスメソッドや scope まで使えるようになるモジュールがあります。複数のモデルで共有するモジュールを置く app/models/concerns で、included do … end と書くモジュールがその例です（第8章「ActiveSupport::Concern の実装」）。include だけではクラスメソッドは増えないので、include されたときに、モジュールの側で追加の処理を実行しています。

Ruby には、モジュールが組み込まれたときや、クラスが継承されたときに自動で呼ばれるメソッドがあります。これらをフック（hook）と呼びます。フックに処理を書いておくと、組み込んだ側や継承した側のクラスに、メソッドを追加したり、初期値を設定したりできます。

フック | 呼ばれる時点 | 引数 |

Module#included | モジュールが include された後 | include したクラス（またはモジュール） |

Module#prepended | モジュールが prepend された後 | prepend したクラス |

Module#extended | モジュールで extend された後 | extend したオブジェクト |

Class#inherited | クラスが継承されたとき（子クラスの本体が実行される前） | 作られた子クラス |

Module#included は「Module クラスのインスタンスメソッド included」を表す書き方です。どのモジュールも Module クラスのインスタンスなので、何も定義しなくても included を持っています。ただし、最初からある included は何もしません。モジュールの側で def self.included(base) のように同じ名前の特異メソッドを定義すると、Ruby は最初からあるものより先にそれを見つけて呼びます。inherited も同じで、継承される側のクラスに def self.inherited(subclass) を定義します。

include の内部：append_features と included

include M を実行すると、Ruby はまず M.append_features(クラス) を呼んで ancestors にモジュールを挿入し、その後で M.included(クラス) を呼びます。両方を定義して順序を確かめると次のようになります。

class Order の後ろのコメント3行が、include Trackable を実行したときの出力です。

1行目：append_features が先に呼ばれます。引数の base は include した側のクラスで、ここでは Order です。この時点では、Order の ancestors に Trackable はまだ入っていません。

2行目：super の後では入っています。def self.append_features は Trackable の特異メソッドです。その中の super は、次に見つかる Module クラスの append_features を呼びます。ancestors にモジュールを挿入する処理は、Module クラスの側にあります。

3行目：その後で included が呼ばれます。base.extend(ClassMethods) は Order.extend(Trackable::ClassMethods) と同じ意味なので、tracked? が Order のクラスメソッドになります。

included の中で base.extend(ClassMethods) を呼ぶ書き方は、「include するだけでインスタンスメソッドとクラスメソッドの両方を追加する」ための定番の書き方でした。ActiveSupport::Concern はこの書き方を簡潔にするためのもので、append_features を上書きして同じことを行います（第8章）。

inherited：子クラスごとの準備

inherited は、子クラスごとに初期値を用意するときに使われます。クラスの本体や def self. の中で @ を付けて作る変数は、クラスというオブジェクトが持つインスタンス変数で、クラスのインスタンス変数と呼びます（第8章「クラスマクロとクラスのインスタンス変数」）。クラスのインスタンス変数は子クラスに引き継がれません。親クラスに入れた値は子クラスからは見えないので、子クラスが作られた時点で、子クラスの側に設定します。

class Invoice < Model を実行した時点で、Ruby は Model.inherited(Invoice) を呼びます。instance_variable_set(:@table_name, 値) は、レシーバのインスタンス変数に値を入れるメソッドです。ここでは Invoice というクラスの @table_name に "invoices" を入れています。Invoice.table_name の中の @table_name は、self である Invoice の変数を指すので、"invoices" が返ります。Model の inherited が呼ばれるのは、Model を継承したクラスが作られたときだけです。Model 自身の @table_name には何も入っていないので、Model.table_name は nil を返します。

ActiveRecord も、モデルのクラスが作られるたびに inherited でキャッシュ（一度作った結果を保存しておき、次から使い回すもの）用のインスタンス変数を初期化しています。次の引用では、作られた子クラスに対して何を呼び、どの変数を設定しているかを確かめます。

activerecord/lib/active_record/core.rb（410〜430行）

このメソッドは ActiveRecord::Core::ClassMethods というモジュールの中にあります。「クラスに対して呼ぶメソッド」の節で find の定義元として出てきたモジュールです。このモジュールのメソッドは ActiveRecord::Base のクラスメソッドになるので、def self.inherited ではなく def inherited と書かれています。

super：ほかのモジュールと Ruby 本体の inherited を先に呼びます。

subclass.initialize_find_by_cache：subclass は作られた子クラスで、class Article < ApplicationRecord なら Article です。このメソッドは、find や find_by が一度組み立てたクエリを保存しておく Hash を、子クラスのインスタンス変数に用意します。

unless subclass.base_class? … end：base_class? は、そのクラスが ActiveRecord::Base か抽象クラスを直接継承しているときに真を返します。Article は抽象クラスの ApplicationRecord を直接継承しているので真になり、この部分は実行されません。モデルをさらに継承したクラスを作ったときだけ、base_class? が真のクラスに着くまで親をたどり、途中のクラスのキャッシュを作り直します。

subclass.class_eval do … end：self を子クラスにしてブロックを実行します（第6章「self を切り替えてブロックを実行する」）。ブロックの中の @arel_table などは、子クラスのインスタンス変数です。前の例の instance_variable_set と同じことを、5つの変数にしています。

@filter_attributes ||= nil：||= は、変数が nil か false のときだけ右辺を代入します。すでに値が入っていれば、その値を変えません。

コメントにあるとおり、クラスを定義した時点でキャッシュを初期化しておくことで、複数のスレッド（1つのプログラムの中で並行して処理を進める流れ。第39章「スレッドと同時に進む処理」）が同時に初回アクセスしたときの競合を避けています。最後の @generated_association_methods は、comments などの関連メソッドを入れるモジュール（第4章「Rails のモデルで ancestors を確かめる」で見た Article::GeneratedAssociationMethods）を指す変数です。

注意

フックを上書きするときは、必ず super を呼びます。Rails の多くのモジュールが同じフック（とくに inherited）を使っているため、super を呼ばないと、ほかのモジュールの初期化が行われなくなります。

## Refinements：範囲を限定したクラスの変更（refinements）

第4章「クラスの再オープンと Rails のコア拡張」で説明したクラスの再オープンは、プログラム全体に影響します。たとえば2つの gem が、どちらも String に同じ名前のメソッドを別々の内容で追加すると、後から読み込まれた方の定義だけが残ります。Refinements は、変更を有効にする範囲を限定する仕組みです。refine で変更内容を定義し、using を書いたファイルやモジュールの中だけで有効になります。

例の結果を上から順に見ます。using の前では "x".respond_to?(:shout) が false で、String に shout はありません。using StringExt を書いた UsesIt の中では、"hi".shout も、メソッド名をシンボルで渡して呼ぶ send も成功します。UsesIt を閉じた後の最後の行では、同じ "hi".shout が NoMethodError になります。

using の効果は、それを書いた場所からファイル（またはモジュール定義）の終わりまでです。呼び出された先のメソッドの中には及びません。このため、別のファイルのコードからは変更が見えず、gem 同士の衝突を避けられます。

Refinements は ActiveSupport のコア拡張（String などの Ruby 標準のクラスを再オープンしてメソッドを足すもの）とは異なる方法です。Rails 8.1.4.1 の各 gem の lib ディレクトリを筆者が検索した範囲では、refine を使ったコードは見つかりませんでした。業務のコードで見かけることは少ない機能ですが、ancestors に表れない変更なので、ancestors だけを見ても、この変更には気付けません。

## まとめ（summary）

class A < B の継承で、A は B のメソッドを使えます。メソッドは ancestors の順に探されます。Rails のコントローラーは ApplicationController を、モデルは ApplicationRecord を継承します。

モジュールを include すると、ancestors のクラスのすぐ後ろにモジュールが入り、インスタンスからモジュールのメソッドを呼べます。ActionController::Base は機能ごとのモジュールを include しています。

def self.名前 で定義するクラスメソッドはクラスに対して、インスタンスメソッドはインスタンスに対して呼びます。has_many や scope で作ったメソッドもクラスメソッドです。

include はクラスの直後、prepend はクラスの直前にモジュールを入れます。後から include したモジュールほどクラスに近い位置に入ります。

super は、レシーバのクラスの ancestors で、いまのメソッドの定義元より後ろから同じ名前のメソッドを探します。process_action の7段の呼び出しもこの規則で決まります。

特異メソッドは、そのオブジェクト専用の特異クラスに定義されます。クラスメソッドは、クラスの特異クラスに定義されたメソッドです。

子クラスの特異クラスの superclass は親クラスの特異クラスなので、クラスメソッドも継承されます。

extend は特異クラスへの include です。include は内部で append_features → included の順に呼びます。

inherited などのフックを上書きするときは super を呼びます。ActiveRecord は inherited でモデルごとのキャッシュを初期化しています。
