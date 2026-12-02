# Relation と Arel による SQL 生成

公開中の記事を新しい順に数件表示する例で、検索条件を組み立てるところと、DB から行を読むところを追います。同じ条件を Rails、生成された SQL、実行時のログの3つで見比べます。

- where・order・limit をつないだ結果が持つ条件を読み取れる

- SQL の条件を表す Ruby のオブジェクトから SQL 文ができ、結果が記事に変わる順を説明できる

- 同じ検索を繰り返したとき、どの時点で SQL を送り、いつ以前の結果を使ったかをログで確認できる

## WHERE・ORDER BY・LIMIT で行を選んで並べる（where-order-limit）

デモの articles テーブルには約1万件の記事があり、一覧のページにすべてを表示することはありません。SELECT では WHERE で条件に合う行を選び、ORDER BY で並べ、LIMIT で先頭から何行を取り出すかを決めます。WHERE と ORDER BY の書き方は 第17章「WHERE で行を絞り、ORDER BY で並べる」 で扱いました。ここでは articles テーブルで、LIMIT を加えたときの結果を確かめます。MySQL のクライアント（mysql コマンド）で、著者の id が 3 の記事を選びました。

mysql コマンドで実行（MySQL 8.4.13。行の一部を省略）

WHERE author_id = 3 は、author_id 列の値が 3 の行だけを選ぶ条件です。482行が条件に合いました。この結果は id の小さい順に見えますが、ORDER BY を書かない場合の行の並びは決まっていません。

次に、ORDER BY で views_count（記事が読まれた回数）の大きい順（DESC）に並べました。

（行の一部を省略）

最後に LIMIT を加えました。

LIMIT 3 は並べた結果の先頭から3行だけを返す指定です。SQL の中では WHERE・ORDER BY・LIMIT の順に書き、結果は「条件で行を選び、選んだ行を並べ、先頭から3行を取る」とした場合と同じになります（図 22-1）。

views_count が 996 の記事は2件あり、LIMIT の無い結果では 5085 が先、LIMIT 3 の結果では 5200 が先でした。ORDER BY で指定した列の値が同じ行の順番は決まっておらず、MySQL の実行のしかたによって変わります。順番を決めたいときは、ORDER BY views_count DESC, id DESC のように2つ目の並べ方を加えます。こうすると、views_count が同じ行は id の大きい順に並びます。

行の中身ではなく、条件に合う行の数が必要なときは、列の代わりに COUNT(*) を書きます。

図 22-1 WHERE・ORDER BY・LIMITこの節の実行結果をもとにした模式図。行の数はデモの articles テーブル（10004行）での値。

## where・order・limit をつなげて書く（chain）

ActiveRecord では同じ条件を where・order・limit のメソッドで書きます。前の節の SQL と同じ条件の記事を、デモのアプリケーションで取り出しました。

bin/rails runner で実行

where には「列の名前: 値」の形で条件を、order には「列の名前: :desc（大きい順）か :asc（小さい順）」を、limit には行の数を渡します。Article.where(...) の戻り値に .order(...) を続け、その戻り値に .limit(...) を続けています。このように、メソッドの戻り値に続けて次のメソッドを呼ぶ書き方をメソッドチェーン（method chain）と呼びます。map(&:id) は取り出した記事の id を集めて配列にします。ログのとおり、Rails は3つのメソッドの条件をまとめた1つの SELECT を MySQL に送りました。

それぞれのメソッドが何を返し、いつ SQL を送るかを、1つずつ確かめました。

bin/rails runner で実行（SQL の一部を … で省略）

where・order・limit は、どれも Article::ActiveRecord_Relation のオブジェクトを返しました。このオブジェクトを Relation と呼びます。Relation は記事の配列ではなく、「articles テーブルから、どの条件で、どの順に、何行を取り出すか」を覚えておくオブジェクトです。to_sql はその Relation から作られる SQL を返すメソッドで、order や limit を続けるたびに、SQL に ORDER BY と LIMIT が加わりました（図 22-2）。

r1・r2・r3 を作っている間、ログに SQL は出ていません。each で記事を1件ずつ使おうとした時点で、SELECT が1回だけ送られました。loaded? は、その Relation が SQL を実行して結果を受け取ったかどうかを返すメソッドで、受け取る前は nil、受け取った後は true でした。結果を受け取った後の r3.map(&:title) では、SQL は送られていません。r3 を作った後も r1.to_sql は WHERE だけのままで、order や limit は元の r1 を書き換えていません。

Relation は、中身が必要になるまで SQL を送りません。そのため、条件を何回に分けて足しても、MySQL に送る SELECT は1つにまとまります。

メソッドによって、戻り値と SQL を送る時点が違います。

bin/rails runner で実行（ログの一部を省略）

メソッド | 戻り値 | SQL を送る時点 |

all・where・order・limit・scope | Relation | 中身を使うとき |

each・map・to_a | ブロックの結果・配列 | 呼んだとき（読み込み済みなら送らない） |

first・find | モデルのインスタンス | 呼んだとき |

count | 整数 | 呼んだとき |

all は条件の無い Relation を返します。デモの Article には scope :recent, -> { order(published_at: :desc) } が書いてあります。scope は検索条件に名前を付ける宣言で、Article.recent は published_at の新しい順に並べる Relation を返し、続けて limit などを呼べます。first と count は呼んだ時点で SQL を送り、インスタンスや数を返しました。

bin/rails console（Ruby の式を1行ずつ入力して実行できる Rails のコマンド）では、Relation を代入しただけでも SQL が送られることがあります。コンソールは入力した式の結果を表示するので、表示のために Relation の中身を読み込むからです。

