# 関連と読み込み方式・N+1 問題

記事一覧で各記事のコメントを表示すると、記事を1件増やすだけで SQL がもう1回増えることがあります。記事とコメントを結ぶ列を確認し、同じ画面を少ない問い合わせで表示する方法を比べます。

- has_many と belongs_to の向きと、2つの表を結ぶ列を説明できる

- 一覧を繰り返し表示するコードで N+1 が起きる箇所を SQL ログから見つけられる

- 関連する行で記事を絞る場合と、表示に使うコメントを先に取得する場合でメソッドを選べる

## 外部キーでテーブルをつなぐ（foreign-key）

ブログの記事にはコメントが付きます。1件の記事に付くコメントは、0件のこともあれば何十件のこともあります。デモでは、コメントを comments テーブルに1件1行で保存し、各行に「どの記事のコメントか」を記録しています。テーブルを分けて、別のテーブルの行を外部キーで指す理由は 第18章「なぜテーブルを分けて JOIN でつなぐのか」 で、主キーと外部キーとは何かは 第17章「データベースとテーブル」 で扱いました。デモの MySQL で、記事3件と、それらに付いたコメントを読みました。

MySQL 8.4.13 での実行結果（デモの demo_development）

comments の id が 1・2・3 の行は article_id が 5 なので記事5のコメントで、id が 727 の行は記事6のコメントです。記事7を指す行は無いので、記事7のコメントは0件です。article_id が comments の外部キーです。1件の記事に複数のコメントが対応する1対多の関係では、外部キーを「多」の側（comments）に置きます（図 23-1）。

外部キーの列は整数の列なので、そのままでは存在しない記事の id も入ってしまいます。それを防ぐのが外部キー制約（foreign key constraint）です。制約は、行を追加・変更・削除するときに MySQL が確かめる条件で、条件に合わない変更は拒否されます。デモの comments テーブルには「article_id は articles の id のどれかを指す」という制約があり、存在しない記事（id が 999999）を指すコメントの INSERT は拒否されました。

SHOW CREATE TABLE comments の結果（一部）と、INSERT の結果

CONSTRAINT の行が外部キー制約で、KEY の行は article_id の索引です。索引は、列の値から行をすばやく探すために MySQL が作るデータで、WHERE article_id = 5 のように外部キーで探すときに使われます（第19章「インデックスは列の値の順に並べた別のデータ」）。fk_rails_3bf61a60d3 や index_comments_on_article_id は、Rails のマイグレーション（テーブルの構造を変える Ruby のファイル）で制約と索引を作ったときに付いた名前です。

図 23-1 外部キーでつないだ2つのテーブルデモの MySQL で読んだ articles と comments の行をもとにした図。

## 関連の宣言と JOIN の条件（join）

記事のタイトルとコメントの本文を並べて表示するには、2つのテーブルの値が必要です。SQL の JOIN を使うと、ON に書いた条件に合う行どうしを横につないだ結果を1回の SELECT で受け取れます。INNER JOIN と LEFT OUTER JOIN の違いと、1対多の関係をつなぐと「1」の側の行が相手の数だけ増えることは、第18章「JOIN：関連する行を横につなぐ」 で扱いました。

JOIN の SQL を自分で書くと、ON に「comments の article_id が articles の id と等しい」という条件を毎回書くことになります。Rails では、2つのモデルがつながっていることを、モデルのクラスに一度だけ宣言しておけます。このモデルどうしのつながりを関連（association）と呼び、has_many や belongs_to などのメソッドで宣言します。

デモの Article には has_many :comments（記事は複数のコメントを持つ）、Comment には belongs_to :article（コメントは1件の記事に属する）が書かれています。joins に関連の名前を渡すと、Rails はその関連の宣言から JOIN の SQL を作ります。joins(:comments) で記事とコメントをつなぎ、pluck（指定した列の値だけを配列で返すメソッド）で2つの id を取り出しました。

デモのアプリケーションでの実行結果（SQL の末尾のコメントは省略）

コードには ON の条件を書いていませんが、SQL には ON `comments`.`article_id` = `articles`.`id` が入りました。外部キーの列名 article_id は、Rails が名前の規約から決めています。has_many :comments の場合は、宣言したモデルの名前 Article に _id を付けた article_id です。記事5はコメントの数だけ3回現れ、コメントの無い記事7は結果に出ません。相手の無い行も残す LEFT OUTER JOIN は left_outer_joins(:comments) で作り、ON の条件は同じです。

結果の行が相手の数だけ増えることは、この章の後半でもう一度問題になります。「eager_load：JOIN の1回で読む」の節では Rails が結果の行から記事を組み立てるときに、「joins との違い」の節では記事の件数を数えるときに関わります。

次の節では著者と記事を例に、関連の宣言の書き方と、関連を通して読む・作る・削除するメソッドを見ていきます。

## 関連の基本的な使い方（basics）

関連は、2つのモデルのつながりを has_many や belongs_to でモデルのクラスに宣言したものです（「関連の宣言と JOIN の条件」の節）。 関連を宣言するのは、相手の行を読むたびに外部キーの値を条件に書かなくて済むようにするためです。 たとえば記事の著者を読むとき、関連が無ければ Author.find(article.author_id) と書きます。著者が書いた記事を読むなら Article.where(author_id: author.id) です。 関連を宣言すると、同じ読み込みを article.author、author.articles と書けます。関連を通して記事を作れば、author_id の値も Rails が入れます。

この節では著者と記事を例にします。著者と記事も、1人の著者が複数の記事を書く1対多の関係です。デモの articles テーブルでは、記事側の author_id が著者の id を保存する外部キー（foreign key）です。 MySQL の外部キー制約も付け、存在しない著者の id を入れられないようにしています。

has_many や belongs_to は、テーブルにすでにある列を Ruby から使うための宣言で、列や制約は作りません。author_id の列と外部キー制約は、マイグレーション（テーブルの構造を変える Ruby のファイル）で作ります。 マイグレーションを実行すると、Rails はその時点のテーブルの構造を db/schema.rb に書き出します。 次の抜粋では、create_table がテーブルと列を、t.index が索引を、add_foreign_key が外部キー制約を表します。

