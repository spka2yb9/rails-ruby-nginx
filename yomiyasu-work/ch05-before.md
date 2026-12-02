# メタプログラミングと Rails の DSL

Article に comments というメソッドを書いていなくても、has_many :comments と宣言すれば記事のコメントを読めます。この宣言を実行する時点と、記事に対してメソッドを呼ぶ時点を分けて Rails のコードを追います。

- モデルに直接書かれていないメソッドの定義元を調べられる

- メソッドの名前を値として渡し、呼び出したり新しく定義したりする Ruby のコードを読める

- has_many や before_action がクラスに登録する情報と、その情報を使うタイミングを説明できる

## モデルに書いていないメソッド（generated-methods）

デモのアプリの Article モデルのファイルは、次の11行です。

app/models/article.rb（デモのアプリ）

このファイルには def が1つもありませんが、Article のインスタンスでは title や comments、draft? を呼べ、Article というクラスに対しては recent を呼べます。

bin/rails runner で実行（デモのアプリ）

title は articles テーブルの title 列の値を返します。comments はこの記事に付いたコメントの一覧を返し、draft? は status 列が draft（下書き）かどうかを返します。recent は published_at の新しい順に並べる条件を持ったオブジェクトを返します。どれも、このファイルに定義を書いていないメソッドです。定義元を owner と source_location で調べました（第2章「メソッドの定義場所を調べる」）。

bin/rails runner で実行（デモのアプリ。gem のパスの前半を省略）

この実行例で使ったメソッドは次のとおりです。

Article.instance_method(:title) は、Article のインスタンスで呼べる title をメソッドのオブジェクトとして取り出します。owner はそのメソッドが定義されているクラスかモジュールを、source_location は定義が書かれたファイルと行番号を返します。

const_get(:GeneratedAssociationMethods) は、名前を指定して定数（ここではモジュール）を取り出します。この2つのモジュールは、Rails が private_constant で Article の外から参照できない定数にしています。Article::GeneratedAssociationMethods と直接書くと NameError になりますが、const_get では取り出せます。

instance_methods(false) は、そのモジュール自身に定義されたインスタンスメソッドの名前を配列で返します。false を渡さないと、include したモジュールのメソッドも含みます。size でその個数を数えています。

grep(/\Atitle/) は、名前が title で始まるものだけを残します。

title は Article::GeneratedAttributeMethods、comments は Article::GeneratedAssociationMethods というモジュールに定義されていました。どちらも Rails が Article のために作り、Article に include したモジュールです（第5章「モジュールを include してメソッドを共有する」）。comments と draft? の source_location は、アプリのファイルではなく、ActiveRecord の gem の中の association.rb と enum.rb を指しています。Rails のコードが実行されて、Article のためにこれらのメソッドを作ったということです。エディターで def title や def comments を検索しても定義が見つからないときは、このように owner と source_location で定義元を調べられます。

2つのモジュールのメソッドを数えると、関連のメソッドが37個、属性のメソッドが287個ありました。title だけでも、値を書き込む title= や、値が変更されたかを返す title_changed? など16個あります（図 8-1）。has_many などの関連が作るメソッドは Rails のガイドに一覧があります。

図 8-1 の左は Article の宣言と articles テーブルの列、右は Rails が作ったメソッドの置き場所です。矢印は、どの宣言からどこにメソッドが作られたかを示します。右の上から3つ目の #<Class:Article> は Article の特異クラスで、Article.recent のようなクラスメソッドが定義される場所です（第5章「クラスメソッドの実体」）。enum :status は、draft? などのインスタンスメソッドを名前の無いモジュールに作り、draft や published などのクラスメソッドも作っています。

図 8-1 Article の宣言と、Rails が作ったメソッドの置き場所デモのアプリ（Rails 8.1.4.1）で owner・instance_methods・ancestors を調べた結果をまとめた図。

## 実行するとメソッドができる（runtime-define）

前の節のメソッドはいつ作られるのでしょうか。Ruby はクラスの本体を上から順に実行し、本体に書いたメソッド呼び出しもそのときに実行します。Ruby に最初からある attr_accessor で確かめます。

class_body.rb

実行結果（Ruby 4.0.9）

クラスの本体の中の puts が実行され、そのときの self は Note でした。attr_accessor を実行する前の instance_methods(false) は空で、実行した後は title と title= が増えています。attr_accessor は指定した名前で値を読むメソッドと書き込むメソッドを作るメソッドです。def を書かなくても、メソッドを呼んだ結果としてメソッドができました。

has_many もクラスの本体で実行されるクラスメソッドです（第5章「クラスに対して呼ぶメソッド」）。デモの Article と同じ articles テーブルを使う Article05 というクラスを bin/rails runner の中で定義し、has_many と attribute を実行する前と後で比べました。

bin/rails runner で実行（デモのアプリ）

出力

出力の1〜3行目が has_many、4〜7行目が attribute を確かめた結果です。method_defined? はインスタンスメソッドが定義されているかを返します。has_many :comments を実行する前は comments は無く、実行した後は comments、comments=、comment_ids、comment_ids= の4つができました。foreign_key: :article_id は comments テーブルで記事を指す列の名前を指定するオプションです。クラスの名前が Article05 なので、指定しなければ article05_id という列を探します。attribute は型を指定して属性を定義するメソッドで、実行した後はテーブルに無い memo を読み書きできるようになりました。respond_to? は、そのオブジェクトでその名前のメソッドを呼べるかを返します。attribute を実行する前は false、実行した後は true でした。

このように、プログラムの実行中にメソッドを作ったり、名前を指定してメソッドを呼んだりする書き方をメタプログラミング（metaprogramming）と呼びます。attr_accessor や has_many を使う側は、メソッドを作るコードを書かずに、作ってほしいメソッドの名前と設定だけを書きます。Rails のモデルやコントローラーに並ぶ1行ずつの宣言の多くは、このようにメソッドや設定を作るメソッドの呼び出しです。次の節ではこの書き方を見ます。

## 宣言の形で書く Rails の DSL（dsl-intro）

Rails のアプリケーションのファイルには、何を設定するかを1行ずつ宣言するような書き方が多く出てきます。routes.rb の resources :articles、モデルの has_many :comments や validates :body, presence: true、コントローラーの before_action :set_article などです。このように、ある用途の内容を短く書けるように作った書き方をDSL（domain-specific language） と呼び、日本語ではドメイン固有言語と言います。Rails のガイドも routes.rb の書き方をルーターの DSL と、マイグレーション（テーブルの構造を変える手順を書いたファイル）の書き方を Ruby の DSL と呼んでいます。

