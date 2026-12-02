# オブジェクトとクラスの構造

同じ title メソッドを呼んでも、記事が違えば別のタイトルが返ります。小さな Ruby クラスで値の保存先とメソッドの定義場所を確かめ、その仕組みで Rails のモデルを読みます。

- 呼び出しを「誰に、どのメソッドを、どの引数で呼ぶか」に分けて読める

- クラスとインスタンスの違いを、2件の記事が別々の値を持つ例で説明できる

- has_many など、括弧や引数の一部の記号を省略した Rails のコードを読める

- self と ancestors を使い、メソッドを呼ばれた相手と、定義を探す順番を確かめられる

## オブジェクトとメソッドの呼び出し（objects）

Ruby のプログラムが扱う値は、文字列の "rails" も、整数の 10 も、[3, 1, 2] のように値を並べた配列も、すべてオブジェクト（object）です。オブジェクトはデータと、そのデータに対してできる操作をまとめたものです。たとえば文字列の "rails" は、r・a・i・l・s の5文字というデータと、大文字に変える操作や、文字数を数える操作を持っています。この操作をメソッド（method）と呼び、オブジェクトにメソッドを実行させることを「メソッドを呼び出す」と言います。呼び出しは オブジェクト.メソッド名 の形で書きます。

メソッドの呼び出し（# => の後ろは戻り値。Ruby 4.0.9 で実行）

. の前に書いたオブジェクトをレシーバ（receiver）、括弧の中に書いてメソッドに渡す値を引数（argument）と呼びます。"rails".center(11, "-") では、レシーバが "rails"、メソッド名が center、引数が 11 と "-" で、全体が11文字になるように前後を - で埋めます。メソッドが処理を終えて返す値を戻り値（return value）と呼び、この例の戻り値は "---rails---" です（図 4-1）。引数を渡さないときは、upcase や length のように括弧を省略して書くのがふつうです。

図 4-1 メソッドの呼び出しの各部分上は Ruby だけの例、下は第2章「1つの要求を処理する順番」で見た Rails のコードの一部。

どのオブジェクトも、どのクラス（class）のオブジェクトかが決まっています。クラスはオブジェクトの種類で、その種類のオブジェクトでどのメソッドを呼べるかを決めます。オブジェクトのクラスは class メソッドで調べられます。

String は文字列、Integer は整数、Array は配列、Hash はキーと値の組を集めたもののクラスです（Hash は「Rails でよく見る Ruby の書き方」の節で詳しく見ます）。値が無いことを表す nil や、真を表す true もオブジェクトで、それぞれ NilClass と TrueClass のオブジェクトです。

たとえば、String のオブジェクトには upcase がありますが、Integer のオブジェクトにはありません。respond_to? は、引数に渡した名前のメソッドを呼べるかどうかを返すメソッドです（:upcase はメソッドの名前などを表すシンボルという値で、「Rails でよく見る Ruby の書き方」の節で扱います）。

呼べないメソッドを呼ぶと、Ruby は NoMethodError という例外（exception）を発生させます。例外は処理を続けられないことを知らせるオブジェクトで、エラーの種類ごとにクラスがあります。例外を受け止める処理（rescue）を書いていなければ、プログラムはその行で止まり、例外のメッセージを表示します。メッセージの「for an instance of Integer」は「Integer のオブジェクトに対して」という意味です（インスタンスという言葉は次の節で説明します）。

メソッドの戻り値もオブジェクトなので、続けてメソッドを呼べます。

"rails".upcase.reverse は、"rails".upcase の戻り値の "RAILS" に、文字を逆の順に並べる reverse を呼んでいます。1 + 2 の + もメソッドで、1.+(2) と書いても同じ結果になります。Ruby では + や == のような演算子の多くがメソッドとして定義されています。1 + 2 は、1 をレシーバ、2 を引数にして + メソッドを呼ぶ式を、演算子の形で書いたものです。

Rails のコードも同じ形で読めます。第2章「1つの要求を処理する順番」で見た Article.order(:id).limit(3) は、Article に order を呼び、その戻り値に limit を呼んでいます。モデルに書く has_many :comments もメソッドの呼び出しですが、レシーバと括弧を省略しているので、そうは見えにくくなっています。このことは「クラスの本体で呼ぶメソッド」の節で確かめます。

## クラスとインスタンス（class-instance）

String や Integer は Ruby に最初からあるクラスです。アプリケーションで扱う記事やメモのように、Ruby に最初からない種類のデータを表すときは、class 〜 end で自分のクラスを定義します。次の Note はタイトルを持つメモを表すクラスです。

note.rb（# => の後ろは p で表示した値）

Note.new("Ruby") は、Note のオブジェクトを新しく1つ作って返します。クラスから作ったオブジェクトを、そのクラスのインスタンス（instance）と呼びます。first と second は Note の2つのインスタンスです。クラスの中で def で定義した title や rename は、そのクラスのインスタンスで呼べます。

initialize は作ったばかりのインスタンスに最初の値を入れるためのメソッドです。new はインスタンスを作った後、そのインスタンスの initialize を、new に渡した引数で呼びます。Note.new("Ruby") では、initialize の引数 title に "Ruby" が入ります。

initialize の中の @title のように、@ で始まる変数をインスタンス変数（instance variable）と呼びます。インスタンス変数はインスタンスごとに別々にあり、同じインスタンスのどのメソッドからも読み書きできます。first.rename で first の @title を書き換えても、second の @title は "Rails" のままでした。p で first を表示すると、クラス名と、インスタンスを区別する番号（0x で始まる部分。実行のたびに変わります）に続いて、インスタンス変数の値が表示されます。

一方、@ の付かない変数（ローカル変数）は、それを書いたメソッドの実行が終わると使えなくなります。initialize の引数の title もローカル変数なので、title メソッドから読めるように、値をインスタンス変数に入れています。第2章「1つの要求を処理する順番」で見た ArticlesController#index の @articles もインスタンス変数で、Rails はアクションの実行が終わった後、コントローラーのインスタンス変数をビューに渡します（第27章）。

クラスを定義するときに < の後ろに別のクラスを書くと、そのクラスのメソッドを受け継げます。これを継承（inheritance）と呼び、受け継ぐ元のクラスを親クラス（スーパークラス）、受け継いだクラスを子クラス（サブクラス）と呼びます。共通のメソッドを親クラスに一度書いておけば、子クラスには親クラスと違う部分だけを書けば済みます。

inherit.rb（note.rb の Note の定義に続けて書いた。# => の後ろは p で表示した値）