db/schema.rb（デモ、抜粋）

モデルには、外部キーを持つ側に belongs_to を、相手の側に has_many を書きます。belongs_to :author は「自分の author_id と同じ id を持つ authors の行」を、has_many :articles は「author_id が自分の id と同じ articles の行」を相手にします。外部キーの列名は関連の名前から決まり、belongs_to :author なら author_id です。どちらの宣言も、関連の名前と同じ名前のメソッドを定義します。has_many :articles を書くと author.articles を、belongs_to :author を書くと article.author を呼べるようになります。

app/models/author.rb・article.rb（デモ、抜粋）

図 23-2 外部キーと関連のメソッド模式図。下段の SQL は、この節の実行結果を短く書いたもの。

関連を通して読む・作る

著者を1人作り、関連のメソッドで記事を作って読みました（デモのアプリケーションで実行）。

author.articles.create! は、author_id に著者の id を入れて INSERT しました。INSERT の前後の BEGIN と COMMIT は、複数の変更をまとめて確定するための SQL で、Rails は保存の SQL を送るときに一緒に送ります（第20章「Transaction：まとめて確定し、まとめて取り消す」）。author.articles には、where のように条件を続けられ、count は件数だけを数える SQL になります。逆向きの x.author は、x の author_id を使って authors から1件を読みます。

build は、author_id を入れたオブジェクトを作るだけで、保存はしません。create! と build の関係は、第21章「基本操作と使い分け」で見た create! と new の関係と同じです。belongs_to の側からは、author: に相手のオブジェクトを渡すと author_id が設定されます。

belongs_to の存在の検証

belongs_to は、既定で相手のレコードが存在することを検証します。検証（バリデーション）は、保存する前に Rails が値を確かめる処理で、条件に合わなければ保存しません（第24章「保存する前に値を検証する」）。デモの Comment は belongs_to :article なので、記事を指定しないと保存できません。 次のコードの valid? は、保存せずに検証だけを実行して結果を返すメソッドで、失敗の理由は errors に入ります。

デモの Article は、著者のいない記事も保存できるように optional: true を付けて、この検証を外しています。この検証が SQL を実行する場合があることは第24章「バリデーション」で扱います。

親を削除するときの dependent

上で作った author には、記事が2件（10007 と 10008）残っています。この著者を削除しようとしました。

記事が author_id で著者を指しているので、MySQL の外部キー制約が DELETE を拒否し、ActiveRecord::InvalidForeignKey という例外になりました。ROLLBACK は BEGIN の後の変更をすべて取り消す SQL で、著者も記事も残っています。外部キー制約が無いデータベースでは、この DELETE は成功し、存在しない著者を指す記事が残ります。著者と一緒に記事も削除するなら、has_many に dependent: :destroy を指定します。

dependent: :destroy は、著者を削除する前に記事を読み込み、1件ずつ destroy します（記事ごとに ActiveStorage の添付を調べる SELECT もありましたが、省略しています。ActiveStorage は画像などのファイルをレコードに添付する Rails の機能です）。1件ずつ destroy するので、記事のコールバック（保存や削除の前後に Rails が呼ぶメソッド。第24章「保存の前後に処理を足すコールバック」）も実行されます。その代わり、記事の数だけ SQL が増えます。ほかに、コールバックを実行せずに1つの DELETE で消す :delete_all、外部キーを NULL にする :nullify、記事が残っていれば例外を投げて削除しない :restrict_with_exception などがあります。子のレコードを親と一緒に消してよいか、残すべきかで選びます。

記事とタグのような多対多のつながりは、中間のテーブル（taggings）を通す has_many :through で表します（この章の後の節）。次の節からは、has_many や belongs_to が定義したメソッドが、どのオブジェクトを使い、いつ SQL を実行しているかを見ていきます。

## 関連を表すオブジェクト（objects）

article.comments を呼んだとき、Rails は2種類の情報を使います。 1つは、相手のモデルが Comment で、外部キーの列が article_id だという関連の定義です。これは has_many :comments の1行から決まり、どの記事でも同じです。 もう1つは、その記事のコメントをすでに読み込んだか、読み込んだならどのコメントかという状態です。これは記事ごとに違います。 そこで Rails は、関連の定義はクラスに1つ、読み込みの状態はレコードごとに1つ、別々のオブジェクトとして持ちます。

この節に出てくるクラス名は、アプリケーションのコードには書きませんが、調査のときに目に入ります。コンソールで article.comments.class を調べると CollectionProxy を含む名前が返り、関連の読み込み中に例外が起きると、バックトレース（例外が起きるまでに呼ばれたメソッドの一覧）に associations/association.rb の行が並びます。関連の定義を表すオブジェクトをリフレクション（reflection）、レコードごとの読み込みの状態を表すオブジェクトを Association と呼びます。この2つに、has_many の a.comments が返す CollectionProxy を加えた3種類が、関連に関わるオブジェクトです（表の a は記事のレコードです）。

オブジェクト | 持っている情報 | 作られる数 | 取り出し方 |

リフレクション（HasManyReflection など） | 関連の定義。関連の名前、相手のモデル、外部キーの列名 | モデルのクラスに、関連1つにつき1つ | Article.reflect_on_association(:comments) |

Association（HasManyAssociation など） | 1件のレコードの関連の状態。持ち主のレコード、読み込んだ相手、読み込み済みかどうか | レコード1件に、関連1つにつき1つ。初めて使うときに作る | a.association(:comments) |

CollectionProxy | has_many の a.comments が返すオブジェクト。where などを続けられ、相手の読み込みは Association に任せる | Association 1つにつき1つ | a.comments |

has_many :comments は、クラスにリフレクションを登録し、comments などのメソッドを、Rails が Article 用に作ったモジュール Article::GeneratedAssociationMethods に定義します。このモジュールは Article に include されているので、a.comments のように呼べます（第8章「モデルに書いていないメソッド」）。生成された comments は association(:comments).reader を呼びます。association は、関連の名前を受け取って Association のオブジェクトを返すメソッドです。次のソースで、Association がいつ作られ、どこに保存されるかを確かめます。

activerecord/lib/active_record/associations.rb（53〜65行目）