Rails の DSL は新しく作った言語ではなく Ruby のメソッド呼び出しです。括弧とレシーバを省略しているので宣言のように見えますが、has_many :comments は self.has_many(:comments) と同じです（第4章「Rails でよく見る Ruby の書き方」）。前の節で見たとおり、こうした呼び出しはクラスの本体やファイルを読み込むときに実行されます。

実行された宣言は情報を登録します。デモのアプリで、登録された内容を確かめました。

bin/rails runner で実行（デモのアプリ）

出力

実行したコードの1行目の Comment.validators は、Comment に登録されたバリデーター（検査をするオブジェクト）の配列を返します。それぞれについて、クラス名と、検査の対象の属性（v.attributes）を表示しました。demodulize は ActiveSupport が文字列に足したメソッドで、モジュール名を含むクラス名から、最後の :: より後ろだけを取り出します。出力の1行目がその結果です。

コードの3行目からは、ArticlesController に登録されたコールバックを1つずつ表示しています。c.kind は :before、:after、:around のどれかで、アクションの前、後、前後のどこで実行するかを表します。c.filter は登録された処理です。メソッドの名前で登録した場合はシンボルが、ブロックや lambda で登録した場合は Proc（ブロックをオブジェクトにしたもの。第6章「ブロックと Proc を受け渡す」）が入っています。Proc にはメソッドのような名前が無いので、代わりに source_location で、そのブロックが書かれたファイル名と行番号を表示しました。出力の2行目から後が、チェーンに並んでいる順のコールバックです。

デモの Comment モデルには belongs_to :article と validates :body, presence: true が書いてあります。validators の結果から、body の値が空でないことを検査する PresenceValidator が登録されていることが分かります。belongs_to も、記事が指定されていることを検査する PresenceValidator を登録していました。

_process_action_callbacks は、アクションの前後に実行する処理の列を返す、Rails の内部向けのメソッドです。名前の中の process_action は、コントローラーがアクションを実行するときに通るメソッドの名前です（第2章「メソッドの定義場所を調べる」）。ArticlesController には7つが登録されていました。最後の articles_controller.rb の2行目は、ArticlesController に書いた before_action のブロックです。その1つ前の allow_browser.rb の58行目は、ApplicationController に書かれた allow_browser versions: :modern（古いブラウザーからの要求を断る設定）が登録したものです。allow_browser の中身は、before_action を呼ぶ1行です。残りの5つは、Rails や gem が登録しています。

actionpack/lib/action_controller/metal/allow_browser.rb（57〜59行）

1行目の引数はすべてキーワード引数です。versions: は許可するブラウザーの指定、block: は断るときに実行する処理で、block: を指定しなければ -> { render … } の lambda が使われます。この lambda は public/406-unsupported-browser.html を HTTP のステータスコード 406 で返します。**options は残りのキーワード引数をハッシュで受け取ります（第4章「Rails でよく見る Ruby の書き方」）。

2行目は、lambda と options を before_action に渡しています。allow_browser に only: :show のようなオプションを書くと、options を通って before_action に届きます。lambda の中で呼んでいる allow_browser は、同じ名前の別のメソッドです。コントローラーのインスタンスに定義された private メソッドで、要求を送ってきたブラウザーを調べ、許可していないブラウザーなら block を実行します。先ほどの出力の allow_browser.rb:58 は、この2行目の lambda が書かれた行を指しています。

登録された検査は valid? や save のときに、before_action の処理はアクションを実行する前に、Rails が呼び出します（図 8-2）。DSL の1行を読むときは、その宣言が何を登録し、登録したものがいつ使われるかを確かめます。書いた覚えのない処理がアクションの前に動いているときは、この節のように _process_action_callbacks を表示すると、親のコントローラーや gem が登録したものも含めて一覧できます。

図 8-2 DSL の宣言が登録するものと、使われる時点この節と第6章の実行例をもとにまとめた表。

before_action :set_article のように処理をシンボル（名前）で登録した場合、Rails は後でその名前のメソッドを呼びます。名前を値として受け取ってメソッドを呼ぶ方法が、次の節の send です。この章では send や define_method などのメタプログラミングのメソッドを確かめてから、Rails の DSL がそれらでどう作られているかを読みます。

## send と public_send：名前を指定してメソッドを呼ぶ（send）

article.titleでは、呼ぶメソッドの名前をコードに直接書きます。 同じオブジェクトからtitleやbodyを選んで取得したいなら、名前を値として保持し、その値を使って呼び出すこともできます。 たとえばattribute = :titleとした場合、article.public_send(attribute)がtitleを呼びます。

「実行するとメソッドができる」の節では、実行中にメソッドを作る側のメタプログラミングを見ました。名前を値として持ち、その名前でメソッドを呼ぶのも、メタプログラミングの1つです。 名前を値にすることと、指定した名前を自由に実行してよいことは別です。 privateな処理を呼べるかというメソッドの公開範囲と、入力として許可する名前の範囲を確認します。

メタプログラミング（metaprogramming）は、プログラムの実行中にメソッドを呼び分けたり、メソッドやクラスを作ったりする書き方です。その最も基本的なメソッドが send です。obj.send(:name, 引数) は obj.name(引数) と同じ呼び出しを、メソッド名をシンボルや文字列で指定して行います。

def balance = 100 は、本体が1つの式のメソッドを1行で書く書き方です。private def secret … と書くと、そのメソッドだけが private になります。最後の2行は、public_send で secret を呼ぶと NoMethodError になることを示しています。

send は private メソッドも呼べますが、public_send は通常の呼び出しと同じく public メソッドだけを呼びます。外部から受け取った文字列をメソッド名として使う場合は、意図しない private メソッドを呼ばないよう public_send を使います。send という名前のメソッドを独自に定義するクラスもあるため、確実に元の動作を使いたい場合は別名の __send__ を使います。

public_send を使っても、public なメソッドはどれでも呼べます。外部から受け取った値をメソッド名にするときは、呼んでよい名前の一覧を用意して、そこに含まれる名前だけを呼びます。次の例の Memo は、Rails を使わない小さなクラスです。

allowed_names.rb（Ruby 4.0.9 で実行）

destroy は public なので、public_send でも呼べました。ALLOWED に含まれるかを先に調べると、destroy は呼ばれず、title は呼ばれます。レビューで send(params[:…]) や public_send(params[:…]) のように、要求のパラメーターをメソッド名にしているコードを見つけたら、渡せる名前を限定しているかを確かめます。

Rails はシンボルで指定された処理を呼ぶときに send を使います。before_action :set_article の :set_article は、コールバック（アクションの前など、決まった時点で Rails が呼ぶ処理）の実行時に send で呼ばれます。set_article を private にしていても呼べるのはこのためです。

## define_method と文字列の class_eval：メソッドを作る（define-method）