bin/rails console での入力と出力（記事の表示とログの末尾のコメントを省略。長い行は折り返した）

行の末尾に ; nil を付けて結果の表示を nil にした1行目では SQL が送られず、r を表示させた2行目で送られました。表示用の SQL は最大11件を読み、10件より多ければ最後に "..." を表示します（relation.rb の pretty_print）。コンソールで SQL を送る時点を確かめるときは、to_sql や loaded? を使います。

図 22-2 メソッドチェーンと SQLこの節の実行結果をもとにした模式図。

次の節からは、Rails のソースコードを読みながら、Article.where がどこに定義されているか、Relation が条件をどう保存し、いつ SQL にして送るかを確かめます。

## Relation は SQL をすぐに実行しない（lazy）

「where・order・limit をつなげて書く」の節で見たとおり、Article.where(...) や Article.all は Relation を返します。 Relation は「articles テーブルから、どの条件で、どの順に、何行を取り出すか」を覚えておくオブジェクトです。SQL を MySQL に送るのは、each や to_a で記事そのものが必要になったときです。

SQL が送られる時点は、ログを読むときと、例外の発生場所を調べるときに関係します。コントローラーのアクションに @articles = Article.where(author_id: 3).order(views_count: :desc) と書いても、この行では SQL は送られません。ビューの @articles.each で初めて送られるので、ログの Article Load の行は、ビューを描画している間に出ます。where("veiws_count > 900") のように列の名前をつづり間違えた場合の例外も、where の行ではなく、SQL を送る each の行で発生します。

Relation を作っただけでは SQL が実行されないことを、デモのアプリケーションで確かめました。

1行目の status: :published は SQL では status = 1 になりました。デモの Article には enum :status, { draft: 0, published: 1, archived: 2 } という宣言があります（第21章「attribute API と enum」）。enum は status 列に入っている整数の 0・1・2 を、draft（下書き）・published（公開）・archived（保管）という名前で扱えるようにする宣言です。名前の :published を整数の 1 に置き換える処理がどこで起きるかは、「Arel の構文木と SQL」の節で確かめます。

r3 は each で読み込んだ後なので、次の to_a では SQL が実行されません。最後の行の where! は、where と動きが違います。where は元の Relation を変えずに、条件を足した別の Relation を返します。where! は別の Relation を作らずに、その Relation 自身に条件を書き込みます（実装は次の節で読みます）。読み込み済みの Relation は条件を変えられないので、例外 ActiveRecord::UnmodifiableRelation が発生しました。

ここからは、Article.where の where がどこに定義されていて、どうやって Relation を返すのかを確かめます。クラスの where と Relation の where の定義場所を、method(:where).owner（そのメソッドを定義しているモジュールを返す）で調べました。

bin/rails runner で実行

Article.where の where は ActiveRecord::Querying にあり、Relation の where は ActiveRecord::QueryMethods にあります。Article.where の where は Article クラスに書かれたメソッドではありません。Querying の where は受け取った引数を、all が返す Relation の where にそのまま渡すだけです。そのため Article.where(author_id: 3) と Article.all.where(author_id: 3) は同じ SQL になります。

受け取った呼び出しを、別のオブジェクトの同じ名前のメソッドにそのまま渡すことを委譲と呼びます。Querying は where のほかに、find や count などもまとめて all に委譲しています。

activerecord/lib/active_record/querying.rb（5〜24行目、一部省略）

確かめるのは最後の行です。delegate は Active Support がクラスとモジュールに追加しているメソッドで、渡した名前のメソッドを定義します。定義されるメソッドは to: に指定した all を呼び、その戻り値に対して同じ名前のメソッドを呼びます。*QUERYING_METHODS の * は、配列の要素を1つずつの引数として渡す書き方です。where について書くと、この1行は次の定義と同じ動作になります。

delegate が定義するメソッドと同じ動作の書き方（where の場合）

引数の (...) は、受け取った引数とブロックをすべてそのまま次の呼び出しに渡す Ruby の書き方です。配列には find・first・count・exists?・pluck も入っているので、Article.find(5) や Article.count も、all が返す Relation の同じ名前のメソッドを呼んでいます。

委譲先の all は、ふだんは条件の無い Relation（SELECT `articles`.* FROM `articles`）を返します。ただし、後の「スコープとクラスメソッドの委譲」の節で扱う scoping の中では違います。scoping はクラスのメソッドを実行している間だけ、呼び出し元の Relation の条件を引き継がせる仕組みです。scoping の中の all はそのときの条件を持った Relation を返します。

Relation のクラスは Article::ActiveRecord_Relation です。Rails はモデルごとに Relation のサブクラスを作り、そのモデル用の委譲メソッドをそこに定義します（「スコープとクラスメソッドの委譲」の節）。

## 条件の保存と Relation の複製（values）

「where・order・limit をつなげて書く」の節では、r3 を作った後も r1 の SQL は WHERE だけのままでした。条件を足すたびに新しい Relation ができるので、共通の条件から複数の検索を作れます。

bin/rails runner で実行

order_values は、Relation が覚えている並べ方の一覧です。newest に order を加えても、base には並べ方が加わっていません。 もし order が base 自身を書き換えるなら、後から作った oldest には、大きい順と小さい順の2つの並べ方が入ってしまいます。 本文では複製を作る spawn と、複製に条件を書き込む where! を見ます。

where が元の Relation を書き換えずに、条件を加えた別の Relation を返すことを、実装で確かめます。Relation の where は ActiveRecord::QueryMethods にあり、実装は次のとおりです。

activerecord/lib/active_record/relation/query_methods.rb（1061〜1074行目）