2行目の association_instance_get(name) は、レコードのインスタンス変数 @association_cache（関連の名前をキーにしたハッシュ）から、作成済みの Association を取り出します。まだ作っていなければ nil を返します。

nil のときだけ if の中へ進みます。self.class._reflect_on_association(name) は、クラスに登録されたリフレクションを名前で探します。unless reflection = … は、探した結果を変数 reflection に代入し、結果が nil なら中の行を実行する書き方です。宣言していない関連の名前を渡すと、ここで AssociationNotFoundError になります。

reflection.association_class は、関連の種類に対応するクラスを返します。has_many なら HasManyAssociation です。.new(self, reflection) で持ち主のレコード（self）とリフレクションを渡して Association を作り、association_instance_set で @association_cache に保存します。

同じレコードで2回目に呼ぶと、2行目で保存済みのオブジェクトが返るので、if の中は実行されません。

Association は、持ち主のレコード（owner）、リフレクション、読み込んだ相手（target）、読み込み済みかどうかを持ちます。@association_cache はレコードのインスタンス変数なので、Article.find(1) を2回呼んで得た2つのオブジェクトは、同じ記事でも別々の Association を持ちます。片方で comments を読み込んでも、もう片方は未読み込みのままです。デモのアプリケーションで、3種類のオブジェクトのクラスを確かめました。

1〜3行目の reflect_on_association は、クラスに登録されたリフレクションを返します。リフレクションのクラスは関連の種類ごとに違い、through: を付けた tags は ThroughReflection です。5行目の a.association(:comments) は、上で読んだメソッドが作った HasManyAssociation を返します。6行目の Comment::ActiveRecord_Associations_CollectionProxy は、Rails が Comment モデル用に作った CollectionProxy のサブクラスです。

a.comments が返す CollectionProxy は Relation のサブクラスです（collection_proxy.rb の 31 行目）。そのため a.comments.where(...) のように条件を続けられ、この時点ではまだ SQL を実行しません。belongs_to の a.author は、未読み込みなら reload で読み込んでから相手のレコードを返します（singular_association.rb の 7〜15 行目）。

図 23-3 関連を表すオブジェクト上の実行結果と associations.rb・association.rb を読んでまとめた模式図。

図 23-3 の左上がクラスに登録されたリフレクション、左下がレコードの @association_cache、中央が Association、右が a.comments と a.author の返すものです。Association が持つ「読み込み済みかどうか」は、コードを書くときに次の違いとして現れます。

a.comments.each を同じレコードで2回呼んでも、SELECT は1回です。1回目に読み込んだレコードを target に保存し、2回目はそれを使います。

a.comments.where(...) や a.comments.order(...) は新しい Relation を作るので、target を使わず、呼ぶたびに SELECT を実行します。

読み込み済みの a.comments は、その後に別の処理がコメントを追加しても、読み込んだ時点の内容のままです。読み直すときは a.comments.reload を呼びます。

target が未読み込みのときに相手を読み込むメソッドが、Association の find_target です。次のソースで、SQL を実行する前に何を判定し、読み込んだレコードに何を設定するかを確かめます。

activerecord/lib/active_record/associations/association.rb（260〜286行目）

find_target は、読み込みを禁止する設定の確認、相手を読む SQL の準備、SQL の実行と読み込んだレコードへの設定、の順に進みます。上から順に読むと次のとおりです。

先頭の violates_strict_loading? は、遅延読み込み（a.author のように関連を参照した時点で相手を読み込むこと）を禁止する設定に違反していないかの判定です（strict_loading の節）。違反していれば、SQL を実行する前に例外を投げます。

scope は、この関連の相手を読む Relation です。上の実行例の a.comments.to_sql が返した、WHERE `comments`.`article_id` = 1 の付いた SELECT に当たります。

skip_statement_cache?(scope) は、has_many :comments, -> { order(:id) } のように関連に条件や並び順を付けた場合などに真になります。このときは scope.to_a で、ふつうの Relation と同じ手順で SQL を作って実行します。async は load_async（SQL の結果を待たずに次の処理へ進むためのメソッド）から呼ぶときの引数で、通常は false です。

それ以外の場合は、reflection.association_scope_cache が、値の部分を差し替えられる SQL の文（ステートメントキャッシュ）を関連ごとに1回だけ作って保存します。find が使うものと同じ仕組みです（第22章「first・find・count などの SQL」）。binds は差し替える値で、comments なら持ち主の記事の id、author なら記事の author_id です。

sc.execute(binds, c, …) do |record| … end は SQL を実行し、結果の行から作ったレコードを1件ずつブロックに渡します。c は klass.with_connection がブロックに渡す、データベースとの接続です。ブロックの中の set_inverse_instance(record) は、読み込んだコメントの article に持ち主の記事を入れます（inverse_of の節）。set_strict_loading(record) は、持ち主の strict_loading の設定を、読み込んだレコードに引き継ぎます。

次の図はこの節で読んだ association、reader、find_target を、a.author を呼んだときに動く順に並べたものです。左の列を上から下へたどり、判定の結果が分かれると右の箱へ進みます。

a.author を呼んでから著者を返すまで模式図。associations.rb と association.rb の引用と、singular_association.rb の reader を、belongs_to の a.author を例にまとめたものです。実線の矢印は処理の流れを表します。宣言していない関連の名前で起きる AssociationNotFoundError と、関連に条件を付けたときに scope.to_a で読む経路は省略しています。

関連の読み込みで例外が起きたとき、バックトレースに find_target の行があれば、先読みしていない関連をその場で読み込んだ所で起きたと分かります。

## 一対一の関連と、親を消すときの方針（association-lifecycle）

1人の著者がプロフィールを最大1つだけ持つ場合のように、一方の1行に相手の行が最大1行だけ対応する関係を一対一と呼びます。この場合は Author に has_one :author_profile、AuthorProfile に belongs_to :author を書きます。 外部キー author_profiles.author_id は belongs_to を書く側のテーブルにあります。同じ著者のプロフィールが2件作られないように、author_id には一意索引（同じ値の行を2つ保存できない索引）を置きます。次は、この構成を書いた説明用の例です（デモのアプリケーションには無いモデルです）。