def title ... endは、名前がコード上で決まっているメソッドを定義します。 複数の属性に同じ形の読み取り処理を用意するときは、属性の一覧をもとにメソッドを生成できます。define_methodは、名前を引数で受け取り、ブロックをそのメソッドの本体にします。

1つの定義から、呼べるメソッドを作る

クラスを定義する際にdefine_methodを実行してlabelを用意し、インスタンスからlabelを呼んだ際にブロックの本体が実行されます。 Railsの属性メソッドでも、DBの列名から必要な名前を決めてメソッドを用意するため、モデルのファイルに定義を直接書かずに読み書きできます。

define_method(名前) { ブロック } は、ブロックを本体とするメソッドを実行時に定義します。名前を変数で指定できるので、同じ形のメソッドをまとめて作れます。

%w[…] は文字列の配列を作る書き方です（第4章「Rails でよく見る Ruby の書き方」）。each のブロックは draft、published、archived の順に3回実行され、そのたびに define_method が draft?、published?、archived? という名前のメソッドを Product に定義します。最後の行の instance_methods の結果に、その3つが並んでいます。

define_method に渡したブロックは、定義したときには実行されず、pr.published? のようにメソッドを呼んだときに実行されます。そのときの self は pr なので、@state は pr のインスタンス変数です。

define_method のブロックはクロージャなので、ループ変数 state を参照できます（第6章「クロージャ：作られた場所の変数を参照する」）。published? の本体が参照する state は "published" なので、@state == state は、このインスタンスの状態が published かどうかを返します。

Rails が文字列の class_eval を使う理由

Rails のソースでは、define_method よりも、Ruby のコードを文字列で組み立てて class_eval に渡す書き方がよく出てきます。第2章「メソッドの定義場所を調べる」で調べた comments メソッドも、この方法で定義されています。次に引用するのは、関連を読むメソッド（comments など）を定義する define_readers です。メソッドの本体をどう組み立て、どこに定義しているかを読みます。引数の mixin は関連メソッドを置くモジュール（Article の場合は Article::GeneratedAssociationMethods）、name は関連の名前です。

activerecord/lib/active_record/associations/builder/association.rb（102〜110行）

<<-CODE 〜 CODE はヒアドキュメント（複数行の文字列）で、#{name} の部分に関連名が埋め込まれます。name が :comments なら def comments ... end という通常のメソッド定義の文字列になり、それが class_eval で評価されます。ヒアドキュメントを始める <<-CODE の後ろには、同じ行に残りの引数を続けて書けます。文字列の中身は、次の行から CODE だけの行の前までです。

name が :comments のときに class_eval に渡る文字列

mixin.class_eval(文字列) は、その文字列を mixin の本体に書いたコードとして実行します。def が実行されるので、mixin に comments というインスタンスメソッドができます。self とメソッドの定義先は、ブロックを渡す class_eval と同じです（第6章「self を切り替えてブロックを実行する」）。

できたメソッドの本体は3行です。1行目の association(:comments) は、このレコードの comments の関連を扱うオブジェクトを取り出します。2行目は Rails 8.1 で加わった呼び出しで、deprecated: オプションを付けた関連のメソッドが使われたことを報告します。引数の __method__ は実行中のメソッドの名前で、ここでは :comments です。3行目の association.reader が関連先のレコードを読み、その結果が comments の戻り値になります。

この書き方には次の性質があります。

できあがるメソッドは、def で書いたものと同じ通常のメソッドです。ブロックではないので、定義したときのローカル変数を参照し続けることはありません。

第2・第3引数の __FILE__, __LINE__ + 1 は、評価する文字列を「どのファイルの何行目にあるものとして扱うか」の指定です。__FILE__ はこのコードが書かれているファイルのパスを、__LINE__ は書かれている行の番号を返します。class_eval の行は association.rb の103行目で、文字列の最初の行の def はその次の行にあるので、1を足して104行目としています。第2章で comments の source_location が builder/association.rb の104行目を指していたのは、この指定によるものです。例外が起きたときのバックトレース（例外が起きるまでに通ったメソッドの場所の一覧）にも、この位置が表示されます。

source_location やバックトレースが、gem の中のヒアドキュメントの行を指していることがあります。そのときは、その行を含む文字列が、生成されたメソッドの本体です。#{name} を実際の名前に置き換えて読みます。

一方で、文字列に外部からの入力を埋め込むと任意のコードを実行される危険があるため、埋め込むのはプログラム内で決まる名前（関連名や属性名）に限られます。

## method_missing と define_method の組み合わせ（method-missing）

第4章「メソッドが見つからなかったとき」で説明した method_missing は、存在しないメソッドの呼び出しを受け取る仕組みでした。method_missing による処理は、呼び出しのたびにメソッド探索を最後まで行ってから実行されます。また、respond_to_missing?（method_missing で受け付ける名前を respond_to? に知らせるメソッド）を正しく定義しないと、respond_to? の結果と実際の動作が食い違います。

このため Rails では、method_missing を使う場合でも、最初の呼び出しで通常のメソッドを定義し、2回目以降はメソッド探索で見つかるようにする実装がとられています。第4章で見た find_by_title（title 列の値で1件を探すメソッド）がその例でした。第4章「メソッドが見つからなかったとき」で確かめた結果をもう一度示します。

bin/rails runner で実行

1行目の時点では、Article の特異クラス（クラスメソッドが定義される場所）に find_by_title はありません。それでも2行目の respond_to? が true を返すのは、ActiveRecord が respond_to_missing? を定義しているからです。3行目で初めて呼ぶと method_missing が呼ばれ、その中で find_by_title が定義されます。4行目では true に変わっていて、次の呼び出しからは method_missing を通りません。

ここまでに見た、実行中にメソッドを用意する3つの方法を表にまとめます。

方法 | メソッドができる時点 | Rails での例 |

define_method | 呼び出したとき（名前を変数で指定できる） | scope、before_action などの定義 |

文字列の class_eval | 呼び出したとき（通常の def と同じメソッドになる） | 関連メソッド、class_attribute のアクセサ |

method_missing | 存在しない名前で呼ばれたとき（Rails では初回に define して以後は通常のメソッド） | find_by_〜 |

## クラスマクロとクラスのインスタンス変数（class-macro）

「実行するとメソッドができる」の節で見たとおり、Ruby はクラスの本体を上から実行し、本体に書いた attr_accessor や has_many はその時点で実行されます。 一方、defで定義したメソッドの本体は、そのメソッドを呼ぶまで実行されません。Rails の宣言を読むときは、この2つの時点を区別します。

この節では宣言で受け取った設定をどこに保存するかを扱います。インスタンス変数（@で始まる変数）は self が指すオブジェクトに属します。 クラスの本体やdef self.の中では self はクラスなので、そこで作ったインスタンス変数はクラスというオブジェクトに属します。これをクラスのインスタンス変数と呼びます。