where(*args) は渡された引数を配列 args で受け取り、3つの場合に分けています。

引数が無いとき（args.empty?）は WhereChain を返します。WhereChain は not などのメソッドを持つクラスです。where.not(status: :draft) と書けるのは、引数の無い where がこのオブジェクトを返すためです。

引数が1つで、それが nil や空のハッシュのとき（blank?）は、条件を加えずに self を返します。

それ以外のときは spawn.where!(*args) を呼びます。

where! の build_where_clause(opts, rest) は、ハッシュや文字列の引数から、WHERE の条件を表すオブジェクト（WhereClause）を作ります。self.where_clause += … は、今の条件と新しい条件を合わせた WhereClause を作って保存します。where を2回続けると2つの条件が AND でつながるのは、ここで条件を足しているためです。

where! は最後に self を返します。spawn.where!(*args) では self が複製のほうなので、where の戻り値は複製の Relation です。

spawn は、通常は自分を clone したものを返します（spawn_methods.rb の 9〜11 行目）。clone はオブジェクトの複製を作る Ruby のメソッドです。Relation を clone すると、@values のハッシュが複製され、読み込んだレコードは引き継がれません（relation.rb の initialize_copy）。複製した Relation に where! で条件を加えるので、元の Relation は変わりません。

where! の self.where_clause += … は、where_clause= というメソッドを呼んで値を書き込みます。where_clause などの値は Relation の @values というハッシュに保存されます。@values を読み書きするメソッドは、値の種類ごとに class_eval で生成されています。次のコードで確かめたいのは、値を書き込むメソッドが書き込む前に assert_modifiable! を呼んでいることです。

activerecord/lib/active_record/relation/query_methods.rb（173〜182行目）

class_eval に文字列を渡すと、Ruby はその文字列をコードとして実行し、メソッドを定義します（第8章「define_method と文字列の class_eval：メソッドを作る」）。#{method_name} と #{name} には値の名前が埋め込まれます。各行の右側のコメントは、name が includes のときにできるコードです。同じ形のメソッドが、where_clause・order_values・limit_value など、Relation が保存する値の種類ごとに作られます。読むほうのメソッドは、@values に値が無ければ既定値（空の配列や nil）を返します。書くほうのメソッドは、assert_modifiable! を呼んでから @values に保存します。

値を書き込む前の assert_modifiable! は、Relation が読み込み済み（@loaded が真）か、Arel を作成済み（@arel がある）なら UnmodifiableRelation を投げます（同じファイルの 1774〜1776 行目）。@arel は Relation の条件から作った SQL の構文木で、次の節で扱います。読み込み済みの Relation の @records は、読み込んだときの条件で取り出した記事です。ここで条件だけを書き換えられると、条件と @records が合わなくなります。

「Relation は SQL をすぐに実行しない」の節で、読み込み済みの r3 に where! を呼んで発生した例外はこれです。! の無い where は複製に条件を加えるので、読み込み済みの Relation に呼んでも例外になりません。複製は読み込んだレコードを引き継がないので、ビューで読み込み済みの @articles に @articles.where(...) を呼ぶと、その結果を使う時点で SQL がもう1回送られます。

次の図は、この読み込み済みの r3 に where と where! を呼んだとき、どのオブジェクトに条件が書き込まれるかを並べたものです。左の列が where、右の列が where! で、上から下へ処理が進みます。

読み込み済みの Relation に where と where! を呼ぶ前節の r3 に、この節で読んだ where・where!・値を書き込むメソッドを当てはめた模式図。@values の where の値は実際には WhereClause のオブジェクト。assert_modifiable! は @arel を作成済みの Relation でも同じ例外を投げる。

Relation が複製されることを、「Relation は SQL をすぐに実行しない」の節で作った r（Article.where(status: :published)）でも確かめました。

equal? は、2つが同じオブジェクトかどうかを返します。values は @values の複製を返すメソッドで、r には where の値だけが入っています。order と limit の値は r2 のほうにだけ保存されました。

## Arel の構文木と SQL（arel）

SQL の文字列をつなぎ合わせて条件を作ると、括弧の位置、値の囲み方、データベースごとの書き方の違いを、呼び出す側で気にする必要があります。 Arel は SQL の部品（テーブル、列、比較、AND など）を Ruby のオブジェクトで表すライブラリで、Article.arel_table から使えます。 title が 'Ruby' で published が真、という条件を Arel で組み立てました。

bin/rails runner で実行

eq は「等しい」の比較（Equality）を、and は AND（And）を表すオブジェクトを作ります。And は2つの Equality を子として持ち、1つ目の Equality は左辺に列の title を、右辺に値の "Ruby" を持ちます。 このように、オブジェクトが子のオブジェクトを持ち、その子がさらに子を持つ形を木構造と呼びます。木の中の1つ1つのオブジェクトを節点（ノード）と呼び、SQL の文を木構造で表したものを構文木と呼びます。 where に構文木を渡すと、Rails はそれを SQL の文字列にしました。構文木から SQL の文字列を作る処理は、本文の後半で扱います。

前節の r2 と同じ「公開記事を新しい順に3件」という Relation を、Rails はどうやって SQL にするのでしょうか。Rails は2つの段階で SQL を作ります。まず build_arel が、Relation の @values に保存した条件・順序・件数から Arel の構文木を組み立てます。次に、visitor と呼ぶオブジェクトが、その構文木を SQL の文字列にします。

次の build_arel は @values の値を種類ごとに調べ、指定がある値だけを構文木に加えます。

activerecord/lib/active_record/relation/query_methods.rb（1778〜1800行目）