一対一の関連の宣言と、テーブルを作るマイグレーション（説明用の例）

has_many の author.articles が複数のレコードを返すのに対し、has_one の author.author_profile は1件のレコードか nil を返します。has_one と書いても、author_id が同じ行を2つ INSERT することは防げません。マイグレーションの t.references :author は author_id の列を作る書き方で、foreign_key: true で外部キー制約も作ります。index: { unique: true } が author_id に一意索引を作るので、2件目の保存をデータベースが拒否します。

多対多の関係（記事とタグのように、どちらの側からも相手が複数ある関係）は、記事とタグの組を1件1行で記録する中間のテーブルで表します（has_many :through の節）。宣言の書き方は2つあります。has_and_belongs_to_many は、中間のテーブルを使うが、中間のテーブルに対応するモデルを用意しない宣言です。中間のテーブル自体はマイグレーションで作ります。中間の行に列やメソッドを足す必要がない場合に選べます。中間の行にタグを付けた日時などの列を持たせたり、検証やメソッドを書いたりする場合は、中間のモデルを用意する has_many :through を使います。

親を削除するときに子をどうするかは、「関連の基本的な使い方」の節で dependent: :destroy を例に見ました。選択肢ごとに、設計のときに確かめることを並べます。

has_many の dependent: | 親の削除時 | 設計で確かめること |

:destroy | 子ごとに destroy を呼ぶ | 子のコールバックや孫の削除も必要か |

:delete_all | 子をまとめて削除する | 子のコールバックを実行しなくてよいか。孫のテーブルの外部キー制約で失敗しないか |

:nullify | 子を残し、外部キーを NULL にする | DB が NULL を許可するか |

:restrict_with_error | 子があれば親にエラーを付けて削除を中止する | 利用者に残っている理由を示せるか |

どれを選ぶかは、子が親なしで意味を持つかで決まります。記事とコメントのように、親を消したら子も不要になる関連では :destroy や :delete_all を選びます。記事と著者のように、著者を消しても記事は残したい関連では :nullify や :restrict_with_error を選びます。dependent は親を削除するときの子の扱いを決める指定なので、親の側（has_many や has_one を書く側）に書きます。

dependent: :destroy は Rails のコールバックとして動くので、author.destroy を呼んだときだけ働きます。Author.where(...).delete_all や、MySQL に直接送った DELETE では働きません。これに対して、DB の ON DELETE CASCADE は外部キー制約に付ける指定で、親の行が削除されると、MySQL がその行を指す子の行も削除します。マイグレーションでは add_foreign_key :articles, :authors, on_delete: :cascade と書きます。

ON DELETE CASCADE は、SQL で直接削除した場合も含めて、どの経路で親を削除しても働きます。MySQL が子の行を消すので、子のモデルのコールバックは実行されません。

dependent: :destroy は、子のモデルのコールバックを実行できます。ただし、author.destroy のようにモデルを通して削除したときだけ働きます。

子を消すときにコールバックで実行したい処理があるか、Rails を通さない削除でも子を残さないようにしたいかで使い分けます。

## has_many :through（through）

1件の記事には複数のタグが付き、1つのタグは複数の記事に付きます。1つの列には id を1つしか入れられないので、この多対多の関係は articles と tags のどちらに外部キーを置いても表せません。そこで中間のテーブル taggings を作り、「どの記事にどのタグが付いているか」を1件1行で保存します。taggings の行は、article_id と tag_id の2つの外部キーを持ちます。

中間のテーブルを通す関連の宣言（Article はデモの抜粋。Tagging と Tag はこの関連に必要な宣言を書いた例）

has_many :tags, through: :taggings は、「自分の taggings をたどり、それぞれの tag を集めたもの」を tags という関連にする宣言です。through: に書く名前は、同じモデルに宣言した関連の名前（ここでは has_many :taggings）です。

has_many :tags, through: :taggings は、中間のテーブルを JOIN して相手を読み込みます。リフレクションは ThroughReflection です。「関連を表すオブジェクト」の節の a（Article.find(1)）で、タグを読み込みました。

SQL は1回です。FROM は相手の tags で、INNER JOIN `taggings` ON `tags`.`id` = `taggings`.`tag_id` が、タグと、そのタグを指す taggings の行をつなぎます。WHERE `taggings`.`article_id` = 1 が、記事1の taggings だけに絞ります。SELECT するのは `tags`.* なので、返るのは Tag のレコードです。記事にタグを付ける a.tags << tag は、taggings に行を1つ INSERT します。

through の関連を preload すると（preload は関連をまとめて先に読み込む方法で、後の節で扱います）、まず中間の taggings を、次に tags を、それぞれ IN で読み込みます。

デモの taggings テーブルには、(article_id, tag_id) の2列を組にした一意の複合索引があります。一意なので、同じ記事に同じタグを付ける行を2つ保存することはできません。この索引は article_id を先頭の列にしているので、WHERE taggings.article_id = ? の検索にも使えます（第19章「複合インデックスは列の順序で並ぶ」）。

## 複数種類のモデルを指す関連（polymorphic-association）

記事にもコメントにも「いいね」のようなリアクションを付けたいとします。belongs_to :article と書くと、相手は記事に決まり、コメントを指せません。そこで reactions テーブルに、対象のモデルのクラス名を入れる reactable_type と、対象の行の id を入れる reactable_id の2つの列を置きます。 このように、型を表す列と id の列の2つで、行ごとに違うモデルを指せる関連をポリモーフィック関連（polymorphic association）と呼びます。Rails はこの2つの値を見て、どのモデルのどの行を読むかを決めます。

reactions テーブルの行の例（説明用）

reactable_type には、対象のモデルのクラス名が文字列で入ります。id が 1 の行は id が 5 の記事へのリアクション、id が 2 の行は id が 727 のコメントへのリアクションです。記事用とコメント用に2つのテーブルを作らず、1つの reactions テーブルで両方を扱えます。モデルの宣言は次のとおりです。

一つの関連を記事とコメントで使う

belongs_to :reactable, polymorphic: true は、相手のモデルを1つに決めず、reactable_type と reactable_id の2つの列で相手を決める宣言です。相手の側の has_many :reactions, as: :reactable の as: には、その belongs_to の名前を書きます。読むときの条件は次のようになります。