クラス本体で呼び、そのクラスに設定やメソッドを追加するクラスメソッドを、クラスマクロ（class macro）と呼びます。attr_accessor や has_many、validates、before_action はすべてクラスマクロです。クラス本体の self はクラスなので（第4章「self の決まり方」）、レシーバなしで書けます。

自分でクラスマクロを作ってみます。設定を保存する場所として、クラスのインスタンス変数（クラスというオブジェクトのインスタンス変数）を使います。

*names は渡された引数をまとめて配列で受け取る書き方で（第4章「Rails でよく見る Ruby の書き方」）、validates_presence_of :name, :email の names は [:name, :email] です。@presence ||= [] は、@presence がまだ無いときだけ空の配列を入れます。この行は Member のクラス本体から呼ばれるので self は Member で、@presence は Member のインスタンス変数になります。

Admin は Member を継承しているのに、設定が引き継がれていません。クラスのインスタンス変数は「そのクラスというオブジェクト」だけのもので、子クラスは別のオブジェクトだからです。

クラス変数（@@presence）を使うと子クラスからも見えますが、今度は子クラスで値を変えると親クラスや兄弟クラスの値も変わってしまいます。同じ MiniModel をクラス変数で書き直して確かめます。

class_variable.rb（Ruby 4.0.9 で実行）

クラス変数は、親クラスとすべての子クラスで1つの変数を共有します。Product で足した :price が、Member の設定にも入りました。

次の図は2つの書き方で設定がどこに保存されるかを横に並べたものです。左がクラスのインスタンス変数、右がクラス変数の例で、上の段は validates_presence_of を呼んだクラス、下の段は値が入った変数です。

クラスのインスタンス変数とクラス変数の保存場所この節の2つの実行例をもとにした模式図。実線の矢印は validates_presence_of の中の concat が値を足す処理。破線の箱は、Admin にはインスタンス変数が無いことを表す。

Rails のモデルでは「親の設定を引き継ぎつつ、子クラスで変更しても親には影響しない」動作が必要です。そのために作られたのが class_attribute です。自分でクラスマクロを書くときや、クラスメソッドの中で @presence ||= … のようにクラスのインスタンス変数へ保存するコードをレビューするときは、そのクラスを継承したクラスで値がどうなるかを確かめます。

## class_attribute：親の値を引き継ぎ子で上書きできる設定（class-attribute）

Rails には、クラスごとに持ち、子クラスが親クラスの値を引き継ぐ設定があります。たとえば record_timestamps は、保存するときに created_at と updated_at を自動で入れるかどうかの設定で、 ActiveRecord::Timestamp の中で class_attribute を使って定義されています。

bin/rails runner で実行（デモのアプリ）

Comment で false を代入しても、Article と ActiveRecord::Base の値は true のままでした。この節では、この動きを特異クラスに定義したメソッド（第5章「クラスメソッドの実体」）と、 ブロックが外の変数を参照し続けるクロージャ（第6章「クロージャ：作られた場所の変数を参照する」）で実現している実装を読みます。

class_attribute は ActiveSupport のコア拡張（ActiveSupport が Ruby の標準のクラスに足したメソッド）で、親クラスの値を子クラスに引き継ぎ、子クラスで代入したときだけ子クラス専用の値になる属性を定義します。

bundle exec ruby で実行（ActiveSupport 8.1.4.1）

3行目の Child.settings.merge(timeout: 10) は新しいハッシュを作るので、Child には Base のものとは別のハッシュを代入しています。

実装：特異クラスにメソッドを定義し直す

class_attribute は、値をインスタンス変数に入れる代わりに、値を返すクラスメソッドを定義します。子クラスで代入されたときは、子クラスの特異クラスに同じ名前のメソッドを定義します。次の例は、Rails のソースを読む前に、この仕組みだけを ActiveSupport を使わずに書いたものです。Base、Child、Other は上の例とは別のファイルで定義し直しています。

singleton_value.rb（Ruby 4.0.9 で実行）

クラスメソッドは特異クラスに定義され、子クラスの特異クラスは親クラスの特異クラスを継承します（第5章「クラスメソッドの実体」）。Child の特異クラスにメソッドを足すと、Child.settings だけが新しい値を返し、Base と Other は変わりません。class_attribute は、代入のたびにこの定義を自動で実行します。

Rails 8.1 の class_attribute は、値をインスタンス変数ではなく、特異クラスに定義したメソッドの戻り値として保持します。中心となる ActiveSupport::ClassAttribute.redefine を引用します。確かめるのは、値を返すメソッドをどこに定義しているかと、子クラスで代入したときに何が起きるかの2点です。

activesupport/lib/active_support/class_attribute.rb（6〜24行）

この引用に出てくる引数とメソッドは次のとおりです。

redefine の引数：owner は属性を定義するクラス、name は属性の名前（:settings）、namespaced_name は値を返す内部用のメソッドの名前（:__class_attr_settings）、value は値です。class_attribute は default: に指定された値を value として渡します。

redefine_method(定義先, 名前, private: true) { 本体 } は、同じファイルにある補助のメソッドです。定義先に対して define_method を呼び、private: true ならそのメソッドを private にします。

owner.singleton_class は owner の特異クラスを返します。ここに定義したメソッドは、owner のクラスメソッドになります。

owner.singleton_class? は owner 自身が特異クラスかどうかを、owner.equal?(self) は owner と self が同じオブジェクトかどうかを返します。最初の if の中の attached_object は、特異クラスの持ち主のオブジェクトを返すメソッドです。

先頭に :: を付けた ::ActiveSupport::ClassAttribute は、定数を最上位から探す書き方です。

class_attribute :settings を Base で実行したときの動作を、上から順に読みます（owner は Base、namespaced_name は :__class_attr_settings）。

Base は特異クラスではないので、最初の if は飛ばします。

Base の特異クラスに、private メソッド __class_attr_settings を定義します。本体は { value } というブロックなので、引数 value（既定値）をクロージャとして返し続けます。

同じく __class_attr_settings= を定義します。呼ばれたときの self が Base 自身なら、クロージャの value を書き換えます。self が子クラス（Child など）なら、redefine を子クラスに対して呼び直し、子クラスの特異クラスに専用のメソッドを定義します。

公開用の settings と settings= は、class_attribute 本体が文字列の class_eval で定義し、内部で __class_attr_settings を呼びます。読み取りは第5章「クラスメソッドの実体」で説明した特異クラスのメソッド探索で行われます。Child の特異クラスに定義がなければ、superclass である Base の特異クラスのメソッドが見つかり、親の値が返ります。