summary の中の "メモ: #{title}" は、#{} の中に書いた式の値を文字列に埋め込む書き方です。ここでは title の戻り値が入ります。この title はレシーバを省略したメソッドの呼び出しで、summary を呼ばれたインスタンス自身の title を呼びます。memo.summary の実行中は、memo.title と書いたときと同じ値が返ります（レシーバを省略したときの規則は「self の決まり方」の節で扱います）。

Memo には initialize も title も書いていませんが、親クラスの Note から受け継いでいるので、Memo.new("買い物") で作ったインスタンスで呼べます。反対に、Memo に足した summary は Note のインスタンスでは呼べません。Rails のモデルの class Article < ApplicationRecord も継承です。rails new が作る app/models/application_record.rb は class ApplicationRecord < ActiveRecord::Base と定義されているので、Article のインスタンスでは、Article に書いていない save などの、Rails が用意したメソッドを呼べます。どの順番でメソッドを探すかは「メソッド探索」の節で扱います。

## クラスの本体で呼ぶメソッド（class-body）

class と end の間を、クラスの本体と呼びます。Rails のモデルでは、本体に def のほか、has_many :comments のような行を書きます。has_many :comments は、1件の記事が複数のコメントを持つという関係を Rails に指定する行で、これもメソッドの呼び出しです。この節では、本体に書いたメソッドの呼び出しがいつ実行され、クラスに何を加えるのかを確かめます。

クラスの本体には、def によるメソッドの定義だけでなく、ふつうの Ruby のコードも書けます。本体のコードは、Ruby がクラスの定義を読み込むときに上から順に実行されます。次のコードで、表示される順番を確かめます。

class_body.rb

実行結果（Ruby 4.0.9）

puts は引数の文字列を1行表示するメソッドです。p は引数の値を、文字列なら "Ruby" のように引用符を付けた形で表示するメソッドで、値が文字列なのかシンボルなのか配列なのかを確かめるときに使います。

2行目の表示から、クラスの定義を読み込む途中で、本体の puts が実行されたことが分かります。

def self.label のように、メソッド名の前に self. を付けて定義したメソッドをクラスメソッド（class method）と呼びます。クラスメソッドはインスタンスではなくクラスに対して Note.label("…") の形で呼びます。これに対して、first.title のようにインスタンスに対して呼ぶメソッドをインスタンスメソッドと呼びます。

本体に書いた label "メモ帳" は、レシーバと括弧を省略して label を呼んだもので、Note.label("メモ帳") と同じ動作をします。3行目の表示はこの呼び出しで出たものです。レシーバを省略できる理由は「self の決まり方」の節で説明します。

attr_reader :title もメソッドの呼び出しで、@title の値を返す title メソッドをクラスに追加します。「クラスとインスタンス」の節で def を使って3行で書いた title と同じ働きのメソッドを、1行で作れます。

メソッドが追加されたことは、attr_reader の前後に書いた p instance_methods(false) の表示で分かります。instance_methods(false) は、そのクラスに定義したインスタンスメソッドの名前の一覧を返すメソッドです。その結果は、attr_reader を呼ぶ前は空の []、呼んだ後は [:title] でした。

実行結果の最後の行の Module は、Note.method(:attr_reader).owner の値です。method はメソッドを表すオブジェクトを返し、その owner はメソッドを定義したクラスかモジュールを返します（第2章「メソッドの定義場所を調べる」）。attr_reader は Ruby の Module クラスに定義されたメソッドで、Note には書いていません。Note に対して Module のメソッドを呼べる理由は、「クラスもオブジェクトである」の節で確かめます。

本体のコードはクラスの定義を読み込むときに実行されるので、本体に書いた呼び出しの誤りも、読み込んだ時点でエラーになります。次の例では label を labl と打ち間違えています。

class_body_error.rb

実行結果（Ruby 4.0.9）

Note のインスタンスを1つも作っていなくても、8行目の labl を実行した時点で NoMethodError になり、その後の行は実行されませんでした。メッセージの「in '<class:Note>'」は Note の本体を実行中だったことを、「for class Note」はレシーバが Note クラスだったことを表します。Rails のモデルの本体で has_many を has_meny と打ち間違えたときも、同じ理由で、そのモデルのクラスを読み込んだ時点で NoMethodError になります。

Rails のモデルの has_many :comments も、label "メモ帳" と同じく、クラスの本体でレシーバと括弧を省略して呼んだクラスメソッドです。デモのアプリケーションで新しいモデルのクラスを定義し、has_many を呼ぶ前と後で comments メソッドがあるかどうかを調べました。method_defined? は、そのクラスのインスタンスで呼べるメソッドに、引数の名前が含まれるかどうかを返します。データベースのテーブルを読まずに調べられるので、このクラスに対応するテーブルは作っていません。

bin/rails runner で実行（# => の後ろは p で表示した値）

has_many を呼んだ後に、comments メソッドができました（図 4-2）。comments はその記事のコメントを取り出すメソッドです。has_many は comments などのメソッドを、Ch02Article::GeneratedAssociationMethods というモジュール（メソッドをまとめて定義し、クラスに組み込んで使うもの。第5章）に定義します。instance_method は、クラスからインスタンスメソッドを表すオブジェクトを取り出すメソッドで、Ch02Article.instance_method(:comments).owner の結果が、このモジュールの名前です。comments は Ch02Article のインスタンスで呼べますが、定義されている場所は Ch02Article そのものではありません。

コントローラーに書く before_action :set_article も同じ形で、アクションの前に実行するメソッドを登録するクラスメソッドの呼び出しです。コードの最後の行の結果から、before_action が Rails の AbstractController::Callbacks::ClassMethods というモジュールに定義されていることが分かります。このように、クラスの本体で呼んで、そのクラスにメソッドや設定を加えるクラスメソッドを、クラスマクロと呼びます（第8章「クラスマクロとクラスのインスタンス変数」）。

図 4-2 クラスの本体で呼ぶメソッドclass_body.rb と bin/rails runner の実行結果をもとにした模式図。

has_many :comments, dependent: :destroy のように引数が増えると、括弧のほかに {} も省略した書き方が重なります。

## Rails でよく見る Ruby の書き方（rails-syntax）

Rails のコードには、括弧や {} を省略したメソッド呼び出しが多く、Ruby とは別の言語のように見えることがあります。この節では、よく見る書き方を省略しない形に書き直し、それぞれが Ruby のどの文法かを確かめます。次のモデルとコントローラーを例にします。

app/models/article.rb（例）