reaction.reactable は、reactable_type が Article なら articles テーブルから、Comment なら comments テーブルから、id が reactable_id の行を読みます。

article.reactions は、reactions テーブルを reactable_type = 'Article' AND reactable_id = 5 のように、型と ID の両方の条件で読みます。型の条件が無いと、id が 5 のコメントへのリアクションも混ざるためです。

article.reactions は型と ID の2つの条件で探すので、reactable_type と reactable_id の複合索引を置きます。マイグレーションで t.references :reactable, polymorphic: true と書くと、2つの列とこの複合索引が作られます。同じ著者が同じ対象へ1回だけ反応できる仕様なら、[author_id, reactable_type, reactable_id] に一意索引を置きます。

ポリモーフィック関連には、通常の関連に無い制限があります。

外部キー制約は「この列は articles の id を指す」のように相手のテーブルを1つに決めて書きます。reactable_id が指すテーブルは行ごとに違うので、外部キー制約を付けられず、存在しない記事の id を reactable_id に入れても MySQL は拒否しません。存在しない行を指す値を DB で確実に拒否したい場合は、記事用とコメント用に別の中間テーブルを作り、それぞれに外部キー制約を付ける方法を検討します。

reactable_type にはクラス名が保存されているので、Article を別の名前に変えるときは、保存済みの行の値も新しい名前に更新する必要があります。

一覧を読むときに関連の相手もまとめて読んでおく先読み（次の節で扱います）では、対象の型ごとに問い合わせが分かれます。たとえば reactions の一覧で preload(:reactable) を使うと、相手を読む SELECT は記事用とコメント用に分かれます。型の種類が多いと問い合わせも増えるので、ログで確かめます。

次の図で関連の種類を選ぶと、一対一・多対多・ポリモーフィックのそれぞれで、どのテーブルのどの列が相手の主キーを指すかを比べられます。

関連の種類

一対一多対多ポリモーフィック

author_profiles

id

author_id

author_id が参照authors.id

著者を指す author_id を一意にすると、同じ著者のプロフィールは最大1行になります。

関連を表す列と参照先模式図。参照に使う列を持つテーブルから、対象の主キーに矢印を向けています。

## N+1 問題（n-plus-one）

記事の一覧に著者名を表示する場面を考えます。記事の行には著者の id（author_id）しか無く、著者名は authors テーブルにあります。belongs_to :author の関連（「関連の基本的な使い方」の節）があれば、著者は article.author で読めます。 このとき著者がまだ読み込まれていなければ、Rails はその時点で著者を読む SQL を実行します。 このように、関連の相手を参照した時点で読み込むことを遅延読み込み（lazy loading）と呼びます。

遅延読み込みなら、関連を参照しない画面で余分な SQL を送らずに済みます。一方、一覧のループの中で参照すると、記事ごとに SQL が実行されます。 記事ごとに著者が異なり、ほかに再利用できる結果も無いなら、3件の記事で次のような問い合わせが起きます。

記事3件の著者を別々に取得する場合

一覧を取得する1回に、記事の件数 N と同じ回数の問い合わせが加わり、合計 N+1 回になります。これをN+1 問題（N+1 queries）と呼びます。 1件ずつ表示する Ruby のループが短くても、SQL の回数はデータの件数に合わせて増えます。

SQL を1回実行するたびに、アプリケーションは MySQL に SQL を送り、結果が返るまで待ちます。このやり取りを往復と呼びます。 1回の往復は短くても、記事が100件なら、著者を読む往復も100回になり、その分だけ応答時間が長くなります。

デモのアプリケーションで、公開済みの記事5件の著者名を表示するコードを実行しました。開発環境では、実行した SQL がログに1行ずつ出ます。下の実行例の [Article Load] は Article の、[Author Load] は Author のレコードを読み込んだ SQL という意味です。

x.author&.name の &. は、author が nil のとき（著者のいない記事）に name を呼ばず nil を返す Ruby の書き方です。ログの1行目が記事5件の SELECT で、2〜6行目は WHERE `authors`.`id` = の後の値だけが違う同じ形の SELECT です。この5行は、each のブロックが x.author を呼ぶたびに1行ずつ出ました。

このログでは N が5で、一覧の1回と著者の5回を合わせて SQL が6回です。対策は、一覧を読み込むときに、後で使う関連もまとめて読み込んでおくことです。これを先読み（eager loading）と呼びます。Rails には先読みの方法として preload、eager_load、includes の3つがあります。

図 23-4 読み込み方式と SQL の回数デモのアプリケーション（MySQL 8.4.13）で、公開済みの記事5件と著者を読み込んだときの SQL。

図 23-4 の上段は先読みをしない場合で、記事ごとに著者を取得しています。中段の preload は、必要な著者を1回の SELECT でまとめて取得します。下段の eager_load は、記事と著者を JOIN で同時に取得します。 著者がすべて異なり、関連をまだ読み込んでいない場合、記事20件なら21回、100件なら101回になります。 これは仕組みから求めた回数で、新たな実測値ではありません。クエリキャッシュ（同じリクエストの中で、同じ SELECT の結果を再利用する仕組み。第22章「クエリキャッシュ」）や取得対象によって実際の回数は変わりますが、「一覧の件数に応じて追加の問い合わせが増える」点に注目します。

一覧画面に必要な関連の指定

次のコードは、記事のタイトルと著者名を並べる画面の例です。ビューは HTML を作るテンプレートで、詳しい仕組みは第27章で扱います。 著者名を表示する行で SQL が実行されるため、コントローラーだけを見ると N+1 を見落とします。

修正前：コントローラーで記事だけを取得する

一覧のビュー：各記事の著者名を表示する

修正後：表示に必要な著者をまとめて読み込む

ビューのコードは同じです。記事を読み込むときに著者も取得済みになるので、各行の author を参照するための追加 SQL が不要になります。 この単純な belongs_to の例では、記事が1件以上あり著者も存在するとき、記事の取得と著者の取得の計2回です。 preload の内部処理と、includes・eager_load との違いは次の各節で説明します。