Base に class_attribute :settings を定義した例で Child.settings = … を実行したときは、次の順に処理されます。図 8-3 は、この代入の後の状態です。

settings= は self.__class_attr_settings = 値 を呼びます。Child の特異クラスには __class_attr_settings= が無いので、Base の特異クラスに定義されたものが実行されます。

このメソッドの本体はブロックなので、ブロックを作ったときの owner（Base）を参照できます。self は呼び出しのレシーバの Child です。owner と self が違うので else に進みます。

redefine(Child, :settings, :__class_attr_settings, 新しい値) が、Child の特異クラスに __class_attr_settings と __class_attr_settings= を定義します。このときの value は新しい値です。

この後の Child.settings は、Child の特異クラスの __class_attr_settings を呼び、新しい値を返します。Base の特異クラスのメソッドと、そのメソッドが返す value は変わっていません。

Base.settings = … のように、属性を定義したクラス自身に代入した場合は、owner と self が同じなので value = new_value が実行されます。値を返すブロック { value } と代入のブロックは、redefine の引数である同じ変数 value を参照しています（第6章「クロージャ：作られた場所の変数を参照する」）。そのため、次に読むと新しい値が返ります。

図 8-3 class_attribute の値の置き場所模式図。値は特異クラスに定義されたメソッドのクロージャに保持される。子クラスで代入すると、子クラスの特異クラスにメソッドが追加される。

実行して確かめると、代入した子クラス（Child）にメソッドが追加されていることがわかります。

private_method_defined? の第2引数の false は、superclass をたどらず、その特異クラス自身に定義されたメソッドだけを調べる指定です。

注意：値そのものの変更が親クラスに与える影響

class_attribute が子クラスごとに分けるのは「どのオブジェクトを指すか」だけで、指しているハッシュや配列は共有されています。代入せずに中身を変更すると、親クラスの値も変わります。

Other.settings[:timeout] = 99 は settings= を呼びません。Other.settings で読んだハッシュに対して []= を呼んでいます。Other は代入をしていないので、読んだハッシュは Base が返すものと同じオブジェクトです。

自分で class_attribute を使うときも同じです。配列やハッシュを値にした属性に、子クラスで << や []= を使うと、親クラスとほかの子クラスの値も変わります。self.settings = settings.merge(timeout: 10) のように、新しいオブジェクトを作って代入します。

このため Rails の内部では、class_attribute の値を変えるときに、必ず新しいオブジェクトを作って代入しています。has_many が関連の情報を登録する add_reflection がその例です。引数の ar は関連を定義したモデルのクラス（Article など）です。_reflections は関連の名前から Reflection を引くハッシュで、class_attribute で定義されています。Reflection は関連の名前や相手のクラスを持つオブジェクトで、この章の最後の節で確かめます。

activerecord/lib/active_record/reflection.rb（23〜27行）

except が新しいハッシュを返すので、merge! はその新しいハッシュを変更します。親クラスのハッシュはそのまま残り、関連を定義したモデルだけが新しいハッシュを持ちます。

インスタンスからの書き込み

既定では、インスタンスにも settings と settings= が定義されます。インスタンスで obj.settings = … と代入すると、そのインスタンスのインスタンス変数に保存され、クラスの値は変わりません。インスタンスからの書き込みを禁止するには instance_writer: false を指定します。

## ActiveSupport::Concern の実装（concern）

複数のモデルで使う処理をモジュールにまとめると、インスタンスメソッドのほかに、組み込み先のクラスで scope や関連も宣言したくなります。 たとえば、記事を公開する機能をまとめたモジュールが、公開日時のメソッドだけでなく、公開記事を検索するscopeも追加する場合です。 インスタンス用のメソッドを組み込む操作に、クラスへの設定追加も合わせる必要があります。

Concern を使ったモジュールの書き方の例

included のブロックに書いた scope は、Article のクラス本体に書いたときと同じように実行されます。class_methods のブロックの中のメソッドはArticle.latest_publishedのように呼ぶクラスメソッドになり、それ以外の def はarticle.published?のように呼ぶインスタンスメソッドになります。

ActiveSupport::Concernはこうした組み込み時の処理やクラスメソッド、モジュール間の依存をまとめるための仕組みです。included do ... endは、モジュールを評価したその場でモデルへ設定するのではなく、組み込み先が決まったときの処理として保持されます。 Rubyのincludedフックを直接書く形と比べると、何を後で実行するために保存しているかが分かります。 rails new で作ったアプリには app/models/concerns と app/controllers/concerns というディレクトリがあり、Concern を使ったモジュールを置く場所になっています。

第5章「フック：組み込まれたとき・継承されたときの処理」で、include するだけでクラスメソッドも追加する定番の書き方（self.included の中で base.extend(ClassMethods)）を見ました。この書き方には、モジュール同士に依存関係があるときに問題があります。たとえば、モジュール B が included の中でモジュール A のクラスメソッドを使う場合、B を include するクラスは、先に A も include しておく必要があります。Commentable が Taggable のクラスメソッドを使う例で確かめます。

included フックだけで書いた場合（Ruby 4.0.9 で実行）

Note は Taggable を include していないので tag_column を持たず、Commentable の included の中で NoMethodError になります。Note に include Taggable を include Commentable より前に書けば動きます。しかしその書き方では、Commentable が何に依存しているかを、Commentable を使うクラスがすべて書くことになります。

Commentable の本体に include Taggable を書いても解決しません。そのとき Taggable.included に渡る base は Commentable で、ClassMethods は Commentable に extend されるだけです。Note には tag_column ができず、同じ NoMethodError になります。

ActiveSupport::Concern は、この依存関係の解決と、ClassMethods の extend、included ブロックの実行をまとめて行います。使う側は次のように書きます。

bundle exec ruby で実行（ActiveSupport 8.1.4.1）

Taggable の included ブロックは、Commentable ではなく Note を self として実行されています。Commentable の中に書いた include Taggable は、その場では実行が保留され、@_dependencies に記録されています。

# で始まる2行の出力は、Note の中の include Commentable を実行したときに表示されました。最後の3行は結果の確認です。ancestors には、Note に書いていない Taggable も入っています。tagged_with は Taggable の class_methods のブロックに書いたメソッドで、Note のクラスメソッドとして呼べました（本体の name はクラスの名前を返すメソッドです）。instance_variable_get は、名前を指定してインスタンス変数を読むメソッドです。Commentable というモジュールが持つ @_dependencies に Taggable が入っていることが分かります。

append_features の上書き

これを実現しているのが、append_features の上書きです。第5章「フック：組み込まれたとき・継承されたときの処理」で見たとおり、include は内部で append_features を呼びます。