app/controllers/articles_controller.rb（例）

モデルの3行は、記事についての決まりを Rails に伝えています。has_many は、記事が複数のコメントを持ち、記事を削除するとそのコメントも削除するという関係を表します。validates は、title が空の記事を保存しないという検証の規則です。scope は公開日時の新しい順に並べる検索に recent という名前を付けます。コントローラーの before_action は、show と edit を実行する前に set_article を呼ぶよう登録します。set_article は URL の id に当たる記事を探して @article に入れます。

括弧とレシーバの省略

Ruby ではメソッド呼び出しの括弧を省略できます。レシーバ（obj.foo の obj）も省略でき、省略すると self に対する呼び出しになります。self はコードを実行している場所ごとに決まるオブジェクトです。メソッドの中ではそのメソッドを呼ばれたオブジェクト、クラスの本体（class と end の間）ではそのクラスが self です。そのため、Article の本体に書いた has_many :comments は Article.has_many(:comments) と同じです（詳しくは「self の決まり方」の節で扱います）。上の例を、省略しない形に書き直すと次のようになります。

書いてあるコード | 省略しない形 |

has_many :comments, dependent: :destroy | self.has_many(:comments, dependent: :destroy) |

validates :title, presence: true | self.validates(:title, { presence: true }) |

scope :recent, -> { order(published_at: :desc) } | self.scope(:recent, lambda { order({ published_at: :desc }) }) |

before_action :set_article, only: %i[show edit] | self.before_action(:set_article, { only: [:show, :edit] }) |

Article.recent.map(&:title) | Article.recent().map { |article| article.title } |

has_many や validates は、Rails が用意したクラスメソッド（インスタンスではなくクラスに対して呼ぶメソッド）です。どこに定義されているかは、method で取り出したメソッドの owner で確かめられます（デモのアプリケーションで実行）。

どちらも ClassMethods という名前のモジュール（メソッドをまとめて定義し、クラスに組み込んで使うもの）に定義されています。モジュールのメソッドがクラスメソッドとして呼べるようになる仕組みは、第5章と第8章で説明します。表の各行に出てくる書き方を、順に見ていきます。

シンボル

:title のようにコロンで始まる値は シンボル（Symbol） で、名前を表すオブジェクトです。同じ名前のシンボルはプログラムの実行中ずっと同じ1つのオブジェクトです。文字列は、書くたびに別のオブジェクトが作られます。Rails では、列名・関連名・メソッド名・アクション名をシンボルで渡します。

%i[...] はシンボルの配列を、%w[...] は文字列の配列を作る書き方です。only: %i[show edit] は only: [:show, :edit] と同じです。

Hash と最後の引数の {} の省略

Hash はキーと値の組を集めたオブジェクトです。{ title: "Rails入門" } の title: は、キーがシンボル :title であることを表します。シンボルのキーと文字列のキーは別のキーとして扱われます。

コントローラーの params は Hash ではなく、params[:id] と params["id"] のどちらでも同じ値を取り出せるように作られた別のクラスです（第16章「params と Strong Parameters」）。

メソッドを呼ぶとき、最後の引数に presence: true のような「名前: 値」を書くと、{} を書かなくても、まとめて1つの引数として渡せます。受け取る側がどう定義されているかで、 それが Hash として届くか、次に説明するキーワード引数として届くかが変わります。

キーワード引数

メソッドの定義で name: のように書いた引数を キーワード引数（keyword argument） と呼びます。呼び出すときは名前を付けて渡すので、順番を入れ替えても構いません。

greeting: "こんにちは" のように値を書いた引数は、渡さなければ書いた値が使われます。値を書いていない name: は必須で、渡さないと ArgumentError（引数の渡し方が正しくないことを表す例外）になります。定義に無い名前を渡しても ArgumentError です。

メソッドの定義で、引数の名前の前に * や ** を付けると、残りの引数をまとめて受け取れます。*args は、名前を付けずに渡した引数（書いた順に入る位置引数）を配列で受け取ります。**options は、「名前: 値」の形で渡した引数を Hash で受け取ります。キーワード引数も、「名前: 値」をまとめて受け取る引数も定義していないメソッドに「名前: 値」を渡すと、それは最後の Hash として *args に入ります。

def collect(*args) = args は、def collect(*args); args; end を1行で書いたものです（Ruby 3.0 以降の構文）。この章の後の例でも、短いメソッドはこの形で書きます。1つ目の結果では presence: true が配列の最後の要素の Hash になり、2つ目の結果では dependent: :destroy が options の Hash になっています。

Rails 8.1.4.1 の validates は def validates(*attributes) と定義されているので、presence: true は attributes の最後の Hash として届きます。has_many は def has_many(name, scope = nil, **options, &extension) と定義されているので、dependent: :destroy は options に入ります。呼び出す側の書き方は同じでも、メソッドの中に届く形は定義によって違います。

has_many の定義の引数は、左から次のように読みます。

name：1つ目の引数です。has_many :comments では :comments が入ります。

scope = nil：2つ目の引数です。= nil は、渡さなかったときに nil になることを表します。has_many :comments, -> { order(:id) } のように、関連を取り出すときの条件を lambda で渡すときに使います。

options：名前の前に * を2つ付けた引数で、「名前: 値」の形で渡した引数をまとめた Hash が入ります。dependent: :destroy はここに入ります。

&extension：呼び出しに付けたブロックを受け取る引数です。ブロックは次の「& と ->」で説明します。

次の図は validates と has_many の呼び出しに書いた値が、定義のどの引数に入るかを並べたものです。上が validates、下が has_many で、それぞれ「呼び出し」の行から「届く先」の行へ矢印をたどります。

呼び出しの引数が届く先模式図。実線の矢印は呼び出しに書いた値が入る引数を指す。破線の箱はこの呼び出しでは渡していない引数。validates では2つの値が1つの配列に入り、has_many では別々の引数に分かれる。

メソッドの定義をこのように読めると、wrong number of arguments や unknown keyword の ArgumentError が出たときに、定義と呼び出しのどの引数が合っていないかを照らし合わせられます。Rails のメソッドの定義の場所は、第2章「メソッドの定義場所を調べる」の source_location で調べられます。

& と ->

{ ... } や do ... end で書いてメソッドに渡す処理をブロック（block）と呼びます。map は、要素を1つずつブロックに渡し、ブロックの結果を集めた配列を返すメソッドです。Article.recent.map { |article| article.title } では、|article| がブロックの受け取る引数で、ここに Article のインスタンスが1つずつ入ります（第6章「メソッドにブロックを渡す」）。戻り値は記事のタイトルを並べた配列です。