補足

SQL の回数だけを最小にすればよいわけではありません。不要な関連まで読み込むと、取得する行数とメモリー使用量が増えます。 表示に必要な関連だけを指定し、一覧の件数にも上限を設けます。JOIN では結果の行が増えることもあるため、回数に加えて処理時間や取得量を確認します。

## preload：別の SELECT でまとめて読む（preload）

記事を先に取得すると、必要な author_id の一覧が分かります。 その id に一致する著者を1回の SELECT で取得し、id で対応付けて各記事の author に入れておけば、著者ごとの問い合わせを避けられます。 SQL の IN (...) は、指定した複数の値のどれかに一致するという条件です。

preload は、この手順で関連を読む方法です。記事を読む SQL と著者を読む SQL は別々で、この例では合わせて2回です。 どの記事にどの著者を入れるかという対応付けも、preload の処理に含まれます。

Rails の中で preload の処理を始めるのは、Relation が記事のレコードを作った直後に呼ぶ preload_associations です（呼び出し元の exec_queries は 第22章「実行してレコードにする」）。次のソースでは、preload に渡した関連と、JOIN を使わないと判定された includes の関連が、どちらもここで読み込まれることを確かめます。

activerecord/lib/active_record/relation.rb（1349〜1356行目）

2行目の preload_values は、preload(:author) で指定した関連の一覧です。

3行目は、eager_loading? が偽のとき、includes で指定した関連（includes_values）も加えます。eager_loading? は includes の関連を JOIN で読むかどうかの判定で、includes の判定の節で読みます。

5〜7行目で、関連ごとに Preloader を作り、call で読み込みを実行します。Preloader に渡す4行目の scope は、Relation に strict_loading（後の節）が指定されているときだけ StrictLoadingScope になり、それ以外は nil です。

Preloader は、読み込んだ記事の author_id を集め、scope.where(association_key_name => keys) で相手をまとめて読み込みます（associations/preloader/association.rb の 41〜57 行目）。読み込んだ著者は、各記事の Association（記事ごとに関連の読み込み状態を持つオブジェクト。「関連を表すオブジェクト」の節）に、読み込んだ相手（target）として入れられ、読み込み済みになります。読み込み済みの関連を参照しても SQL は実行されないので、ループの中で x.author を呼んでも SQL は増えません。

次の図は記事を読んでから各記事の author が読み込み済みになるまでを、①から④の順に並べたものです。上の段に①から③の処理を、下の段に読み込んだ記事と著者を並べています。下の段の破線の矢印は④で記事と著者を対応付けた結果を表します。

preload が著者を各記事に入れるまで模式図。author_id と著者の id は、上の実行結果（SQL 2回）の値です。破線の矢印は記事の author の target が指す著者を表します。

preload の SQL はテーブルごとに独立しているので、各 SQL は単純です。その代わり、記事を読む SQL には authors テーブルが入らないので、著者名のような関連のテーブルの条件で記事を絞り込むことはできません。 IN に入る値の数は最大で記事の件数になります（重複は除かれます）。数万件の記事をまとめて読み込むと大きな IN になるので、その場合は find_each（レコードを一定の件数ずつ区切って読むメソッド）などで件数を区切ります。

## eager_load：JOIN の1回で読む（eager-load）

第18章「JOIN：関連する行を横につなぐ」 で見たとおり、JOIN は ON の条件に合う行どうしをつないだ結果を1回の SELECT で返します。 LEFT OUTER JOIN は相手の無い行も残し、相手の列を NULL にします。 eager_load はこの LEFT OUTER JOIN を使い、記事の列と著者の列を同じ結果の行で受け取ります。 そのため、著者のいない記事も、著者の列が NULL の行として結果に残ります。

デモのアプリケーションで、eager_load(:author) に著者名の条件と LIMIT 3 を付けたときに生成された SQL は次のとおりです（列の一部を省略）。

どのテーブルのどの列かを区別するため、すべての列に t0_r0（0番目のテーブルの0番目の列）のような別名（SQL の AS で結果の列に付ける名前）が付きます。結果の行からレコードを組み立てるのは、Rails の JoinDependency というクラスです。JoinDependency は別名を手がかりに、1行の列を記事の分と著者の分に分けてそれぞれのレコードを作り、記事の author に著者を入れます。

記事と著者が1つの SQL に入るので、上の WHERE `authors`.`name` = '著者3' のように、関連のテーブルの列を WHERE や ORDER BY に使えます。これが preload に無い eager_load の利点です。

一方、has_many の関連を eager_load すると、記事1件に対してコメントの数だけ行ができます。JoinDependency は記事の id が同じ行を1件の記事にまとめます。SQL が1回で済んでも、転送する行の数と Ruby での組み立ての手間は、コメントの数に応じて増えます。

行が増えることは LIMIT にも影響します。LIMIT は結果の行の数を制限します。仮に JOIN の SQL にそのまま LIMIT 3 を付けると、記事1にコメントが3件ある場合、3行がすべて記事1の行になり、記事が1件しか取れないことがあります。デモのアプリケーションで eager_load(:comments).limit(3) を実行すると、Rails は SQL を2回に分けました。

まず DISTINCT（同じ値の行を1行にまとめる指定）で記事の id を3件決め、その id で本体の SELECT を絞っています。

図 23-5 JOIN の結果の行とレコード模式図。下段の SQL はデモのアプリケーションでの実測（列の別名は省略）。

## includes の判定（includes）

includes(:author) は、preload と eager_load のどちらで著者を読むかを、Relation に付いたほかの指定を見て Rails が選ぶメソッドです。おおまかには、authors テーブルを JOIN する必要がある指定が付いていれば eager_load、なければ preload になります。 たとえば記事一覧に著者名も出すために includes(:author) を付けた場合、「公開記事だけ」に絞るなら preload、「著者名が『著者3』の記事だけ」に絞るなら eager_load になります。 この選択をしているのが、Relation の eager_loading? です。次のソースで、どの条件のときに JOIN で読むかを確かめます。

activerecord/lib/active_record/relation.rb（1266〜1270行目）