extend ActiveSupport::Concern を実行したモジュール（Taggable や Commentable）では、Concern に定義された append_features、included、class_methods が、そのモジュール自身のメソッドとして呼べるようになります（第5章「extend：特異クラスへの include」）。そのため include Taggable が呼ぶ Taggable.append_features は、Ruby に最初からあるものに代わって、次に引用するものになります。引用の中の self と @_dependencies は、include されるモジュール（Taggable など）と、そのモジュールのインスタンス変数です。base は include した側です。

activesupport/lib/active_support/concern.rb（125〜140行）

self.extended：モジュールで extend ActiveSupport::Concern を実行すると呼ばれ、そのモジュールに空の @_dependencies を用意します。

include した側（base）が @_dependencies を持っている場合、つまり base も Concern である場合は、自分を base の依存先として記録するだけで、false を返して実際の組み込みは行いません。

base が通常のクラスの場合は、まず記録されている依存先を base に include し（再帰的に同じ処理が起きます）、super（Module#append_features）で自分を ancestors に挿入し、ClassMethods があれば base を extend し、最後に included ブロックを base の class_eval で実行します。

引用の中の書き方を補います。

if の側では super を呼びません。ancestors への挿入は Module#append_features がするので、super を呼ばなければ base の ancestors は変わりません。

base < self は、base がすでに self を include しているときに true を返します。同じモジュールを2回組み込まないための行です。

const_defined?(:ClassMethods) は、self の中に ClassMethods という定数があるかを調べます。const_get(:ClassMethods) はその定数（モジュール）を取り出します。

base.class_eval(&@_included_block) の & は、保存しておいた Proc をブロックとして渡す書き方です（第6章「ブロックと Proc を受け渡す」）。class_eval は base を self にしてブロックを実行します（第6章「self を切り替えてブロックを実行する」）。そのため、included のブロックに書いた attr_accessor や scope は、base のクラス本体に書いたときと同じ結果になります。

# :nodoc: は、そのメソッドを API ドキュメントに載せないことを示すコメントです。

Taggable と Commentable の例を、この引用に当てはめます。丸数字は図 8-4 の番号です。

Commentable の本体の include Taggable で、Taggable.append_features(Commentable) が呼ばれます。Commentable は extend ActiveSupport::Concern を実行済みで @_dependencies を持つので、if の側に進みます。Commentable の @_dependencies に Taggable を足すだけで終わります。

Note の include Commentable で、Commentable.append_features(Note) が呼ばれます（①）。Note は @_dependencies を持たないので、else の側に進みます。

@_dependencies.each の行が Note.include(Taggable) を実行します（②）。Taggable.append_features(Note) も else の側に進みます。super で Note の ancestors に Taggable を入れ（③）、Note に Taggable::ClassMethods を extend し（④）、Taggable の included ブロックを Note で実行します（⑤）。ここで「included ブロック: self=Note」が表示されます。

Commentable の処理に戻り、super で Note の ancestors に Commentable を入れ（⑥）、Commentable の included ブロックを Note で実行します（⑦）。Commentable には ClassMethods が無いので、extend はしません。

図 8-4 Concern を include したときの処理順Commentable（Taggable に依存）を Note に include した場合。紫の箱は、そのモジュールの append_features の中で行われる処理。

依存先の Taggable が先に挿入され、その後に Commentable が挿入されるので、ancestors では Commentable が Note の近くに来ます（後から入れたものほど近い、という include の規則どおりです）。

included と class_methods

Concern 側の included do ... end は、Module#included フックとは別の使い方です。ブロック付きで引数なしに呼ばれた場合は、ブロックを @_included_block に保存するだけです。class_methods do ... end は、ClassMethods という名前のモジュールを作って（または既存のものを開いて）ブロックを module_eval します。

activesupport/lib/active_support/concern.rb（209〜215行）

1行目の &class_methods_module_definition は、class_methods に渡されたブロックを受け取る引数です。2〜4行目は、条件演算子（条件 ? A : B）を3行に分けて書いたものです。self（Taggable など）に ClassMethods という定数がすでにあればそれを取り出し、無ければ Module.new で作った新しいモジュールに const_set で ClassMethods という名前を付けます。const_defined? の第2引数の false は、include しているモジュールなどをたどらず、self 自身の定数だけを調べる指定です。

最後の mod.module_eval(&…) は、mod を self にしてブロックを実行します。ブロックの中の def は mod のインスタンスメソッドになります。

つまり class_methods do ... end は、昔ながらの module ClassMethods ... end を書くのと同じ結果になります。Rails のソースには両方の書き方が混在しています。第2章で has_many の定義元が ActiveRecord::Associations::ClassMethods だったのは、ActiveRecord::Associations が Concern で、その ClassMethods が ActiveRecord::Base に extend されているからです。

scope や has_many、validates を Concern に書くときは、included のブロックの中に書きます。モジュールの本体に直接書くと、その行はモジュールを定義したときに、モジュールを self として実行されます。モジュールには scope というメソッドが無いので、undefined method 'scope' for module Publishable のような NoMethodError になります。

## ActiveSupport::Callbacks の仕組み（callbacks）

保存の前に値を整える、アクションの前にログインを確認するといった処理は、決まった時点に結び付けておくと複数の呼び出しで共有できます。 このように登録して呼ばれる処理がコールバックです。登録と実行は別の操作で、before_action :set_articleを書いた時点では記事を取得しません。 モデルの before_validation（検査の前に呼ばれるコールバック）で確かめます。

bin/rails runner で実行（デモのアプリ）

before_validation の行はクラスの定義のときに実行されますが、ブロックはそのとき実行されず、valid? を呼んだときに実行されて、title の前後の空白を取り除きました。

共通の仕組みに必要なのは、「どのイベントか」「その前後のどちらか」「何を呼ぶか」の記録と、イベント発生時に記録を順に実行する処理です。define_callbacksはイベントを定義し、set_callbackは処理を登録し、run_callbacksはイベント本体と前後の処理を実行します。 コントローラーとモデルで名前が違っていても、この登録・実行の構造を共有できます。

before_action や before_save は、どちらも ActiveSupport::Callbacks を使って実装されています。コントローラーとモデルで別々に作られているのではなく、同じ仕組みを使っています。使うのは次の3つのメソッドです。

define_callbacks :save：save という名前のコールバックの列（チェーン）を用意します。

set_callback :save, :before, :check：チェーンにコールバックを追加します。種類は :before、:after、:around の3つです。

run_callbacks(:save) { 本体 }：チェーンのコールバックと本体を、決められた順に実行します。

bundle exec ruby で実行（ActiveSupport 8.1.4.1）

Document は ActiveRecord を使わない普通のクラスです。set_callback の3つ目の引数には、メソッドの名前（:check、:timing）か lambda を渡せます。lambda は、save を呼ばれた Document のインスタンスを self として実行されます。Document.new.save の出力は次のように読みます。