map(&:title) は、この例では map { |article| article.title } と同じ結果になる短い書き方です。呼び出しの & は、後ろに書いたものをブロックとして渡す記号で、シンボルの :title からは、受け取った要素の title を呼ぶブロックが作られます。シンボルからブロックを作る手順は、第6章「ブロックと Proc を受け渡す」で説明します。

scope は、検索の条件に名前を付けて、Article.recent のようにクラスメソッドとして呼べるようにするメソッドです。2つ目の引数には、条件を組み立てる処理（ここでは order(published_at: :desc)）を、その場では実行せずに渡します。

処理を保存しておき、後で call で実行できるオブジェクトを lambda と呼びます（第6章「Proc と lambda の違い」）。-> { ... } は、lambda { ... } と同じく lambda を作る書き方です。scope に lambda を渡すのは、Article.recent を呼ぶたびに order(...) を実行させるためです。lambda にしないで order(...) を直接書くと、クラスを読み込んだときに1回だけ実行されてしまいます。Rails 8.1.4.1 の scope は、呼び出せない値（call を持たない値）を渡されると例外を投げます。

self. を省略できない代入

モデルの属性（列の値を読み書きするメソッド）を読むときは self. を省略できますが、代入では省略できません。モデルのメソッドの中で title = ... と書くと、Ruby は属性への代入ではなく、title という名前のローカル変数への代入だと解釈します。

strip_title_wrong では、代入の左辺に title があるため、右辺の title も同じローカル変数を指します。まだ値が入っていないので nil になり、nil.strip で NoMethodError（呼んだメソッドが見つからないことを表す例外）になりました。self.title = と書くと、属性を書き換えるメソッド title= が呼ばれます（デモのアプリケーションで実行）。

その他によく見る書き方

書き方 | 意味 | 例 |

名前が ? で終わるメソッド | 真偽を返すメソッドに付ける慣習 | article.valid?、article.persisted? |

名前が ! で終わるメソッド | 同じ名前で ! の無いメソッドより注意が必要なものに付ける慣習。ActiveRecord では、失敗したときに false を返す代わりに例外を投げるメソッドに付いている（第21章「基本操作と使い分け」） | save!、create! |

@article | インスタンス変数。コントローラーのアクションで代入すると、ビューでも同じ名前で使える（第27章） | @article = Article.find(params[:id]) |

&. | レシーバが nil なら、メソッドを呼ばずに nil を返す | article.author&.name |

x ||= y | x が nil か false のときだけ y を代入する。一度計算した値を保存しておくときに使う | @current_user ||= User.find_by(id: session[:user_id]) |

## オブジェクトが持っているもの（object-contents）

「クラスとインスタンス」の節の Note は、initialize で受け取ったタイトルを @title に入れ、title メソッドで返すクラスでした。 first と second は同じ title メソッドを呼び、別々のタイトルを返しました。 この節では、そうなる理由を確かめるために、インスタンスが値をどこに持ち、メソッドの定義がどこにあるかを、Ruby のメソッドで取り出します。

Note と同じ構造の Article クラスを定義し、インスタンスが持つ変数と、クラスが持つメソッドの定義を実際に取り出します。この Article は Rails のモデルではなく、Ruby だけで実行できるクラスです。

instance_variables は、そのオブジェクトが持つインスタンス変数の名前の一覧を返します。instance_variable_get は、名前を指定してインスタンス変数の値を返します。どちらも、クラスに title のような読み取り用のメソッドが無くても使えます。

instance_methods(false) は、そのクラス自身に定義されたメソッドだけを返します（false を付けないと、親クラスから受け継いだメソッドも含まれます）。initialize は private メソッド（レシーバを付けて呼べないメソッド。「self の決まり方」の節で扱います）なので、この一覧には出ません。

この結果から、オブジェクトとクラスの役割分担が分かります。

オブジェクト a と b は、それぞれ自分のインスタンス変数（instance variable）（@title）を持っています。値はオブジェクトごとに異なります。

各オブジェクトは、自分がどのクラスから作られたかを指す情報（クラスへの参照）を持っています。a.class はこの参照の先のクラスを返します。

メソッド title はオブジェクトではなく Article クラスが持っています。a.method(:title).owner が Article を返すのはこのためです。

図 4-3 オブジェクトとクラスが持つもの模式図。オブジェクトは自分のインスタンス変数とクラスへの参照を持ち、メソッドはクラス側にある。

a.title を呼ぶと、Ruby は a のクラスである Article から title を探し、見つかったメソッドを a を対象にして実行します。メソッドの中の @title は「いま対象になっているオブジェクトのインスタンス変数」を意味するので、a.title と b.title は同じメソッドを実行しながら別の値を返します。インスタンス変数は代入した時点で作られるもので、クラス側で事前に宣言する必要はありません。

コントローラーの @article も同じ規則に従います。Rails はリクエストごとにコントローラーのクラスから新しいインスタンスを作り、アクションの中で代入した @article はそのインスタンスが持ちます（第16章「dispatch からアクションの実行まで」）。次のリクエストは別のインスタンスが処理するので、前のリクエストで代入したインスタンス変数は残っていません。まだ代入していないインスタンス変数を読むと nil が返ります。show アクションで代入した @article を、別のリクエストで実行される update アクションの中で読むと nil になるのは、このためです。

ActiveRecord の属性はインスタンス変数ではない

ActiveRecord のモデルでは、article.title の値は @title ではなく、属性をまとめて管理するオブジェクト（@attributes）に入っています。title メソッドは、テーブルのカラム情報をもとに Rails が実行時に定義したものです。この仕組みは第21章で説明します。

## クラスもオブジェクトである（class-is-object）

「クラスとインスタンス」の節の Note.new("Ruby") は、Note というクラスに対して new メソッドを呼ぶ式でした。 文字列や整数と同じようにクラスに対してもメソッドを呼べるのは、Ruby ではクラスもオブジェクトだからです。

大文字で始まる名前は定数です。LIMIT = 3 のように値を入れると、その後は LIMIT と書いてその値を使えます。class Note と書くと、Ruby はクラスを表すオブジェクトを作り、Note という定数に入れます。 Note.new の Note は、この定数が指すオブジェクトです。

この節では、クラスを表すオブジェクトがどのクラスのインスタンスかを調べ、クラスに対して呼ぶ new などのメソッドがどこに定義されているかを確かめます。 結果に出てくる Module はモジュール（メソッドをまとめて定義し、クラスに組み込んで使うもの。第5章）を表すクラスです。