3行目は、eager_load を直接指定していれば真です。4行目は、includes を指定したうえで、次のどちらかに当てはまれば真です。真なら eager_load、偽なら preload で読みます。

includes の関連が joins にも指定されている（joined_includes_values）。

references に、まだ JOIN していないテーブルの名前が入っている（references_eager_loaded_tables?）。

references は、そのテーブルを SQL の条件などで参照することを Rails に伝えるメソッドです。自分で書くこともできますが、where(authors: { name: "著者3" }) のように関連のテーブル名をキーにしたハッシュで条件を書くと自動で追加されます。デモのアプリケーションでの結果は次のとおりです。

図 23-6 includes がどちらになるかRails 8.1.4.1 の relation.rb の eager_loading? と、デモでの実行結果をまとめた図。

実行例の2行目では、記事を選ぶ時点で authors.name が必要です。結果の true は、authors テーブルを JOIN して読み込むという意味です。 3行目の公開状態は articles だけで判定でき、結果は false です。この場合も著者は先読みされます。まず記事を取得し、そこに含まれる著者を別の SELECT でまとめて取得します。 SQL の形を決めておきたい場合は、preload か eager_load を明示します。

## joins との違い（joins）

著者名などの条件で記事を絞るために JOIN する場合、画面に表示するのは記事の列だけでよいことがあります。 一方、後で article.author.name を表示するなら、著者のレコードも読み込んでおく必要があります。 絞り込みに相手のテーブルを使うことと、関連として使える状態に読み込んでおくことは、別の目的です。 JOIN を使ったというだけで N+1 が無くなるとは限らないので、後で関連を参照したときに SQL が増えないかを確かめます。

joins は INNER JOIN を付けるだけで、関連のレコードは読み込みません。関連のテーブルの条件で絞り込むためのものです。

1つ目の SQL が SELECT するのは `articles`.* だけなので、JOIN した著者の列は結果に含まれず、記事の author も読み込み済みになりません。そのため author を読むと、記事ごとにもう一度 SELECT が実行されました。絞り込みと読み込みの両方が必要なら、joins(:author).preload(:author) や eager_load(:author) を使います。

has_many を joins すると、相手の件数だけ行が増えます（第18章「JOIN：関連する行を横につなぐ」）。デモのアプリケーションでは、Article.where(id: 1..5).joins(:comments).count が 6、.distinct.count が 2 でした。件数を数えるときは distinct を付けるか、where(id: Comment.select(:article_id)) のようなサブクエリにします（第18章「サブクエリ：SELECT の結果を条件や表として使う」）。

## counter_cache と inverse_of（counter-inverse）

記事の一覧に各記事のコメント数を表示するとき、記事ごとに COUNT の SQL を実行すると、記事の数だけ SQL が増えます。counter_cache は、子の件数を親の行の列に保存しておき、数えずに読めるようにする機能です。 デモの Comment には belongs_to :article, counter_cache: true を指定しており、articles テーブルの comments_count 列にコメントの数が保存されます。コメントがまだ読み込まれていなければ、a.comments.size は次の count_records で件数を求めます。

activerecord/lib/active_record/associations/has_many_association.rb（80〜85行目）

has_active_cached_counter? が真（counter_cache を指定していて、その列を使える）なら、owner（記事）の comments_count の値を返し、偽なら COUNT の SQL を実行します。 実測では、a.comments.size は SQL を実行せず、a.comments.count は SELECT COUNT(*) FROM `comments` WHERE `comments`.`article_id` = 1 を実行しました。count は常にデータベースに数えさせ、size は counter_cache や読み込み済みの target を使い、length は全件を読み込みます。

counter_cache の列は、コメントの作成・削除のときに Rails が UPDATE で増減します。insert_all や、Comment.where(...).delete_all のような Relation の delete_all ではコールバックが動かないので、列の値がずれます（第24章「検証とコールバックを通らないメソッド」）。関連を通した article.comments.delete_all は列を更新します。

a.comments で読み込んだコメントから comment.article で記事に戻るとき、持ち主の記事 a はすでに読み込んであります。実際に a.comments.first.article は、記事を読み込む SQL を実行しませんでした。has_many と belongs_to の名前が対応している場合、Rails は逆向きの関連を自動で見つけ（Article.reflect_on_association(:comments).inverse_of.name は :article）、読み込んだコメントの article に持ち主の記事を入れておきます。 Rails ガイドによると、:through や :foreign_key を指定した関連や、相手側にスコープ（-> { … } で付けた条件）がある関連では自動で見つからないので、その場合は inverse_of: を明示します。

既存のデータに件数列を追加すると、列の初期値と実際の子の件数が異なります。Article.reset_counters(article.id, :comments) で対象記事の関連を数え直せます。大量の記事では小分けにし、並行更新とのずれがないことを確認してから一覧の表示に利用します。

## N+1 の見つけ方と先読みしても残る問い合わせ（n-plus-one-check）

N+1 の候補を自動で見つけて知らせる gem に Bullet があります。Bullet の設定とテストでの利用は、第35章「BulletでN+1を見つけてSQLで修正を確認する」で説明します。この節では、SQL ログを読んで N+1 を見つける手順と、先読みしても残る問い合わせを扱います。

修正前後で同じ画面の SQL を比べる

SQL ログで、同じ形の SELECT が id などの値だけを変えて繰り返されていないか調べます。 一覧の表示件数を増やしたとき、その SELECT も増えるなら、ループの中で取得している箇所を探します。 ビューや、その中から呼ぶメソッドも確認対象です。各 SQL が短時間で終わる場合でも、合計の待ち時間は増えるため、遅い SQL だけを記録するログでは見逃すことがあります。

著者が異なる記事など、追加の問い合わせが現れるデータで、同じ一覧を少ない件数と多い件数で表示する。

繰り返す SELECT と、その取得結果を使っているコードを対応付ける。

必要な関連をまとめて読み込むよう変更し、同じデータ・表示条件で再確認する。

繰り返しが減ったことに加え、表示内容が変わっていないこと、不要なデータを大量に取得していないことを確認する。