この例で見るのは3か所です。arel.where(where_clause.ast) が「公開済み」という条件を加え、arel.take が上限の 3 を設定し、build_order が公開日時の降順を加えます。group_values.empty? は真なので、指定していない GROUP BY の行は飛ばします。メソッドが最後に返すのは、ここまでの指定を持つ arel です。

この木を arel メソッドが @arel に保存します。実際に中身を見ると、条件に Equality、順序に Descending、件数に Limit が見つかります。

構文木のいちばん上の節点は SelectStatement です。その中の SelectCore が SELECT で取り出す列（projections）、FROM のテーブル（source）、WHERE の条件（wheres）を持ちます。並べ方（orders）と件数（limit）は SelectStatement が持ちます（図 22-3）。

図 22-3 Relation の値から SQL まで上の実行結果を図にしたもの。構文木は主な節点だけを描いている。

WHERE の右辺の QueryAttribute は、第21章で見た ActiveModel::Attribute のサブクラスです。status 列の型（EnumType）を持っているので、:published は SQL に入れるときに 1 に変換されます（上の出力の value_for_database=1）。

構文木を SQL の文字列にするのは visitor です。visitor は構文木の節点を上から順にたどり、節点の種類ごとに決まった SQL の断片を書き出すオブジェクトです。データベースによって SQL の書き方が少しずつ違うので、visitor はデータベースごとに用意されています。MySQL では Arel::Visitors::MySQL が使われました。テーブル名や列名をバッククォートで囲む、OFFSET だけを指定したときに大きな LIMIT を補う、などの MySQL 向けの処理が入っています（arel/visitors/mysql.rb）。

補足

r.arel.to_sql は ... WHERE `articles`.`status` = ? ... LIMIT ? のように、値の位置を ? にした SQL を返します。値の位置を空けた SQL をデータベースに先に渡して準備させ、実行するときに値だけを渡す仕組みを、プリペアドステートメント（prepared statement）と呼びます。

mysql2 アダプター（ActiveRecord のうち、mysql2 という gem を使って MySQL とやり取りする部分）は、この仕組みを既定では使いません（mysql2_adapter.rb の default_prepared_statements が false）。そのため、実行するときには値をクォートして SQL の文字列に埋め込みます。クォートは文字列の値を ' で囲み、中の ' などを SQL の区切りとして読まれない形に置き換えることです。ログに値が入った SQL が出るのはこのためです。

visitor は節点のクラスを見て、そのクラス用のメソッドを呼び分けます。呼び分ける仕組みを、compile・accept・visit の3つのメソッドで確かめます。構文木を渡して最初に呼ぶメソッドは、ToSql の compile です。ToSql はデータベースごとの違いを除いた共通の SQL の書き方を受け持つ visitor で、Arel::Visitors::MySQL はそのサブクラスです。MySQL のほうは compile を定義し直していないので、ToSql の compile が使われます。

activerecord/lib/arel/visitors/to_sql.rb（17〜19行目）

activerecord/lib/arel/visitors/visitor.rb（10〜12行目、17〜21行目、27〜42行目）

compile は SQL の断片をためるオブジェクト（collector）を accept に渡します。最後に、collector がためた文字列（value）を返します。

accept は visit を呼ぶだけです。

visit は節点のクラス名の :: を _ に置き換えて、呼ぶメソッドの名前を作ります。Arel::Nodes::Equality なら visit_Arel_Nodes_Equality です。作った名前は dispatch_cache に保存して使い回します。

そのクラス用のメソッドが無いと、send で NoMethodError が発生します。visit はこれを rescue で受け取り、先祖のクラスを順に調べます。メソッドが見つかった先祖のクラスのメソッド名を、元のクラスに対応するメソッド名として dispatch に保存し直し、やり直します（retry）。

visit が呼び分ける先のメソッドの例として、Equality（= の比較）用のメソッドを読みます。

activerecord/lib/arel/visitors/to_sql.rb（633〜646行目）

visit_ で始まるメソッドは collector に SQL の断片を足し（collector << " = "）、子の節点を visit で同じように処理します。Equality では左辺の列を visit してから " = " を足し、右辺の値を visit します（右辺が nil なら " IS NULL" を足す）。

デモのアプリケーション（Rails 8.1.4.1・MySQL 8.4）で、上の r を visitor に直接渡しました。

collector は接続のアダプターが持つ private メソッドなので、send で呼びました。プリペアドステートメントを使わない mysql2 では、値を SQL に埋め込む collector（Arel::Collectors::SubstituteBinds）を返します。そのため、r.arel.to_sql では ? だった位置に 1 と 3 が入りました。

compile の間に呼ばれたメソッドのうち、compile・accept と、名前が visit で始まるものを TracePoint（メソッドの呼び出しと戻りを記録する Ruby の機能）で記録すると、次の順でした。字下げは呼び出しの深さで、左はメソッドを定義したクラス（Arel::Visitors:: を省略）です。

MySQL の visit_Arel_Nodes_SelectStatement と visit_Arel_Nodes_SelectCore が先に呼ばれ、super で ToSql の同じ名前のメソッドに進んでいます。図 22-3 の構文木を、列、FROM、WHERE、ORDER BY、LIMIT の順にたどり、SQL の文字列を前から組み立てています。WHERE の右辺の QueryAttribute と LIMIT の値（ActiveModel::Attribute::WithCastValue）には専用のメソッドが無いので、先祖の ActiveModel::Attribute 用の visit_ActiveModel_Attribute が呼ばれました。

## 実行してレコードにする（load）

「where・order・limit をつなげて書く」の節で見たとおり、Relation は each や to_a で中身が必要になったときに SQL を送り、結果を受け取ると loaded? が true になります。 このとき Rails は次の3つを順に行います。