前の節で定義した Article（Ruby だけのクラス）も同じで、Article という定数には、クラスを表すオブジェクトが入っています。そのオブジェクトのクラスは Class です。

ここには2種類の関係が出てきます。混同しやすいので区別しておきます。

class：あるオブジェクトが「どのクラスのインスタンスか」。a.class は Article、Article.class は Class です。

superclass：あるクラスが「どのクラスを継承しているか」。クラスにだけある関係です。class Article のように親を書かずに定義したクラスの superclass は Object になります。

図 4-4 は、この2種類の関係を矢印で描き分けたものです。左上の a から右へたどると、a の class が Article で、Article の superclass が Object、その superclass が BasicObject です。Article から下へたどると、Article の class が Class で、Class の superclass が Module、その superclass が Object です。

図 4-4 class と superclass の関係横向きの矢印が superclass、Article から下向きの矢印が class。Class 自身の class も Class だが、図では省略している。

「クラスとインスタンス」の節で見たとおり、インスタンスでは、自分のクラスと親クラスのメソッドを呼べます。Article は Class のインスタンスなので、Article に対しては、Class のメソッドと、その親クラスの Module のメソッドを呼べます。Article.new の new は Class に定義されたメソッドです。「クラスの本体で呼ぶメソッド」の節で attr_reader の owner が Module だったのは、attr_reader が Module に定義されていて、Note が Class のインスタンスだからです。

クラスがオブジェクトであることは、Class.new でクラスを作れることからも確認できます。Class.new の引数には親クラスを渡します。class キーワードを使わずに作ったクラスでも、定数に代入すると通常のクラスと同じように名前が付きます。

Class.new に渡したブロックの中で def を書くと、作られたクラスのインスタンスメソッドになります（def summary = ... は「Rails でよく見る Ruby の書き方」の節で見た、1行で書くメソッド定義です）。ブロックの中で何が self になるかは第6章で扱います。

モデルで書く has_many も、Article.new の new と同じく、クラスというオブジェクトに対するメソッド呼び出しです。has_many のように、Class にも Module にも無いクラスメソッドがどこに定義されているかは第5章で説明します。

クラスはオブジェクトなので、変数に入れたり、メソッドの引数に渡したりもできます。コントローラーの rescue_from ActiveRecord::RecordNotFound, with: :not_found は、指定した例外が発生したときに not_found メソッドを実行するよう登録する呼び出しです。1つ目の引数として、レコードが見つからないときの例外のクラス ActiveRecord::RecordNotFound を rescue_from に渡しています（第16章「例外がエラー応答になるまで」）。

## self の決まり方（self）

「クラスとインスタンス」の節では、first.title と second.title が同じ title メソッドを実行し、それぞれ自分の @title を返しました。 メソッドの実行中に、いま呼び出しの対象になっているオブジェクトを self と呼びます。 first.title の実行中は self が first で、second.title の実行中は self が second です。@title はそのときの self のインスタンス変数を指します。

レシーバを省略した呼び出しは、self に対する呼び出しになります。「クラスの本体で呼ぶメソッド」の節で、本体に書いた label "メモ帳" が Note.label として呼ばれたのは、クラスの本体では self がそのクラスだからです。 ただし、title = ... のようにレシーバを省略して代入の形で書くと、メソッドの呼び出しではなく、ローカル変数への代入として扱われます。

self はメソッドの中だけでなく、ファイルの一番外側やクラスの本体でも使えます。self が何を指すかは、コードを書いた位置で決まります。

コードの位置 | self |

ファイルの一番外側（トップレベル） | main という名前の、Object のインスタンス |

class Article 〜 end の直下 | そのクラス（Article） |

インスタンスメソッドの中 | メソッドを呼び出されたオブジェクト（レシーバ） |

def self.foo の中 | そのクラス |

すでに定義したクラスの名前でもう一度 class Article と書くと、新しいクラスは作られず、既存の Article にメソッドが追加されます（「クラスの再オープンと Rails のコア拡張」の節で扱います）。whoami は self をそのまま返すメソッドです。equal? は2つが同じオブジェクトのときだけ true を返すので、最後の行から、インスタンスメソッドの中の self はレシーバの a だと分かります。

クラスの本体に書いた p self が Article を表示したとおり、クラスの本体の self はそのクラスです。モデルの本体に書いた has_many :comments が self.has_many(:comments)、つまり Article.has_many(:comments) として実行されるのはこのためです。Rails の DSL（クラス本体に宣言のように書く記法）は、この性質を使っています。

Rails のコードでは、書く場所ごとに self は次のようになります。右の列のメソッドは、どれもレシーバを省略して書くので、その場所の self に対する呼び出しです。

書く場所 | self | レシーバを省略して呼ぶメソッドの例 |

モデルのクラスの本体 | モデルのクラス（Article） | has_many、validates、scope |

モデルのインスタンスメソッドの中（def publish など） | メソッドを呼ばれたレコード（article.publish なら article） | title、save、update |

モデルの def self.〜 の中 | モデルのクラス（Article） | where、order、find_by |

コントローラーのアクションの中 | そのリクエストを処理しているコントローラーのインスタンス | params、render、redirect_to |

同じ where でも、モデルのインスタンスメソッドの中にレシーバなしで書くと、self はレコードなので、レコードに対する呼び出しになります。where はモデルのクラスに対して呼ぶメソッドなので、この場合は NoMethodError です。インスタンスメソッドの中からは Article.where(...) か self.class.where(...) のように、クラスをレシーバにして書きます。

private メソッドとレシーバ

クラスの中だけで使う補助のメソッドは、ほかのコードから呼ばれないように private メソッドにします。private メソッドは、レシーバを省略した形（または self. を付けた形）でしか呼べません。外から obj.private_method の形で呼ぶとエラーになります。

次の例では、タイトルを受け取る Article を定義し、Article.new で作ったインスタンスを a に代入します。strip は、文字列の前後の空白を取り除くメソッドです。

private だけを書いた行より後に定義したメソッドが private になります。この例で private なのは normalized_title だけです。label の中ではレシーバを省略して normalized_title を呼んでいるので実行でき、a.normalized_title はレシーバを付けているので NoMethodError になりました。このときのメッセージは「private method … called」で始まり、メソッドが無いときの「undefined method」とは先頭が違います。メソッドが無いのか、あるが private なのかを、メッセージの先頭で区別できます。