同じ著者ばかりのデータでは、第22章のクエリキャッシュによって、問い合わせの結果が再利用されることがあります。 ログの CACHE 表示を区別し、著者が異なる場合も確かめます。コンソールで同じ記事オブジェクトを使い回すと、その関連が読み込み済みになっている場合もあるので、比較ごとに記事の取得からやり直します。 SQL の時間などを集める計測の仕組みは第34章「ActiveSupport::Notifications」で説明します。

関連の先読み後の count

コメントを先読みしても、記事ごとの COUNT が残る例

引数やブロックのない count は、データベースに件数を問い合わせます。読み込み済みのコメントを数えたいなら size を使います。 ただし件数しか表示しない画面で、全コメントを読み込んで数えるのは無駄です。counter_cache を使うか、次のように記事ごとの件数をまとめて集計します。

件数だけが必要な場合：表示する記事の分をまとめて集計する例

group(:article_id).count は、記事の id をキー、コメント数を値とするハッシュを返します（GROUP BY の SQL は 第18章「GROUP BY：行をグループにまとめて集計する」）。コメントがない記事は集計結果に含まれないので、fetch の第2引数で 0 を使います。 コメント本文のレコードを作らず、一覧全体の件数をまとめて取得できます。

先読みする関連と実際に使う関連の一致

並び順を後から加えると、別の問い合わせになる例

preload(:comments) が読み込んだものと、order で新しく組み立てた Relation は別です。上のコードは、記事ごとに並べ替え用の SQL を実行します。 この順序で繰り返し使うなら、順序を持つ関連を定義し、その関連を先読みして参照する方法があります。

並び順を関連に定義する例

joins だけでは関連のレコードは読み込み済みになりません。また、ある関連を先読みしても、その先の関連まで自動で読み込まれるわけではありません。 N+1 を直すときは、一覧を取得するコードと各行で参照する関連を並べて、先読みした関連と実際に参照する関連が一致しているかを確かめます。

## strict_loading で遅延読み込みを禁止する（strict-loading）

N+1 問題を開発中に見つける方法の1つに、strict_loading（strict loading） があります。strict_loading を指定したレコードで、読み込まれていない関連を読もうとすると例外になります。先読みを忘れた箇所は遅延読み込みになるので、その場で例外として気づけます。

strict_loading が検出するのは、関連の遅延読み込みです。ループの中で find を直接呼ぶ場合や、前の節の article.comments.count のような集計の SQL を、すべて検出する機能ではありません。 strict_loading を有効にしても、SQL ログによる確認は必要です。

違反かどうかの判定は、Association の次のメソッドが行います。このメソッドは「関連を表すオブジェクト」の節で示した find_target の先頭で呼ばれます。次のソースで、どの場合に違反にしないかを確かめます。

activerecord/lib/active_record/associations/association.rb（235〜245行目）

find_target? が偽の場合、つまり読み込み済みのときなど、SQL で相手を読む必要がない場合は違反にしません。

@skip_strict_loading が真の場合（Rails の内部で判定を飛ばすよう指定されている場合）と、持ち主のレコードのバリデーションを実行している最中（validation_context が nil でない）も違反にしません。

関連の定義に strict_loading: を書いていれば、その値に従います。

それ以外は、持ち主のレコードに strict_loading が指定されていて、後で述べる :n_plus_one_only のモードでなければ違反です。

strict_loading は、次の4か所で指定できます。

1つの Relation で: Article.strict_loading

関連の定義で: has_many :comments, strict_loading: true

モデル全体で: self.strict_loading_by_default = true

アプリケーション全体で: config.active_record.strict_loading_by_default

strict_loading!(mode: :n_plus_one_only) は、そのレコード自身の関連の遅延読み込みは許し、関連から読み込んだレコードでさらに関連を遅延読み込みしたとき（N+1 になる読み込み）だけ例外にするモードです。違反したときの動作は config.active_record.action_on_strict_loading_violation で、既定の :raise のほかに、ログに出すだけの :log を選べます。既存のアプリケーションでは、まず development で :log にして違反を洗い出す方法が取れます。

Rails 7.2 との違い

ここで扱った関連の仕組み（Association と CollectionProxy、Preloader、eager_loading? の判定、strict_loading）は Rails 7.2.4 でも同じです。8.1 では、関連を非推奨にする deprecated: true のオプションが追加されています（第8章）。

## まとめ（summary）

comments の article_id のように、別のテーブルの行の id を保存する列が外部キーです。外部キー制約は、存在しない行を指す値の保存を拒否します。

モデルどうしのつながりを has_many や belongs_to で宣言したものが関連です。joins と left_outer_joins は、関連の宣言から外部キーの列を決め、JOIN の ON の条件を作ります。

1対多のつながりは、「多」の側のテーブルに外部キー（author_id）を置いて表します。外部キーを持つモデルに belongs_to、相手に has_many を書きます。belongs_to は既定で相手の存在を検証し、optional: true で外せます。

親を削除するとき、外部キー制約があれば子が残っていると削除は失敗します。dependent: :destroy などで子をどう扱うかを指定します。

関連の定義はリフレクションとしてクラスに、読み込みの状態は Association としてレコードごとに保存されます。has_many の reader は Relation のサブクラスの CollectionProxy を返します。

一対一は外部キーと一意索引、多対多は中間テーブル、ポリモーフィック関連は対象の型と ID で表します。

一覧を取得する1回に加え、各行で未読み込みの関連を遅延読み込みすると、件数に応じて SQL が増えます。これが N+1 問題です。必要な関連を取得側でまとめて先読みします。

先読みしても count や追加の order で問い合わせが残る場合があります。実際に表示する処理の SQL ログを、修正前後で比較します。

preload は別の SELECT で IN を使ってまとめて読み、eager_load は LEFT OUTER JOIN の1回で読みます。has_many の eager_load に LIMIT を付けると、DISTINCT の SQL が先に実行されます。

includes は、joins や references（where のハッシュで自動追加）があれば eager_load、なければ preload になります。

joins は絞り込みのためのもので、関連のレコードは読み込みません。has_many の joins は行が増えます。

size は counter_cache や読み込み済みの target を使い、count は常に COUNT を実行します。名前の対応する関連は逆向きが自動で設定されます。

strict_loading を使うと、読み込まれていない関連の遅延読み込みを例外やログで検出できます。