Relation の条件から SQL の文字列を作る（「Arel の構文木と SQL」の節の build_arel と visitor）

SQL を MySQL に送り、結果の行を受け取る

受け取った行から Article のインスタンスを作る（第21章「データベースの行からレコードを作る」 で見た instantiate_instance_of）

この節では、3つの処理を Relation のどのメソッドが受け持つかをソースで追います。どのメソッドの中で SQL が送られるかが分かると、ログに出た SQL と、それを送ったコードを結びつけやすくなります。 主なメソッドの役割は次のとおりです。

records：each や to_a から呼ばれ、load を呼んでから、読み込んだ記事の配列を返す

load：読み込み済みかを調べ、まだなら exec_queries を呼んで、結果を @records に保存する

exec_queries：exec_main_query で行を受け取り、instantiate_records で行からインスタンスを作る

exec_main_query：接続を借り、SQL の文字列を作って MySQL に送る（実際の作業は、ここから呼ぶ select_all などが行う）

まず load と exec_queries を読みます。このコードで確かめたいことは2つあります。1つは、load が loaded? を調べ、読み込み済みなら exec_queries を呼ばないことです。もう1つは、exec_queries が行を受け取ってから、その行でインスタンスを作ることです。

activerecord/lib/active_record/relation.rb（1207〜1214行目、1431〜1453行目）

rows = if scheduled? の scheduled? は、load_async（SQL を別のスレッドで先に実行させておくメソッド）で結果を予約したかどうかを返します。load_async を使わない通常の場合は偽なので、exec_main_query が SELECT を実行して、結果の行を rows に入れます。instantiate_records(rows) は、その行から Article のインスタンスを作ります。内部で使う instantiate_instance_of は第21章で読んだメソッドです。 関連も先に読む指定があれば、続く preload_associations が担当します（第23章）。

上の load に戻ると、完成した記事の配列は @records に入り、@loaded が真になります。r.load の戻り値は最後の行の self、つまり Relation 自身です。 同じ r にもう一度 to_a を呼ぶと、保存済みの記事を配列で受け取れます。ここで同じ SELECT を再実行する必要はありません。

SQL の文字列を作って DB に送るのは、exec_queries が呼ぶ exec_main_query から先です。

activerecord/lib/active_record/relation.rb（1455〜1485行目）

none を指定した Relation と、条件が矛盾していて行が無いと分かる Relation は、SQL を送らずに空の配列を返します。デモでは Article.none.to_a と Article.where(id: []).to_a のどちらも、SQL は0回でした。eager_load（関連を JOIN でまとめて読む指定）を使う場合を除くと、最後の else に進みます。model.with_connection で接続プールから接続を借り（第25章「接続プール」）、_query_by_sql に arel（build_arel が作った構文木）を渡します。

activerecord/lib/active_record/querying.rb（79〜81行目）

activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb（72〜80行目）

_query_by_sql はログの行に出る名前（"Article Load"）を付けて select_all を呼びます。select_all は 74 行目の to_sql_and_binds で、「Arel の構文木と SQL」の節で見た visitor.compile を呼んで構文木を SQL の文字列にし、76 行目の select で実行します。

「Arel の構文木と SQL」の節と同じ r で r.to_a を1回実行し、その間に呼ばれた主なメソッドを TracePoint で記録しました。字下げは呼び出しの深さ、右はメソッドを定義したファイルと行です。

select_all は3つのモジュールが同じ名前で定義していて、mysql2 用、クエリキャッシュ用（QueryCache）、共通の DatabaseStatements の順に super で進みました。共通の select_all の中で、to_sql_and_binds が ToSql#compile を呼んで SQL の文字列を作り、戻ってから select に進みます。

perform_query は mysql2 のドライバー（MySQL と通信する Ruby のライブラリ）で SQL を MySQL に送ります。log は perform_query を囲んでいて、perform_query が終わったところで sql.active_record という名前の通知を出しました（[sql.active_record] の行）。この通知は ActiveSupport::Notifications の仕組みで、SQL を実行したことを、購読しているオブジェクトに知らせます。ログの Article Load の行もこの通知をもとに書かれます。exec_main_query から戻った exec_queries は、instantiate_records で行から Article のインスタンスを作ります。

このデモは Rails の要求の外で実行したので、クエリキャッシュは無効でした。要求を処理している間はクエリキャッシュが有効になり、QueryCache の select_all が先に SQL の文字列を作って、同じ SQL の結果が保存されていないかを調べます（「クエリキャッシュ」の節）。1件の要求の中でこの呼び出しがどこから始まるかは、第44章「Rails の中でメソッドが呼ばれる順」 で確かめられます。

ここまでの流れを、段ごとに送って確かめられるようにしたのが図 22-4 です。

組み立て

load

exec_queries

exec_main_query

select_all

SQL の文字列

SQL を送る

レコードを作る

2回目の to_a

r = Article.where(status: :published).order(published_at: :desc).limit(3) の where・order・limit は Relation を複製して @values に値を足すだけです。デモでは、この時点で r.loaded? は nil、送られた SQL は0回、r.values.keys は [:where, :order, :limit] でした。

前の段階1 / 9次の段階

図 22-4 Relation の組み立てと読み込み（段階送り）Rails 8.1.4.1・MySQL 8.4 で r.to_a を1回実行したときの呼び出しを、8つの段と2回目の to_a にまとめた概念モデル。「次の段階」で1段ずつ進む。実際には with_connection や select_all のように同じ名前のメソッドを複数のモジュールが重ねて定義していて、段の間にほかのメソッドも入る。クエリキャッシュが有効なときは QueryCache の select_all が先に SQL を作って保存済みの結果を探し、見つかれば MySQL に SQL を送らない。