Rails のコントローラーで before_action に指定するメソッドや、Strong Parameters（フォームから受け取った値のうち、保存してよい項目を指定する仕組み）用の article_params を private にするのは、ルーティングから呼ばれるアクションとして公開しないためです（第16章）。

## メソッド探索（method-lookup）

「クラスとインスタンス」の節では、Memo のインスタンスで、Memo に書いていない title を呼べました。 Ruby は呼ばれたメソッドをまず Memo で探し、見つからなければ親クラスの Note で探します。 この節ではこの探す順番を、親クラスのさらに親までたどって確かめます。

obj.foo を実行すると、Ruby は obj のクラスから foo を探し、見つからなければ superclass、さらにその superclass と順にたどります。最初に見つかった定義を実行し、それより上は探しません。これをメソッド探索（method lookup）と呼びます。

ancestors は、メソッド探索でたどる順序を配列で返します。Report → Document → Object → Kernel → BasicObject の順です。Kernel はクラスではなくモジュールですが、Object に組み込まれているので探索の対象になります。モジュールが ancestors のどこに入るかは第5章で説明します。

図 4-5 は、r.to_s と r.frozen? の探索を、ancestors の順に上から並べたものです。to_s は Report に無く、次の Document で見つかります。frozen? はオブジェクトが変更を禁止されているかどうかを返すメソッドで、Report・Document・Object には無く、Kernel で見つかります。コードの最後の2行の owner の値が、それぞれの見つかった場所です。

図 4-5 メソッド探索の順序r.to_s は Document で見つかり、r.frozen? は Kernel で見つかる。

Kernel にも to_s があります（ふつうのオブジェクトで呼べる to_s は、Object ではなく Kernel に定義されています）。しかし、その手前の Document で見つかるので、Kernel の to_s は使われません。このように、親クラスやその先にあるメソッドと同じ名前のメソッドを子クラスで定義すると、「最初に見つかったものを使う」規則によって親の定義が使われなくなります。これをオーバーライド（override）と呼び、親クラスから受け継いだ動作を子クラスで変えたいときに使います。オーバーライドしたメソッドの中から親の定義を呼ぶには super を使います（第5章）。

メソッド探索は、メソッドを呼ぶたびに行われます。そのため、クラスにメソッドを後から追加すると、すでに作られているオブジェクトでも、次の呼び出しから新しいメソッドが使われます。Rails が実行中にクラスへメソッドを追加できるのは、この性質があるためです。

Rails のコントローラーでも同じ規則で探します。class ArticlesController < ApplicationController と書いているので、ArticlesController のインスタンスで呼んだメソッドは、ArticlesController、ApplicationController の順に探されます。ApplicationController に書いた require_login のようなメソッドを、各コントローラーの before_action :require_login で指定できるのはこのためです。同じ名前のメソッドを ArticlesController にも書くと、そちらが先に見つかり、ApplicationController の定義は実行されません。意図せず同じ名前を付けていないかを確かめるときは、ArticlesController.instance_method(:require_login).owner で、探索で見つかるクラスを調べられます。

次の操作できる図は、第5章で扱うモジュールの組み込み方によって、探索の順序がどう変わるかを示します。図の Base は Article の親クラス、Labels はモジュール（メソッドをまとめて定義し、クラスに組み込んで使うもの）で、Article・Base・Labels の3つが同じ名前の label メソッドを定義しています。include で組み込んだモジュールはクラスのすぐ後に、prepend で組み込んだモジュールはクラスより前に探されます。extend はモジュールのメソッドをクラスメソッドとして加える方法で、Article.label の探索は、クラスメソッドが置かれる特異クラスから始まります。

## Object・Kernel・BasicObject（kernel）

クラスを定義すると、ancestors の末尾には必ず Object、Kernel、BasicObject が並びます。それぞれの役割を説明します。

BasicObject：すべてのクラスの最上位にあるクラスです。持っているメソッドは ==、equal?、!、__send__、instance_eval など、ごくわずかです。

Kernel：puts、p、require、raise など、どこからでもレシーバなしで呼べるメソッドを持つモジュールです。これらは Kernel の private メソッドとして定義されています。

Object：通常のクラスの既定の親クラスです。Kernel を組み込んでいるので、すべてのオブジェクトで Kernel のメソッドが使えます。

r は「メソッド探索」の節で作った Report のインスタンスです。1つ目の結果は、BasicObject のインスタンスでレシーバを付けて呼べるメソッドの全部で、8個しかありません。private_instance_methods は、そのクラスやモジュールが持つ private メソッドの名前の一覧を返します。それを使った2行から puts と require が Kernel の private メソッドであること、最後の行から、r に対する puts の探索が Kernel で見つかることが分かります。

クラス本体で puts や require をレシーバなしで呼べるのは、Object を継承したクラスでは、ancestors に Kernel が含まれているからです。モデルやコントローラーのメソッドの中に書く raise や puts も、レシーバを省略した self への呼び出しで、同じように Kernel で見つかります。private メソッドなので、r.puts "x" のようにレシーバを付けて呼ぶと、「private method 'puts' called for an instance of Report」の NoMethodError になります。

BasicObject を直接継承すると、Kernel のメソッドを持たない、ほぼ空のクラスを作れます。このようなクラスは、ほかのオブジェクトへの呼び出しを中継するプロキシ（代理）オブジェクトを作るときに使われます。プロキシは自分に定義されていないメソッドの呼び出しを、次の節で扱う method_missing で受け取って中継先に渡します。Object を継承すると、to_s のような Kernel のメソッドがプロキシ自身で見つかってしまい、中継先に渡りません。BasicObject を継承するのは、こうした名前の衝突を避けるためです。

## メソッドが見つからなかったとき（method-missing）

「オブジェクトとメソッドの呼び出し」の節で 10.upcase が NoMethodError になったのは、Integer のオブジェクトに対して upcase の定義を探しても、見つからなかったためです。 ただし Ruby には、見つからなかった呼び出しを method_missing というメソッドで受け取る仕組みがあります。 method_missing を定義すると、呼ばれた名前や引数を調べて、処理を分けることもできます。

そのため、obj.foo と書いた呼び出しには、def foo の定義が実行される場合と、定義が見つからずに method_missing が名前を調べて処理する場合があります。 ソースを検索して def foo が見つからなくても、呼べないとは限りません。 Rails の Article.find_by_title もこの仕組みで動いていることを、この節の後半で確かめます。