最初の「before: check」は、:before で登録した check の出力です。本体より前に実行されます。

「around: 前」と「around: 後」は、:around で登録した timing の出力です。timing の中の yield で本体（run_callbacks のブロック）が実行され、「本体の保存」が表示されます。

after は登録と逆の順に実行されるので、after(2)、after(1) の順に表示されます。

run_callbacks の戻り値はブロックの戻り値（:saved）です。save はそれをそのまま返しています。

実行順の規則

Rails のドキュメントでは「before と around は定義した順に呼ばれ、after は定義と逆の順に呼ばれる」とされています。around と before・after が混ざる場合は、「around は、それより後に定義したコールバックと本体を包む」と考えると実行順を説明できます。around を先頭に置いた例で確かめます。

この6行は、Document と同じように define_callbacks :save を実行したクラスの本体に書いたものです。around に lambda を渡すときは、引数を2つ受け取る形で書きます。1つ目は実行中のオブジェクトで、この例では使わないので _ という名前にしています。2つ目は残りのコールバックと本体を実行する処理です。blk.call が、メソッドで書いたときの yield に当たります。出力は、実行された順に / で区切って1行に並べました。

図 8-5 の左は定義の順、右は実行の順です。右の外側の枠が around1、内側の枠が around2 の範囲です。around1 より後に定義した5つのコールバックと本体は、around1 の枠の中で実行されます。after A は around2 より前に定義したので around2 の枠には入らず、around2 が終わった後に実行されます。

図 8-5 コールバックの定義順と実行の入れ子Rails 8.1.4.1 で実行した結果を図にしたもの。around は自分より後に定義したコールバックと本体を包み、after は包んでいる範囲の終わりに実行される。

チェーンの保存場所

コールバックのチェーンは、class_attribute で定義された __callbacks というハッシュに、コールバック名をキーにして保存されます。

activesupport/lib/active_support/callbacks.rb（66〜71行）

1行目の extend Concern と3行目からの included do … end は、前の節で読んだ書き方です。ActiveSupport::Callbacks を include したクラスで、ブロックの中の2行が実行されます。extend ActiveSupport::DescendantsTracker は、そのクラスを継承したクラスの一覧を descendants で取り出せるようにします。class_attribute :__callbacks の instance_writer: false はインスタンスからの代入用のメソッドを、instance_predicate: false は値があるかを返す __callbacks? を作らない指定です。既定値は空のハッシュです。

ActiveSupport::Callbacks 自身も Concern で、include したクラスに __callbacks を用意します。set_callback は、チェーンを複製してからコールバックを追加し、そのクラスと子孫クラスのそれぞれに設定し直します。class_attribute の性質により、子クラスで追加したコールバックは親クラスに影響しません。また define_callbacks :save は、_run_save_callbacks などのメソッドを文字列の module_eval で定義します。

define_callbacks は、チェーンを取り出すクラスメソッドも同じ module_eval で定義します。:save なら _save_callbacks という名前です。「宣言の形で書く Rails の DSL」の節で使った _process_action_callbacks はこうして定義されたメソッドで、__callbacks[:process_action] を返します。

中断

before コールバックで throw :abort を実行すると、チェーンが中断され、本体は実行されません。run_callbacks は false を返します。中断の判定方法は define_callbacks の terminator オプションで変えられます。

throw は Ruby に最初からあるメソッドで、対になる catch(:abort) { … } のブロックをその場で抜けます。ブロックの中の throw より後ろの処理は実行されません。ActiveSupport::Callbacks は before コールバックを catch(:abort) のブロックの中で実行し、throw :abort で抜けてきたときにチェーンを中断します。

HaltDoc は Document を継承しているので、Document のチェーン（check、2つの after、timing）を引き継ぎます。prepend: true で、その先頭に throw :abort を実行する lambda を足しました。先頭で中断するので、その後ろの check も実行されていません。

本体も around も実行されていませんが、after コールバックは実行されています。既定では、中断しても after コールバックは実行されます。この動作は define_callbacks の skip_after_callbacks_if_terminated: true で変えられ、コントローラーの process_action のチェーンはこの指定をしています（次の節）。

モデルの before_save などでも、before コールバックが throw :abort を実行すると保存は中断され、save は false を返します。バリデーションのエラーが無いのに save が false を返すときは、コールバックの中で throw :abort が実行されていないかを調べます（第24章「保存の中断」）。

## before_action と has_many が行っていること（rails-dsl）

has_many は、comments などの関連メソッドのほかに Reflection も作ります。Reflection は関連の名前、相手のクラス、外部キーの列名などを持つオブジェクトで、reflect_on_associationで取り出せます。

bin/rails runner で実行（デモのアプリ）

comments メソッドで記事のコメントを読むとき、Rails はこの情報から comments テーブルと article_id 列を使う SQL を組み立てます。

この章で説明した send・define_method・Concern・Callbacks・class_attribute を使って、Rails の代表的な2つのクラスマクロが何をしているかを読みます。

before_action

AbstractController::Callbacks は Concern で、include されたクラスに process_action という名前のチェーンを定義します。

actionpack/lib/abstract_controller/callbacks.rb（34〜39行）

terminator は「before コールバックを実行した後、performed?（レスポンスがすでに作られたか）が真なら中断する」という判定です。before_action の中で redirect_to や render を呼ぶとアクションが実行されないのは、この判定によるものです。skip_after_callbacks_if_terminated: true により、中断したときは after_action も実行されません。

terminator の lambda には、コントローラーのインスタンス（controller）と、before コールバックを1つ実行する処理（result_lambda）が渡されます。result_lambda.call でコールバックを実行し、その後の controller.performed? の値が、中断するかどうかの答えになります。中断すると、その後ろに登録した before_action も実行されません。判定に使うのは performed? だけなので、before_action のメソッドが false を返しても、レスポンスを作っていなければアクションは実行されます。引用の最後の mattr_accessor の行は別の設定を読み書きするメソッドを定義していて、コールバックの動作には関係しません。

before_action 自体は、ClassMethods の中で define_method を使って定義されています。

actionpack/lib/abstract_controller/callbacks.rb（232〜237行）

引用は ClassMethods モジュールの本体の一部で、each を閉じる end より前で切っています。:before、:after、:around のそれぞれについて define_method を実行するので、before_action、after_action、around_action の3つが同じ形で定義されます。ClassMethods のメソッドなので、コントローラーのクラスメソッドになります（前の節の Concern の仕組み）。