## 条件の書き方と生成される SQL（conditions）

WHERE の条件には、= のほかに次の書き方があります。デモの articles テーブルで、それぞれの条件に合う行の数を数えました。

mysql コマンドで実行（-- の後ろは COUNT(*) の結果）

IN は列の値が並べた値のどれかに一致する行を、BETWEEN 100 AND 200 は100以上200以下の行を選びます。LIKE は文字列の形で選ぶ条件で、% は0文字以上の任意の文字列を表すので、'記事1%' は「記事1」で始まる title に合います。 OR はどちらかの条件に合う行を選びます。

published_at = NULL に合う行が0件なのは、= で NULL と比べた結果が真にも偽にもならないためです。NULL との比較と、where に nil を渡すと IS NULL になることは第17章「where と order で条件と順を書く」 で扱いました。

where にハッシュを渡すと、値の種類に応じて Arel の節点が選ばれます。デモのアプリケーションで to_sql を調べた結果です（SELECT 句は省略）。

書き方 | WHERE 句 |

where(id: [1, 2, 3]) | `articles`.`id` IN (1, 2, 3) |

where(published_at: nil) | `articles`.`published_at` IS NULL |

where(views_count: 100..200) | `articles`.`views_count` BETWEEN 100 AND 200 |

where.not(status: :draft) | `articles`.`status` != 0 |

where(status: :draft).or(where(views_count: 0)) | (`articles`.`status` = 0 OR `articles`.`views_count` = 0) |

where(Article.arel_table[:views_count].gt(900)) | `articles`.`views_count` > 900 |

where("title LIKE ?", "記事1%") | (title LIKE '記事1%') |

表の where.not が作る != の条件では、列の値が NULL の行は返りません。NULL を入れてよい列で否定の条件を使うときの注意は 第18章「否定の条件と NULL：where.not・NOT IN・NOT EXISTS」 で扱いました。

文字列で条件を書いた場合、Rails はその中身を解釈せず、括弧で囲んでそのまま SQL に入れます。? を使えば、Rails が値をクォートしてから ? の位置に入れます。一方、文字列の式展開（"title = '#{params[:q]}'"）で、利用者が入力した値をそのまま入れると、その値はクォートされずに SQL の一部になります。入力した文字列が SQL の一部として解釈され、意図しない SQL が実行される攻撃を SQL インジェクションと呼びます。安全な書き方は第33章で扱います。

## スコープとクラスメソッドの委譲（delegation）

「where・order・limit をつなげて書く」の節で見た recent のように、scope はよく使う検索条件に名前を付ける宣言です。 デモの Article では、enum :status が published という名前の検索条件（WHERE status = 1）も作ります。そのため Article.published.recent は「公開済みの記事を新しい順に」並べる Relation になり、各呼び出しが Relation を返すので、さらに where や limit を続けられます。

bin/rails runner で実行

recent は Article クラスに定義されたメソッドですが、ここでの呼び出し先は published が返した Relation です。 Relation が受け取った呼び出しを Article.recent にそのまま渡すと、recent の中の order は条件の無い Article.all から始まるので、published の条件が失われます。Rails はクラスのメソッドを実行している間だけ、呼び出し元の Relation の条件を引き継がせる仕組み（scoping）を使って、条件を保ちます。

ここでは、モデルのクラスメソッドを Relation で呼んだときの流れを追います。Relation のクラスに無いメソッドを呼ぶと、Ruby はメソッドを見つけられず、そのオブジェクトの method_missing を呼びます（第4章「メソッドが見つからなかったとき」）。Rails はモデルごとの Relation のサブクラス（Article::ActiveRecord_Relation など）で method_missing を定義しています。この method_missing はモデルのクラスに同じ名前のメソッドがあれば、そのメソッドを呼ぶ委譲メソッドを Relation 側に生成し、モデルのメソッドを呼びます。委譲メソッドを生成するのは、次の generate_method です。

activerecord/lib/active_record/relation/delegation.rb（73〜89行目）

メソッドの名前が普通の形（英字か _ で始まり、英字・数字・_ が続き、最後に ! か ? が付いてもよい）で、予約された名前でもなければ、module_eval に渡した文字列のコードで定義します。そうでなければ define_method で定義します。どちらの場合も、生成されるメソッドは scoping のブロックの中でモデルのクラスメソッドを呼びます。scoping の間は、その Relation が「現在のスコープ」として登録され、クラスメソッドの中の where などはそこから始まります。2回目からは method_missing を通らず、生成済みのメソッドが直接呼ばれます。

検証用に、views_count が 900 より大きい記事を選ぶクラスメソッド popular を定義し、公開済みの記事の Relation（Article.published）で呼びました。

published の条件（status = 1）と popular の条件が AND でつながりました。popular の中の where が scoping によって published の Relation から始まったためです。最後の行の ancestors はメソッドを探す順に並んだクラスとモジュールの一覧です。Relation のクラス（Article::ActiveRecord_Relation）の次に GeneratedRelationMethods があり、生成された委譲メソッドはこのモジュールに定義されます。

図 22-5 Relation からクラスメソッドを呼ぶRails 8.1.4.1 の relation/delegation.rb を読んでまとめた図。

第6章で見たように、scope で定義したスコープの lambda も、Relation を self として実行されます。scope とクラスメソッドの違いは主に戻り値で、scope は lambda が nil を返しても all を返します。

## 用途を表すスコープを組み合わせる（scope-design）