BasicObject までたどってもメソッドが見つからない場合、Ruby は同じ順序で method_missing というメソッドを探して呼び出します。BasicObject が持つ既定の method_missing は NoMethodError（NameError のサブクラス）を発生させます。いつも見ている「undefined method」のエラーは、ここで作られています。なお、レシーバも引数も付けずに書いた名前（foo だけの行など）は、ローカル変数の可能性もあるため NameError（undefined local variable or method）になります。

クラスで method_missing を定義すると、存在しないメソッドの呼び出しを受け取って処理できます。次の例は、設定値を入れたハッシュのキーを、メソッドの名前として使えるようにしたものです。キー "host" の値を s.host で取り出せます。"host" => "db.example.com" は、文字列の "host" をキーにした Hash の書き方です。

この例は次の順に動きます。

s.host：Settings にも、その祖先にも host の定義は無いので、Ruby は method_missing を呼びます。引数の name には、呼ばれたメソッドの名前がシンボル（:host）で入ります。*args には、呼び出しに付けた引数が配列で入ります（この例では使っていません）。

@hash のキーは文字列なので、name.to_s で "host" に変換します。@hash.key?(key) はそのキーがあるかどうかを返し、あれば @hash[key] の値を戻り値にします。

s.port：キー "port" は無いので super を呼びます。super は祖先にある同じ名前のメソッド、ここでは BasicObject の method_missing を呼び、NoMethodError になります。

s.respond_to?(:host)：respond_to? は、その名前のメソッドの定義が無いときに respond_to_missing? を呼び、その結果を返します。キーがあれば true を返すように定義したので、true になりました。

method_missing を定義するときは、対応しない名前を super に渡すことと、respond_to_missing? もあわせて定義することが慣例です。respond_to_missing? を定義しないと、実際には呼べるメソッドに対して respond_to? が false を返し、method(:host) でメソッドオブジェクトを取り出すこともできません。

Rails での例：動的な find_by_〜

ActiveRecord の Article.find_by_title("…") は、title 列の値が "…" の記事を1件探して返すメソッドです。このように列の名前を含むメソッドは、列ごとに def で書かれているのではなく、method_missing で実現されています。次に引用するのは ActiveRecord::DynamicMatchers の該当部分です。def find_by_title はアプリケーションにも Rails のソースにも書かれていません。それでも呼べる理由と、2回目の呼び出しから何が変わるかを、この引用で確かめます。

activerecord/lib/active_record/dynamic_matchers.rb（17〜26行）

ActiveRecord::Base はこのモジュールのメソッドをクラスメソッドとして取り込んでいるので、この method_missing は、モデルのクラスに対する呼び出しが見つからなかったときに呼ばれます。引用の中の self は、Article のようなモデルのクラスです。上から順に読みます。

def method_missing(name, ...)：name には :find_by_title が入ります。... は、受け取った引数をすべてそのまま別のメソッドに渡すための書き方で、6行目の send(name, ...) で使っています。

Method.match(name)：この Method は Ruby の Method クラスではなく、同じファイルで定義された ActiveRecord::DynamicMatchers::Method です。名前が find_by_〜 か find_by_〜! の形のときに、その形を扱うクラスを返します。どちらの形でもなければ偽の値を返します。

match.valid?(self, name)：〜 の部分が、そのモデルのテーブルの列の名前かどうかを調べます。

match.define(self, name)：モデルのクラスに find_by_title という名前のクラスメソッドを定義します。定義されるメソッドの中身は、find_by(title: 引数) に当たる呼び出しです。

send(name, ...)：send は引数で受け取った名前のメソッドを呼ぶメソッドです（第8章「send と public_send：名前を指定してメソッドを呼ぶ」）。ここでは定義したばかりの find_by_title を、最初の呼び出しの引数で呼びます。

else の super：名前の形が違うか、列が無いときは、祖先の method_missing に渡します。最後は NoMethodError になります。Article.find_by_titel("x") のように列の名前を打ち間違えたときは、こちらを通ります。

次の図は Article.find_by_title("x") を呼んだときの流れを、上から順に並べたものです。左の列が1回目の呼び出しで通る流れで、右端の太い青の経路が find_by_title を定義した後の2回目以降の流れです。

find_by_title を呼んだときの流れ模式図。method_missing(name, ...) から send(name, ...) までの5つの箱と、右の NoMethodError の箱が、引用した method_missing の各行に当たる。紫の箱で find_by_title を定義した後の呼び出しは、太い青の経路を通り、method_missing を通らない。

match.define で find_by_title が通常のクラスメソッドとして一度定義されると、2回目以降の呼び出しはメソッド探索で見つかるため、method_missing を通りません。実際に確かめると次のようになります。

bin/rails runner で実行

singleton_class は、クラスメソッドが定義される場所（特異クラス。第5章で説明します）を返します。1行目と4行目は、そこに find_by_title が定義されているかを method_defined? で調べています。

1行目は呼ぶ前で、find_by_title はまだ定義されていません。それでも2行目の respond_to? が true を返すのは、同じファイルの respond_to_missing? が、名前の形と列の有無を method_missing と同じ方法で調べているためです。3行目で1回呼ぶと、4行目では定義済みに変わっています。

アプリケーションと gem のソースを検索しても def が見つからないメソッドに出会ったら、このように method_missing で受けているか、実行時にメソッドを定義している（第8章「define_method と文字列の class_eval：メソッドを作る」）可能性があります。

NoMethodError のメッセージからレシーバを読む

NoMethodError のメッセージには、メソッドを探したレシーバが書かれています。「self の決まり方」の節の Article（Rails を使わない、Ruby だけのクラス）で、3通りのメッセージを出しました。

Ruby 4.0.9 で実行

for の後ろがレシーバです。「for an instance of Article」は Article のインスタンスに対して、「for class Article」は Article クラスに対して呼んだことを表します。この2つは、メソッド名の打ち間違いか、インスタンスとクラスの取り違えを疑います。「for nil」は、メソッド名が正しくても、レシーバが nil だったことを表します。Rails では、find_by が行を見つけられずに nil を返した後や、代入していないインスタンス変数をビューで使ったときに出ます。この場合に直すのは title を呼んでいる行ではなく、レシーバに nil が入った箇所です。

## クラスの再オープンと Rails のコア拡張（open-class）

Ruby ではすでに定義されているクラスに対して、もう一度 class 文を書くと、そのクラスにメソッドを追加できます。新しいクラスが作られるのではなく、既存のクラスが開き直されます。これをクラスの再オープン（open class）と呼びます。String のような組み込みクラス（Ruby に最初から用意されているクラス）も例外ではありません。