do |*names, &blk| は、定義するメソッドの引数です。before_action :set_article, only: %i[show edit] と書いた場合、names は [:set_article, {only: [:show, :edit]}] です。ブロックを付けて呼んだ場合は、blk にそのブロックが入ります。_insert_callbacks は names の最後のハッシュをオプションとして取り出します。そして、残った名前とブロックの1つずつについて、do |name, options| のブロックを実行します。このブロックの中の callback は、each のブロック変数（:before など）をクロージャとして参照しています。

before_action :set_article, only: %i[show edit] は、_insert_callbacks で only: を if: の条件（アクション名を照合するオブジェクト）に変換したうえで、set_callback(:process_action, :before, :set_article, if: [...]) を呼びます。そして第2章の図2-6 で5番目にあった AbstractController::Callbacks#process_action が、このチェーンを実行します。

actionpack/lib/abstract_controller/callbacks.rb（265〜269行）

引数の (...) は、受け取った引数をすべてそのまま super に渡す書き方です。run_callbacks のブロックの中の super が、ancestors で次にある ActionController::Rendering#process_action を経て、最終的にアクションを呼びます。before_action は「アクションを本体とするコールバックチェーン」の before コールバックです。

次の図はここまでに読んだ before_action のコードを、クラスを読み込むときと要求が届いたときに分けて並べたものです。左の列は ArticlesController の本体で before_action :set_article, only: %i[show edit] を実行したときの処理、右の列は show の要求が届いたときの処理で、どちらも上から下へ進みます。右の列の run_callbacks が実行するのは、左の列の最後で __callbacks に入れたチェーンです。

before_action を読み込むときと、要求が届いたときの処理この節の引用と「ActiveSupport::Callbacks の仕組み」の節をもとにした模式図。実線の矢印は処理の順、破線の矢印は、左の列で登録したチェーンを run_callbacks が読むことを表す。performed? はレスポンスがすでに作られたかを返す。around コールバックは省略した。

has_many

has_many は、第2章の最後に引用したとおり、Builder::HasMany.build と Reflection.add_reflection の2つを呼ぶだけのメソッドです。Reflection は関連の名前や相手のクラス、外部キーの列名などの情報を持つオブジェクトです。build の中身は次のとおりです。

activerecord/lib/active_record/associations/builder/association.rb（25〜38行）

引数の model は has_many を書いたクラス（Article）、name は関連の名前（:comments）です。上から順に次のことをしています。

最初の if は、関連の名前が Active Record 自身のメソッド（save など）と同じときに ArgumentError を出します。

create_reflection が Reflection を作ります。

define_accessors が、関連を読むメソッド（comments）と書き込むメソッド（comments=）を定義します。「define_method と文字列の class_eval」の節で引用した define_readers は、ここから呼ばれます。

define_callbacks は、dependent: オプションを指定したときに、レコードを削除する前に関連先を処理するコールバックを登録します。

define_validations と define_change_tracking_methods は、Builder::Association では何もしないメソッドです。関連の種類ごとのクラスが、必要に応じて上書きします。

最後の行の reflection が build の戻り値です。has_many はこれを add_reflection に渡します。

define_accessors は、関連メソッドを model.generated_association_methods が返すモジュールに定義します。このモジュールは、初めて必要になったときに作られ、モデルに include されます。

activerecord/lib/active_record/core.rb（337〜344行）

このメソッドはモデルのクラスメソッドなので、self は Article です。@generated_association_methods ||= begin … end は、最初に呼ばれたときだけ begin から end までを実行し、最後の式（mod）をクラスのインスタンス変数に保存します。2回目からは保存したモジュールを返します。

begin の中では、Module.new で名前の無いモジュールを作り、const_set で Article::GeneratedAssociationMethods という定数名を付けます。次に private_constant でその定数を Article の外から参照できないようにし、include mod で Article に組み込みます。この章の最初の節でこのモジュールを const_get で取り出したのは、private_constant が指定されているからです。

図 8-6 は、ここまでの流れをまとめたものです。①の build の中で Reflection と関連メソッドが作られ、②の add_reflection が Reflection を _reflections に登録します。

図 8-6 has_many :comments が行うことRails 8.1.4.1 の has_many と Builder::Association.build を読んでまとめた図。

「実行するとメソッドができる」の節で has_many :comments だけを実行した Article05 のモジュールを調べると、comments と comments= のほかに、コレクションの関連で追加される comment_ids と comment_ids= があります。

bin/rails runner で実行（「実行するとメソッドができる」の節の Article05）

関連メソッドがクラス自身ではなく include されたモジュールに定義されるので、モデルで同じ名前のメソッドを定義して super で元の処理を呼べます（第5章「include の挿入位置」）。また、作られた Reflection は class_attribute の _reflections に新しいハッシュとして登録されるので、親クラスや別のモデルには影響しません。Reflection がどのように使われて SQL になるかは第23章で説明します。

生成されたメソッドと同じ名前のメソッドを定義し、super で呼ぶ例

Article 自身に定義した comments は、ancestors で後ろにある GeneratedAssociationMethods の comments より先に見つかります。その中の super が、生成された comments を呼びます（第5章「super は ancestors の次から探す」）。

Rails 7.2 との違い

define_readers・define_writers が生成するメソッドの中の deprecated_associations_api_guard と、関連の deprecated: オプションは Rails 8.1 で追加されたもので、Rails 7.2 の関連メソッドにはこの呼び出しはありません。関連メソッドを生成済みモジュールに定義する構造そのものは 7.2 でも同じです。

## まとめ（summary）

Article の title や comments は、Rails が作って Article に include したモジュールに定義されています。has_many や attribute を実行すると、その時点でメソッドができます。実行中にメソッドを作ったり、名前でメソッドを呼んだりする書き方をメタプログラミングと呼びます。

Rails の DSL は Ruby のメソッド呼び出しで、読み込むときに実行されて情報を登録します。validates はバリデーターを、before_action はコールバックを登録し、Rails が後で使います。

send は private メソッドも呼べ、public_send は public メソッドだけを呼びます。シンボルで指定したコールバックは send で呼ばれます。

Rails は文字列の class_eval で通常のメソッドを生成し、__FILE__, __LINE__ で定義位置を記録します。

クラスのインスタンス変数は子クラスに引き継がれません。class_attribute は特異クラスのメソッドとクロージャで値を持ち、子クラスで代入したときだけ子クラス専用の値になります。中身の変更は親にも影響するので、新しいオブジェクトを代入します。

ActiveSupport::Concern は append_features を上書きし、依存先の include、ClassMethods の extend、included ブロックの実行をまとめて行います。

ActiveSupport::Callbacks は before と around を定義順に、after を逆順に実行し、around は後に定義したものを包みます。throw :abort で中断できます。

before_action は process_action チェーンへの set_callback です。has_many は Reflection を作り、関連メソッドを生成済みモジュールに定義し、_reflections に登録します。