scope で条件に名前を付けるときは、visible（表示してよい記事）や recent（新しい順）のように、アプリの中でその条件を指す言葉を名前にします。同じ条件を、記事の一覧ページと、後でまとめて実行する処理（ジョブ）の両方で使うとき、条件を書く場所は scope の1か所で済みます。条件を変えるときに直す場所も1か所です。

Article に追加するスコープ

visible は published_at が nil でない記事（公開日時が入っている記事）を選びます。

recent は published_at の新しい順に並べ、published_at が同じ記事は id の大きい順に並べます。2つ目の並べ方を加える理由は「WHERE・ORDER BY・LIMIT で行を選んで並べる」の節で見ました。

published_since は引数の日時以降に公開された記事を選びます。date.. は終わりの無い範囲で、「date 以上」を表します。

1.week.ago のように呼ぶたびに変わる値は、ラムダの中で計算するか、published_since のように引数で受け取ります。ラムダの中身はスコープを呼ぶたびに実行されるので、その時点の値が使われます。ラムダの外のクラスの本体で計算した値は、クラスを読み込んだときの値のまま変わりません。

published_since は、date が nil のとき if date が成り立たないので、ラムダは nil を返します。scope で定義したスコープは、ラムダが nil を返すと、条件を足さずに Relation（all）を返します。そのため、日付の指定が無いときも .recent などを続けて呼べます。同じ処理をクラスメソッドで書くと、nil がそのまま戻り値になり、続けて呼んだ .recent は NoMethodError になります。クラスメソッドで書く場合は、条件が無いときに all を返すように書くと、戻り値が Relation にそろいます。

default_scope はそのモデルのすべての検索に自動で条件を足す宣言です。たとえば論理削除（行を DELETE で消さずに、削除した日時などを列に入れて、削除済みとして扱う方法）をした行を、default_scope で隠したとします。このとき、次のことに注意が必要です。

where(status: :published) のような「列 = 値」の条件（等値条件）を default_scope に書くと、new や create で作るレコードの属性の初期値にもなります。

隠した行も DB には残っています。管理画面で削除済みの行を表示するとき、ユニーク制約（同じ値を持つ行を2つ作れないようにする DB の制約）のある列に、隠した行と同じ値を入れようとしたとき、関連から行を操作するときには、「見えないが DB には存在する行」を考える必要があります。

条件を外すには unscoped を使います。unscoped はそのモデルに付いていた条件をすべて外すので、関連から呼んだときの親の条件（どの親に属する行か）まで外れます。必要な条件は組み立て直します。

通常の画面でだけ特定の行を表示したいなら、default_scope を使わずに、その画面で Article.visible のようにスコープを明示して呼べます。

## first・find・count などの SQL（finders）

読み込み用のメソッドがそれぞれ実行する SQL を確かめました。

first は主キーの順に並べますが、take は並べません（ORDER BY の無い結果の並びは決まっていません）。順序が要らないなら take のほうが負荷の小さい SQL です。

exists? の SELECT 1 AS one … LIMIT 1 は、列の値を読まずに、条件に合う行が1つあるかだけを確かめる SQL です。count は常に COUNT の SQL を実行します。size は、読み込み前なら COUNT を、読み込み後なら @records の数を返します。デモでは、読み込み前の size で COUNT が1回、load の後の size では SQL が実行されませんでした。length は必ず全件を読み込みます。

pluck はレコードを作らず、指定した列の値の配列を返します。

Article.find(5) と find_by には、Relation を毎回組み立てないための仕組みがあります。

activerecord/lib/active_record/core.rb（442〜461行目）

cached_find_by は検索に使う列の組み合わせ（keys）ごとに、値の部分を差し替えられる文（StatementCache）を1回だけ作って保存します。ブロックの中の params.bind が値を後から差し替える位置です。2回目からは保存した文に値を当てはめて実行するので、Relation の組み立てと、構文木から SQL を作る処理を繰り返しません。主キー1つの find は、スコープが無い場合にこの経路を通ります（同じファイルの 269〜280 行目）。

## クエリキャッシュ（query-cache）

キャッシュは一度取り出した結果を保存しておき、同じものがもう一度必要になったときに、保存した結果を返す仕組みです。データベースに問い合わせる回数が減るぶん、早く応答できます。 その代わり、保存した後にデータベースの値が変わると、保存した結果は古くなります。

Rails のクエリキャッシュは結果を保存しておく期間を1件のリクエストの処理の間に限っています。 Rails はリクエストを処理する前と後に決まった処理を実行し、この仕組みを Executor と呼びます（第14章「Executor の役割」）。 処理の前に呼ばれる run でクエリキャッシュを有効にし、処理の後に呼ばれる complete で保存した結果を捨てます。 たとえばビューの2か所で同じ Article.find(1) を呼ぶと、2回目は SQL を送らずに保存した結果を使います。 本文の接続プールはデータベースとの接続をためておき、使い回す仕組みです（第25章「接続プール」）。

クエリキャッシュ（query cache）が効く範囲を、Executor の中と外で、同じ Article.find(1) を2回ずつ呼んで比べました。Rails.application.executor.wrap は、渡したブロックの前後で Executor の run と complete を呼ぶメソッドです（第14章）。

Executor の中では2回目に CACHE と記録され、外では2回とも実行されました。キャッシュは接続プールごとに分けて保存され、その中でさらにスレッドごと（またはファイバーごと）に分かれています（connection_adapters/abstract/query_cache.rb の QueryCacheRegistry）。ファイバーは1つのスレッドの中で、処理を途中で止めて別の処理に切り替えるための Ruby の仕組みです。INSERT・UPDATE・DELETE を実行すると、保存した結果は消えます。この実測の「外」は、config/environment を require しただけのスクリプトで取りました。このようなスクリプトや自分で作ったスレッドで動かすコードでは、Executor で包まない限りクエリキャッシュは効きません（rails runner は既定で Executor で包みます。-w を付けると包みません）。