Rails を構成する gem の1つである ActiveSupport は、この方法で Ruby の組み込みクラスにメソッドを追加しています。こうして追加されたメソッドを、ActiveSupport のコア拡張と呼びます（第2章「Rails を構成する gem」）。たとえば Rails でよく使う blank? は、Ruby 本体にはないメソッドで、ActiveSupport が Object、NilClass、String などを再オープンして定義しています。

activesupport/lib/active_support/core_ext/object/blank.rb（135〜136行、153〜159行）

引用は String を再オープンしている部分です。途中の行と、blank? の末尾（文字コードが合わないときの処理と end）は省いています。

class String：Ruby の String をもう一度開いています。この中の def blank? は、すべての文字列で呼べるメソッドになります。

BLANK_RE = /\A[[:space:]]*\z/：正規表現（文字の並び方の条件を表す値）を定数に入れています。\A は文字列の先頭、[[:space:]]* は空白文字の0回以上の繰り返し、\z は文字列の末尾を表し、全体で「空文字列か、空白文字だけの文字列」に一致します。

empty? ||：レシーバを省略しているので、self、つまり blank? を呼ばれた文字列に対する empty? です。空文字列ならここで true を返します。

BLANK_RE.match?(self)：空文字列でなければ、その文字列（self）が正規表現に一致するかどうかを返します。英語のコメントは、正規表現の照合は遅いので、空文字列を empty? で先に判定して速くしている、という説明です。

Rails アプリの中では "".method(:blank?).owner が String を返します。Ruby だけのスクリプトで "".respond_to?(:blank?) を調べると false になることから、このメソッドが Rails（ActiveSupport）によって追加されたものだと分かります。

Rails のコードで使われているメソッドが Ruby のリファレンスに載っていないときは、コア拡張の可能性があります。"".method(:blank?).source_location で、定義しているファイルと行を調べられます（第2章「メソッドの定義場所を調べる」）。同じファイルで定義されている present? も含め、コア拡張のメソッドは Rails を読み込まない Ruby のスクリプトでは使えず、呼ぶと NoMethodError になります。

注意

再オープンは、既存のメソッドを意図せず上書きする危険があります。gem 同士が同じクラスに同じ名前のメソッドを追加すると、後から読み込まれた方が使われます。変更が有効になる範囲を限定したい場合は、第5章で扱う Refinements（クラスに加える変更を、using で指定したファイルなどの範囲だけで有効にする仕組み）を検討します。元のメソッドを残したまま、その前後に処理を加えたい場合は、prepend（クラスより先に探されるようにモジュールを組み込む方法）を検討します。prepend の影響はプログラム全体に及びます。

## Rails のモデルで ancestors を確かめる（rails-ancestors）

ここまでの知識を使って、Rails のモデルの ancestors を見てみます。次のコードの a は Article のインスタンスではなく、ancestors が返した配列です。first(7) は先頭の7個、last(6) は末尾の6個を取り出します。

bin/rails runner で実行（has_many :comments を持つ Article）

Article のメソッド探索では、78個のクラスとモジュールを順にたどります。Article の superclass は ApplicationRecord、その superclass は ActiveRecord::Base、その superclass は Object、さらにその superclass は BasicObject です。クラスはこの5つで、残りの73個はすべてモジュールです。

図 4-6 Article.ancestors の構成Rails 8.1.4.1 で has_many :comments を持つ Article の場合。左の数字は配列の添字。7〜71番目は個別の名前を省略している。

図4-6 から、次のことが読み取れます。

Article の直後に Article::GeneratedAssociationMethods があります。第2章「メソッドの定義場所を調べる」で見たとおり、has_many :comments が作る comments メソッドはこのモジュールに定義されています。モデルで def comments を書くとこのメソッドより先に見つかるので上書きでき、中で super を呼べば元の comments を実行できます。

その次の Article::GeneratedAttributeMethods には、title や title= などの属性のメソッドが定義されます（第21章「属性メソッドの中身」）。これも Article より後にあるので、モデルに def title を書くと Article の定義が先に見つかり、その中の super で Rails が定義した title を呼べます。

ActiveRecord::Base の後には65個のモジュールが並びます。save や valid? など、モデルで使うメソッドのほとんどはこれらのモジュールに定義されています。

Object の後にも、ActiveSupport などが組み込んだモジュールがあります。try メソッドを持つ ActiveSupport::Tryable はその1つです。

あるメソッドがこの78個のどこで見つかるかを知りたいときは、配列を目で追う代わりに Article.instance_method(:save).owner のように owner を調べます。返るのは、メソッド探索で最初に見つかるクラスかモジュールです（第2章「メソッドの定義場所を調べる」）。

モジュールがなぜこの位置に入るのか、同じ名前のメソッドが複数のモジュールにあるとどうなるのかを、次の第5章で説明します。

## まとめ（summary）

Ruby の値はすべてオブジェクトで、メソッドは「レシーバ.メソッド名(引数)」の形で呼び、戻り値を受け取ります。呼べないメソッドを呼ぶと、NoMethodError の例外が発生します。

クラスから new で作ったオブジェクトがインスタンスです。@ で始まるインスタンス変数は、インスタンスごとに値を持ちます。< で親クラスを指定すると、そのメソッドを継承します。

クラスの本体のコードは、クラスの定義を読み込むときに実行されます。attr_reader・has_many・before_action は、本体で呼んでクラスにメソッドや設定を加えるクラスメソッドです。

Rails のコードは、括弧・レシーバ・最後の引数の {} を省略したメソッド呼び出しです。validates :title, presence: true は self.validates(:title, { presence: true }) と同じです。

「名前: 値」の引数は、受け取る側の定義によって、キーワード引数として届くか、最後の Hash として届くかが変わります。属性への代入は self.title = のように self. を付けて書きます。

オブジェクトはインスタンス変数とクラスへの参照を持ちます。メソッドはクラスが持ちます。

クラスもオブジェクトで、その class は Class です。class（何のインスタンスか）と superclass（何を継承しているか）は別の関係です。

self はコードの位置で決まります。クラス本体では self はクラスなので、has_many :comments は Article に対するメソッド呼び出しになります。

メソッド探索は ancestors の順に進み、最初に見つかった定義を実行します。見つからなければ method_missing が呼ばれます。

method_missing を定義するときは respond_to_missing? も定義します。ActiveRecord の find_by_〜 は初回の呼び出し時に通常のメソッドを定義します。

ActiveSupport のコア拡張（blank? など）は、クラスの再オープンで組み込みクラスにメソッドを追加しています。