## EXPLAIN で実行計画を読む（explain）

索引（インデックス）の無い列で探すと、MySQL は表の先頭の行から最後の行まで読み、1行ずつ条件を確かめます（全件走査）。索引があれば、条件の値の位置から読み始め、条件に合う範囲だけを読めます。 索引の並び方と全件走査との違いは 第19章「インデックスは列の値の順に並べた別のデータ」 で扱いました。

デモの articles テーブルには author_id の索引があり、title には索引がありません。MySQL が行を読んだ回数を数える状態変数（Handler_read_ で始まる値）を FLUSH STATUS で0に戻してから、それぞれの列で検索しました。

mysql コマンドで実行（FLUSH STATUS の行を省略。SELECT の結果は -- の後ろに書き、SHOW SESSION STATUS は2つの値だけを表示）

Handler_read_next は索引の順に次の行を読んだ回数、Handler_read_rnd_next はテーブルの行を順に読んだ回数です。 author_id の検索では索引で author_id = 3 の位置を見つけ、条件に合う482行だけを読みました。title の検索では、合う行は1件なのに、テーブルの行を約1万回読んでいます。

索引はマイグレーションで作ります。デモの2つの索引は 第21章「マイグレーションでテーブルを作る」 で見た add_reference（author_id の列と一緒に索引も作る）と add_index で作りました。 ただし、索引があっても MySQL がそれを使うとは限りません。MySQL は SQL を受け取ると、どの索引を使い、どの順に読むかを決めてから実行します。この手順を実行計画と呼び、SQL の前に EXPLAIN を付けると、MySQL は結果の行の代わりに実行計画を返します。

Relation の explain は、SQL の先頭に EXPLAIN を付けて実行し、MySQL の実行計画を表示します。デモのアプリケーションの articles テーブル（1万件）には、author_id の索引と、(status, published_at) の複合索引があります。4つの問い合わせの結果を並べます（id、select_type などの列は省略）。

type は行の探し方です。ref は索引を使って値が一致する行を読んだこと、ALL はテーブルのすべての行を読んだこと（全件走査）を表します。key は使った索引、rows は読むと見積もった行数です。Extra の Using filesort は索引の並びを使えず、読んだ行を別に並べ替えたことを表します。各列の詳しい意味は 第19章「MySQL の EXPLAIN と Relation#explain」 で確認できます。ここでは、似た条件でもどの索引が選ばれ、別の並べ替え処理が必要になるかを比べます。

① は status = 1 の行だけを索引で読み、同じ status の中では published_at の順に並んでいるので、末尾から逆向きに読むだけで並べ替えが要りません。MySQL のマニュアルも、索引の1列目が定数で ORDER BY が2列目なら、索引から読んだ行はすでに2列目の順に並んでいると説明しています。④ は published_at だけを条件にしているので、(status, published_at) の索引を使えず全件走査になりました。複合索引が先頭の列から順に使われる決まりと、その例外は 第19章「複合インデックスは列の順序で並ぶ」 で扱いました。③ は title に索引が無いので全件走査です。

図 22-6 複合索引 (status, published_at)模式図。索引の並びは単純化している。右の結果はデモのアプリケーション（MySQL 8.4.13）の EXPLAIN による。

Rails 7.1 以降の explain にはオプションを渡せ、explain(:analyze) は MySQL の EXPLAIN ANALYZE を実行します。EXPLAIN ANALYZE は問い合わせを実際に実行し、木の形式（TREE）で結果を表示します。① の結果は次のとおりです。

見積もりでは 4919 行（status = 1 の行数）ですが、実際には10行読んだところで LIMIT により止まっています（actual の rows=10）。EXPLAIN の rows だけで判断せず、実行時間や実際の行数も確かめると、遅い問い合わせの原因を絞り込めます。性能の改善は第34章で扱います。

Rails 7.2 との違い

Relation の組み立てと読み込みの仕組みは Rails 7.2.4 でも同じです。7.2 では Relation の klass 属性が使われており、8.1 では同じものが model という名前になって klass は別名として残っています。explain にオプションを渡す機能は 7.1 からあり、7.2 でも使えます。

## まとめ（summary）

LIMIT は並べた結果の先頭から、指定した数の行を返します。ORDER BY の値が同じ行の順番は決まっておらず、LIMIT の有無で変わることもあるので、順を決めたいときは2つ目の並べ方を加えます。

where・order・limit は Relation を返すので、メソッドチェーンでつなげて書けます。SQL は each・to_a などで中身を使うときに1回だけ送られ、first や count は呼んだ時点で送られます。

Article.where などは all に委譲され、条件を保存した Relation を返します。SQL は each・to_a・first などでレコードが必要になったときに実行されます。

チェーンのたびに Relation は複製され、元の Relation は変わりません。読み込み済みの Relation は変更できません。

Relation の値は build_arel で Arel の構文木になり、MySQL 用の visitor が SQL の文字列にします。enum などの値は列の型で変換されます。

Relation からモデルのクラスメソッドを呼ぶと、scoping の中で実行されるので、Relation の条件が引き継がれます。

count は常に COUNT、size は読み込み状態で切り替わり、find はステートメントキャッシュを使います。同じ SELECT はリクエストの中でクエリキャッシュされます。

EXPLAIN の type・key・rows・Extra で索引の使われ方を確かめます。(status, published_at) の複合索引は、status を条件にしない問い合わせでは使われませんでした。explain(:analyze) では、見積もりの行数と実際に読んだ行数を比べられます。
