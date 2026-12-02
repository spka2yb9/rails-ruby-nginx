# インデックスと実行計画

年齢を指定して利用者を探すとき、DB は表の全員を調べるのでしょうか。検索用の索引を作る前後で実行計画を読み比べ、複数の列を索引に入れた場合や、データを書き換えた場合の違いを確かめます。

- SQLite と MySQL の実行計画で、表全体を読む場合と索引で探す場合を読み分けられる

- 複数の列をまとめた索引では、列の順番と検索条件がどう関係するかを説明できる

- Rails で索引を追加し、読み取りの効果と書き込み時の負担を比べられる

## インデックスは列の値の順に並べた別のデータ（what-is-index）

第17章 と 第18章 では WHERE で条件に合う行を選び、JOIN や GROUP BY で表を組み合わせて集計しました。この章では、条件に合う行を DB がどうやって見つけるかを扱います。例として、サンプル DB の users テーブル（8行）からメールアドレスが alice@example.com の行を探します。

Rails で User.find_by(email: "alice@example.com") と書くと、この形の SQL が DB に送られます。行の少ない開発環境ではすぐに結果が返る SQL が、行の多い本番環境では遅くなることがあります。この節で説明する行の探し方が、その理由の1つです。

users テーブルの行は主キーの id の順に格納されています。SQLite では表の各行に rowid という整数の番号が付き、行は rowid の順に格納されます。users の id のように INTEGER PRIMARY KEY と定義した列は、rowid と同じ値を指す別の名前になります。MySQL の InnoDB（MySQL が既定で使う、テーブルの行を保存して読み書きする部分）も、行を主キーの順に並べて格納します。email の値は格納の順と関係がないので、DB は alice@example.com の行がどこにあるかを知りません。そこで先頭の行から最後の行まで1行ずつ読み、email が一致するかを確かめます。これを全件の走査（full table scan）と呼びます。8行なら8回の確認で済みますが、100万行あれば100万行を読みます。一致する行が1行しかなくても、ほかに一致する行が無いことを確かめるために最後まで読みます。

インデックス（index）は、全件の走査をせずに列の値から行の位置を探すためのデータです。指定した列の値と、その値を持つ行の位置を組にして、表とは別に列の値の順に並べます。本書のほかの章や MySQL の日本語の資料では索引とも書きます。SQLite の資料はインデックスを「元の表とは別の表で、列の値を rowid の前に置き、列の値の順に並べたもの」と説明しています。

サンプル DB では名前のアルファベット順に id を振ってあるので、email の順と id の順がたまたま一致します。並び方の違いがわかるように、図 19-1 では age 列のインデックスを例にします。左の表は id の順、右のインデックスは age の小さい順に並び、各項目は行の id を持っています。

図 19-1 表と age 列のインデックスサンプル DB の users（8行、一部の列）と、age 列に作ったインデックスの模式図。インデックスの内部の形（B-tree）は省略し、値の並びだけを示している。

WHERE age = 20 の行を探すとき、DB はまずインデックスの中で 20 の位置を探します。インデックスは age の順に並んでいるので、真ん中の値と比べて、探す値が小さければ前半だけ、大きければ後半だけを残す比較を繰り返せます。この探し方を二分探索（binary search）と呼び、n 個の値から位置を決める比較はおよそ log2n 回で済みます（8個なら3回、1万個なら13〜14回）。同じ値の項目は隣り合っているので、20 の項目を続けて読み、各項目の id（1 と 6）で表の行を読みます。インデックスでの探索は「インデックスで位置を探す」と「表の行を読む」の2段階になります。

図 19-1 のように値を1列に並べた配列のままでは、行を追加して途中に値を1つ入れるたびに、それより後ろの値をすべてずらす必要があります。そこで実際の DB は、インデックスをB-treeという木の形のデータで持ち、行の追加や削除があっても値の順を保ちます。木の形は、上の1か所から下へ枝分かれしていく形です。MySQL の主なインデックス（PRIMARY KEY・UNIQUE・INDEX）は B-tree に格納されます。B-tree はインデックスの項目をページ（page）という決まった大きさの単位に分けて持ちます。InnoDB の既定では1ページが 16KB です。ページには次の2種類があります。

葉のページ（leaf page）：インデックスの項目（列の値と行の位置の組）が、値の順に入っています。

途中のページ（interior page）：区切りの値と、下にあるページの番号が入っています。探す値を区切りの値と比べると、次に読むページが1つに決まります。いちばん上にある1つのページを根（root page）と呼び、探索は根から始めます。

次の図は、図 19-1 の age 列のインデックスを、1ページに3項目までしか入らないと仮定して B-tree の形にしたものです。WHERE age = 20 では、根のページで 20 を区切りの値と比べて、中央の葉のページに進みます。そのページの中で 20 の項目を2つ読み、次の項目が 24 なので読み終えます。読んだページは根と葉の2ページで、左右の葉のページは読みません。

B-tree での age = 20 の探索サンプル DB の8行で作った age 列のインデックスを、1ページに3項目までしか入らないと仮定して描いた模式図。実際の1ページにはもっと多くの項目が入るので、8行のインデックスは1ページに収まる。

1つのページから下に分かれる数は2つに限りません。たとえば根から100ページに分かれ、その各ページからさらに100ページに分かれるとすると、3段目の葉のページは 100 × 100 = 1万ページになります。葉の1ページに100項目が入れば、合計で100万項目です。この場合、100万行の表でも、根、2段目、葉の3ページを読めば目的の項目に着きます。二分探索が1回の比較で範囲を2分の1にするのに対し、この例の B-tree は1ページを読むごとに範囲を100分の1にします。

行を追加するときは、主にその値が入る葉のページを書き換えるだけで済み、配列のように後ろの値をすべてずらす必要がありません。項目が値の順に並んでいる点は配列と同じです。そのため B-tree のインデックスは = の検索だけでなく、BETWEEN や不等号での範囲の検索にも使えます。後の節で扱う複合インデックスの列の順や、インデックスが使われない条件も、項目がどの値の順に並んでいるかから説明できます。この後の図は木の形を省略し、値の並びだけを示します。

インデックスの項目が持つ「行の位置」の中身は DB によって異なります。SQLite では rowid です。MySQL の InnoDB では、表の行そのものも主キーの順に並んだ B-tree のインデックスに入っています。これをクラスタインデックス（clustered index）と呼びます。email のインデックスのように、それ以外の列に作ったインデックスはセカンダリインデックス（secondary index）と呼び、その各項目は行の位置として主キーの値を持ちます。そのため、email のインデックスで1行を探すときは、次の図のように B-tree を2回たどります。1回目は email のインデックスで主キーの値を見つけ、2回目はその値でクラスタインデックスから行を読みます。複合インデックスの節で扱うカバリングインデックスは、この2回目の探索を省く方法です。

InnoDB でセカンダリインデックスから行を読む流れ模式図。サンプル DB の users の3行だけを示し、B-tree の木の形は省略して値の並びだけを描いている。

図 19-2 は email での検索を、インデックスが無い場合とある場合で比べたものです。この章の実行欄に出る比較図と同じ考え方で描いています。

図 19-2 全件の走査とインデックスでの探索サンプル DB の users（8行）で email = 'alice@example.com' を探す場合。右は値を並べた配列での二分探索のモデルで、実際の B-tree の内部の動きや、SQLite が読んだ行の数を測ったものではない。

左の全件の走査では、alice の行は1行目にありますが、残りの7行も確かめます。右の二分探索では、dave、bob と比べて範囲を半分ずつに絞り、3回目の比較で alice の位置が決まります。行が増えるほど差は大きくなり、10,008 行では 10,008 行の確認と13回の比較の差になります。

インデックスを作っても、SELECT の書き方も結果も変わりません。DB は SQL を受け取ると、どのインデックスを使い、表をどの順に読むかを決めてから実行します。この手順を実行計画（query plan）と呼びます。インデックスが実際に使われたかどうかは SQL の結果からはわからないので、実行計画を表示して確かめます。SQLite では SQL の前に EXPLAIN QUERY PLAN を、MySQL では EXPLAIN を付けると、結果の行の代わりに実行計画が返ります。次の節では SQLite の実行計画で、全件の走査を表す SCAN と、インデックスなどで読む範囲を絞る SEARCH を見分けます。読み方の詳細は後の EXPLAIN の節で扱います。

## 単一列のインデックスでメールアドレスの検索を速くする（index）

SQL の構文と考え方

この節では、email のインデックスを SQL で作り、実行計画が SCAN から SEARCH に変わることを確かめます。インデックスを作るときは CREATE INDEX の後にインデックスの名前を、ON の後に表と列を書きます。消すときは DROP INDEX を使います。

実行欄の Index のサンプル（SQLite）

IF NOT EXISTS は同じ名前のインデックスがすでにあれば何もしない指定、IF EXISTS は無ければ何もしない指定で、サンプルを何度実行してもエラーにならないように付けてあります。インデックスの名前は表の中で重ならなければ自由に付けられ、ここでは idx_表_列 の形にしています。

実行欄で試す

次の実行欄では、下の「Index と実行計画・Table / Schema の一覧」が最初から開いています。表の構造は 第17章 で説明したサンプル DB と同じです。次の順に操作します。

入力欄に入っている「①メール検索」の SELECT を実行します。結果は Alice の1行で、「EXPLAIN · 実際のSQLite実行計画」には全件の走査を表す SCAN users が出ます。

Example の選択欄で「②Index作成」を選び、「サンプルSQL挿入」を押して実行します。CREATE INDEX は結果の行を返しません。実行計画の欄は直前に実行した SELECT（監視中の SQL）の計画を取り直し、Before に SCAN users、After に SEARCH users USING INDEX idx_users_email (email=?) と「計画が変化」を表示します。Index一覧にも idx_users_email が加わります。

「Table / Schema / Index」の「Generate 10,000 rows」を押すと、users に10,000行が加わり 10,008 行になります。加わる行は name が「User 番号」、email が「user番号@example.com」、age が 18〜67 の繰り返し、department_id が NULL です。計画は変わらないので「計画は同じ」と表示されます。追加は合計 20,000 行までで、10,008 行のときにもう一度 10,000 行を追加しようとすると「教材の上限は20,000行です」と表示されます。

SQL を実行する：Index

実行計画の下の「探索をイメージする」には、総行数、email の Cardinality（列の異なる値の数）、Selectivity（条件に一致する行の割合）と2つの比較図が出ます。8行のときは「Indexなし · 全行確認モデル」が確認対象 8 行、「Indexあり · 順序付きキーの探索モデル」が dave@example.com → bob@example.com → alice@example.com の3回の比較で、図 19-2 と同じです。10,008 行では確認対象が 10,008 行、比較が13回になります。

行が多い状態で Before と After を比べるには、「③Index削除」、「①メール検索」（SCAN users）、「②Index作成」の順に実行します。「サンプルDB初期化」を押すと users は8行に戻り、作ったインデックスも消えます。このデータベースは同じページのほかの実行欄と共有していて、ページを再読み込みすると初期の状態に戻ります。

なぜそうなるか

インデックスが無いと email の値から行の位置を知る方法が無いので SCAN になり、idx_users_email があると email の順に並んだ値の中で位置を探せるので SEARCH になります。(email=?) は、インデックスを使って絞り込んだ条件です。? は比べる値（ここでは 'alice@example.com'）を表します。

Cardinality は列の異なる値の数で、ここでの Selectivity（該当率）は条件に一致する行の割合です。10,008 行のうち alice@example.com は1行なので、該当率は 0.01% です。該当率が低い検索ほど、インデックスで候補を絞る効果が大きくなります。

反対に、該当率が高い検索では、この効果が小さくなります。たとえば orders の status のように値が数種類しか無い列では、1つの値に表の何割もの行が一致します。インデックスを使うと、見つけた項目ごとに表の行を読みにいく処理が加わります。ほとんどの行を読むなら、表を先頭から順に読むほうが速くなります。そのため、全件に近い行を取り出す検索や小さな表では、インデックスがあっても全件の走査が選ばれることがあります。SQLite はこのサンプルの8行でも SEARCH を選びましたが、MySQL の資料は、10行未満で1行の短い表ではインデックスを使うより全件の走査のほうが速いことがよくあるとしています。どちらを選ぶかは DB ごとに異なるので、実際の実行計画で確かめます。

比較図はソート済みの配列を二分探索するモデルで、SQLite の測定値や B+Tree の内部の構造を示すものではありません。実行欄の注記にある B+Tree は B-tree の一種です。同じ値が複数あるときにそれらをすべて読む処理と、表の行を読む処理も図には含まれていません。実行計画、結果の行、Cardinality、該当率は実行欄の SQLite から取得した値です。

主キーでの検索はインデックスを作らなくても SEARCH になります。SELECT * FROM users WHERE id = 3; を実行すると、計画は SEARCH users USING INTEGER PRIMARY KEY (rowid=?) です。SQLite の表は rowid の順に行を持っているので、表そのものを二分探索できます。この探索に使う構造は Index一覧には現れません。

## Active Record ではマイグレーションの add_index でインデックスを作る（index-rails）

Rails のアプリケーションではインデックスを SQL ではなくマイグレーション（migration）で作ります。マイグレーションは DB の表の構造を変える Ruby のクラスで、bin/rails db:migrate で実行すると、Rails が CREATE TABLE や CREATE INDEX の SQL を作って DB に送ります（詳しくは 第21章「マイグレーションでテーブルを作る」 と 第46章「マイグレーションはDBの構造を変更するコード」）。

ここからは、サンプル DB と同じ構造の表を MySQL 8.4.13 に作り、Rails 8.1.4.1（Ruby 4.0.9）で確かめた結果を示します。users にはサンプルと同じ8行と、実行欄の Generate と同じ規則で作った 20,000 行を入れ、合計 20,008 行にしました。

検証に使ったマイグレーション（departments は省略）

まだ email にインデックスはありません。User.find_by(email: "alice@example.com") と User.where(email: "alice@example.com") は、次の SQL になります。find_by は1件だけ返すので LIMIT 1 が付きます。

ログに出た SQL

where が返す Relation（どの表からどの条件で行を読むかを覚えておくオブジェクト）に explain を呼ぶと、MySQL の EXPLAIN の結果を表の形で返します。コンソール（bin/rails console）では戻り値がそのまま表示されます。

User.where(email: "alice@example.com").explain（インデックスなし）

type の ALL は表全体の走査で SQLite の SCAN に当たり、key の NULL は使うインデックスが無いことを表します。rows は読む必要があると MySQL が見積もった行数で、実際の 20,008 行と少し違う 20,168 になっています。InnoDB の表では見積もりなので、正確な値とは限りません。最後の行の (0.00 sec) は EXPLAIN 自体にかかった時間で、SELECT の実行時間ではありません。

explain(:analyze) と書くと、Rails は EXPLAIN ANALYZE を送ります。MySQL は SQL を実際に実行し、実行計画の各段階で返した行の数と時間を、木の形（TREE 形式）で表示します。

User.where(email: "alice@example.com").explain(:analyze)（インデックスなし。表の枠を省略）

下の行から読みます。Table scan で表の 20,008 行をすべて読み（actual の rows=20008）、上の Filter で email が一致する1行だけを残しました。actual time の2つの値は最初の行を返すまでの時間と、すべての行を返すまでの時間（ミリ秒）です。一致する行は1行なのに、約 8.8 ミリ秒かけて全行を読んでいます。

インデックスを追加するマイグレーションを書き、実行します。

db/migrate/xxxx_add_email_index.rb と、実行したときの出力

add_index :users, :email は CREATE INDEX の SQL を作って実行します。名前を指定しなければ、Rails は「index_表_on_列」の名前を付け、ここでは index_users_on_email になります。名前が DB の上限より長くなるときは、idx_on_ で始まる短い名前の末尾に、名前が重ならないようにハッシュ値（英数字の文字列）を付けます。db/schema.rb には、表の定義の中に次の行が加わります。

db/schema.rb（users の部分）

同じ Relation の実行計画は次のように変わりました。

インデックスを追加した後の explain と explain(:analyze)（表の枠を省略）

type が ref（インデックスで値が一致する行を読む）に、key が index_users_on_email に、rows が 1 に変わりました。SQLite の SEARCH に当たります。key_len は使ったインデックスの列の長さ（バイト）です。email 列は最大255文字の utf8mb4（1文字を最大4バイトで表す文字コード）の文字列なので、255 × 4 = 1020 バイトに、文字列の長さを記録する2バイトを足して 1022 になります。ref の const は、インデックスと比べた値が定数であることを表します。EXPLAIN ANALYZE では Index lookup の1段階だけになり、時間は約 0.011 ミリ秒でした。

同じ値を2つ入れてはいけない列には、unique: true を付けて一意インデックス（unique index）にします。email の一意インデックスで同じ検索をすると、type は const（一致する行が最大1行）になりました。同じメールアドレスの行を保存しようとすると、MySQL が拒否し、Active Record は例外を発生させます。

add_index :users, :email, unique: true の後

モデルの validates :email, uniqueness: true は保存の前に SELECT で同じ値を探すだけです。2つの処理がほぼ同時に同じメールアドレスを保存すると、どちらの SELECT も相手の行をまだ見つけられず、両方が保存されることがあります。一意インデックスは、行を保存するたびに DB が確かめるので、この重複も拒否します（第24章「一意性の検証と競合」）。

外部キーの列を t.references（または add_reference）で作ると、インデックスも作られます。index オプションの既定値が true だからです。検証用の orders にも index_orders_on_user_id ができました。実行欄の SQLite のサンプル DB では、orders.user_id にインデックスはありません。

MySQL には CREATE INDEX IF NOT EXISTS が無い

実行欄のサンプルの CREATE INDEX IF NOT EXISTS は SQLite の構文で、MySQL 8.4 に送ると構文エラーになりました。MySQL で Rails の add_index :users, :email, if_not_exists: true を使うと、SQL に IF NOT EXISTS を付けず、先に同じ名前のインデックスがあるかを調べて、あれば何もしません。

## インデックスには容量と書き込みの費用がかかる（index-cost）

インデックスを作っても、すべての SQL が速くなるわけではなく、SQL の結果も変わりません。インデックスは表とは別のデータなので格納領域を使い、INSERT・UPDATE・DELETE のたびに、表に加えてインデックスも更新する処理が加わります。MySQL の資料も、不要なインデックスは領域と、どのインデックスを使うかを決める時間を無駄にし、各インデックスの更新が INSERT・UPDATE・DELETE の費用を増やすとしています。

インデックスで書き込みの時間がどのくらい増えるかを測りました。users と同じ構造の表 bench_users を、インデックスが主キーだけの場合と、email と (age, name) のインデックスがある場合の2通りで作り、200,000 行の追加と、全行の name の更新にかかる時間を比べました。(age, name) は age と name の2列を並べたインデックスで、後の複合インデックスの節で扱います。行は INSERT … SELECT で MySQL の中で作り、Ruby の処理時間が入らないようにしています。それぞれ3回測った中央値です。表の「バッファープール」は、InnoDB がディスク上のデータをページ単位で読み込んでおくメモリー上の領域です。

MySQL 8.4.13（開発用の PC 上の Docker）での測定

2つのインデックスを加えると、INSERT の時間は約1.8倍になり、InnoDB がメモリー上のページに書き込みを求めた回数（Innodb_buffer_pool_write_requests）は約2倍になりました。name を更新すると、(age, name) のインデックスの中で項目の位置を変える処理が加わるので、UPDATE も 2.45 秒から 4.54 秒に遅くなりました。時間の値は PC の状態で変わるので、比率を見てください。インデックスの大きさは合計で約 32 MB で、行のデータ（34.6 MB）に近い量です。

使われていないように見えるインデックスを消した後で、実は必要だったとわかると、行の多い表では作り直しに時間がかかります。そこで MySQL 8.0 以降では、消す前にインデックスを不可視にして影響を確かめられます。不可視にしたインデックスは実行計画に使われませんが、行の変更に合わせた更新や一意の確認は続きます。不可視と可視の切り替えはその場で済む操作で、インデックスを消して作り直すより短時間で終わります。Rails 8.1 では、マイグレーションの disable_index で不可視に、enable_index で可視にします。検証用の表で disable_index :users, :index_users_on_email を実行すると、email の検索は type が ALL に戻り、enable_index で ref に戻りました。

Rails 7.2 との違い

add_index の enabled: false と、マイグレーションの enable_index・disable_index は Rails 8.1.0 で加わり、7.2 にはありません。7.2 では execute で ALTER TABLE users ALTER INDEX index_users_on_email INVISIBLE を送ります。

本番の DB にインデックスを追加・削除するときは、次の点も確かめます。

インデックスを作るときは、表の既存の行をすべて読みます。行の多い表では時間がかかります。MySQL の変更方式や、表の構造を変える間に掛かるメタデータロックによって、その表を使うほかの SQL を待たせることがあります。手順は 第46章「MySQLの変更方式とメタデータロック」 と 第46章「索引・NOT NULL・一意制約を追加する」 で扱います。

SELECT … FOR UPDATE や条件付きの UPDATE は、検索の途中で読んだ行にロックを掛けます。ロックは、ロックを掛けた処理が終わるまで、ほかの処理にその行の変更を待たせる仕組みです。条件の列にインデックスが無いと、表のすべての行をロックすることがあります（第25章「ロックの範囲と索引」）。インデックスを消す前に、そのインデックスを使っている更新の SQL も調べます。

## 複合インデックスは列の順序で並ぶ（composite-index）

SQL の構文と考え方

複合インデックス（composite index）は、複数の列を順番に並べたインデックスです。たとえば age と name の両方を条件にして探すとき、age だけのインデックスでは、age で絞った後の name は表の行を読んで1行ずつ確かめます。age と name を並べた複合インデックスがあれば、2つの条件でインデックスの中の位置を決められます。作るときは CREATE INDEX の括弧の中に列を並べて書きます。

実行欄の Composite Index のサンプル

(age, name) のインデックスの項目は、まず age の順に並び、同じ age の中では name の順に並びます。並びは CREATE INDEX に書いた列の順で決まり、WHERE に条件を書く順とは関係ありません。WHERE name = 'Alice' AND age = 20 と書いても、SQLite は (age=? AND name=?) の同じ計画を選びました。(age, name) と (name, age) は別のインデックスで、(name, age) の項目は name の順に並びます。

図 19-3 複合インデックス (age, name) の並びと3つの検索サンプル DB の8行で作ったインデックスの模式図。右の実行計画は実行欄の SQLite（3.49.1）の EXPLAIN QUERY PLAN の結果。

図 19-3 の左は8行から作った (age, name) の項目です。A は 20 の項目が連続しているので2項目だけを読み、B は age 20 の中が name の順に並んでいるので1項目に絞れます。C は name が age ごとに並んでいるだけで、全体では Hana、Carol、Alice、Frank、Bob の順なので、Alice の位置を決められません。

実行欄で試す

Example の選択欄でサンプルを選び、「サンプルSQL挿入」を押してから実行します。最初に入力欄に入っている「複合Index作成」を実行してから、「先頭列だけ」「両方の条件」「後続列だけ」の3つの SELECT を1つずつ実行し、それぞれの実行計画を比べます。

SQL を実行する：Composite Index

見る場所と、8行のサンプル DB で表示された内容は次のとおりです。

この実行欄の実行計画の欄は、最初から「先頭列だけ」の SELECT（WHERE age = 20）を監視しています。「複合Index作成」を実行すると、その SELECT の計画を取り直し、Before に SCAN users、After に SEARCH users USING INDEX idx_users_age_name (age=?) を表示します。Index一覧にも idx_users_age_name が加わります。

「先頭列だけ」は Alice と Frank の2行を返し、計画は SEARCH users USING INDEX idx_users_age_name (age=?) です。前の実行欄で 10,000 行を追加していれば、age が 20 の生成行も含めて202行が一致し、結果の表には先頭の200行が表示されます。

「両方の条件」は Alice の1行で、計画は (age=? AND name=?) になり、2つの列でインデックスを使っています。

「後続列だけ」は同じ1行を返しますが、計画は SCAN users です。「探索をイメージする」の比較図は name の値だけを並べ替えたモデルなので、この SQL では実行計画と一致しません。実行計画のほうを見ます。

「Covering Index」は age と name だけを返し、計画は SEARCH users USING COVERING INDEX idx_users_age_name (age=? AND name=?) です。

インデックスが無い状態との違いを Before / After で見るには、DROP INDEX IF EXISTS idx_users_age_name; を入力して実行した後、「先頭列だけ」を実行し（SCAN users）、続けて「複合Index作成」を実行します。実行計画の欄の「Composite Index · 列順とCovering Index」を開くと、ここで説明した並び方の要約が表示されます。

なぜそうなるか

複合インデックスでは、先頭の列から連続した条件で読む範囲が決まります。これを左端の列の決まり（leftmost prefix）と呼びます。(col1, col2, col3) のインデックスは、(col1)、(col1, col2)、(col1, col2, col3) の条件での検索に使えます。SQLite の資料もインデックスの先頭の列から順に = や IN で条件を付け、使う列の間を空けないことを条件にしています。name だけの条件は先頭の age を含まないので、検索の範囲が age ごとの各範囲に分かれ、通常は連続した範囲を特定できません。

先頭の列に範囲の条件を付けると、後ろの列は読む範囲を絞るのに使えなくなります。SELECT * FROM users WHERE age BETWEEN 20 AND 25 AND name = 'Alice'; の計画は SEARCH users USING INDEX idx_users_age_name (age>? AND age<?) で、範囲は age だけで決まり、name は読んだ項目ごとに確かめます。図 19-3 の項目で age が 20〜25 の範囲を見ると、name は Alice、Frank、Bob の順で、age ごとには並んでいても範囲全体では並んでいません。そのため name で位置を決められません。不等号を使った列より右の列は、通常は検索の範囲に使われません。

「Covering Index」の SQL では、取り出す列が age と name だけで、どちらもインデックスに入っているので、DB はインデックスだけで結果を作り、表の行を読みにいきません。これをカバリングインデックス（covering index）と呼びます。行ごとに表を探す処理が無くなるので、多くの場合に速くなります。

ただし、DB が実行計画を選ぶときには例外があります。SQLite の ANALYZE は表とインデックスの値の分布（ある値が何行あるかなど）を調べて、統計として保存する文です。統計で先頭の列に同じ値が多いことがわかると、SQLite は先頭の列を指定しない検索でもインデックスを使うことがあります。先頭の列の値ごとに、後ろの列で位置を探す方法で、skip-scan と呼びます。ANALYZE を実行していない DB では、この方法は使われません。後の SQL Sandbox の節で試します。最終的には、実際の実行計画で判断します。

## add_index に列の配列を渡して複合インデックスを作る（composite-rails）

Active Record では add_index に列の配列を渡します。配列の順がインデックスの列の順になり、名前は列を _and_ でつないだ index_users_on_age_and_name になります。

マイグレーションと db/schema.rb

add_index の節で使った MySQL の users（20,008 行）で、email のインデックスを消してから (age, name) のインデックスを作り、Relation ごとの実行計画を比べました。

Relation | type | key_len | rows | Extra |

User.where(age: 20) | ref | 4 | 402 | NULL |

User.where(age: 20, name: "Alice") | ref | 1026 | 1 | NULL |

User.where(name: "Alice", age: 20) | ref | 1026 | 1 | NULL |

User.where(name: "Alice") | ALL | NULL | 20197 | Using where |

User.select(:age, :name).where(age: 20, name: "Alice") | ref | 1026 | 1 | Using index |

User.select(:age, :name).where(name: "Alice") | range | 1026 | 2019 | Using where; Using index for skip scan |

User.where(age: 20..25, name: "Alice") | range | 1026 | 2003 | Using index condition |

User.where(age: [20, 21], name: "Alice") | range | 1026 | 2 | Using index condition |

どの行も key は index_users_on_age_and_name です（ALL の行だけ NULL）。key_len を見ると、インデックスの何列目まで使ったかがわかります。age（4バイトの整数）だけなら 4、age と name（1022 バイト）なら 1026 です。where のハッシュの順を入れ替えても計画は変わりません。name だけの条件は SQLite と同じく全件の走査になりました。

取り出す列を age と name に絞ると、Extra に Using index が出ます。表の行を読まずにインデックスだけで値を返したことを表し、SQLite の USING COVERING INDEX に当たります。InnoDB のセカンダリインデックスは主キーの値も持つので、User.select(:id, :age, :name).where(age: 20) も Using index になりました。

name だけの条件でも、取り出す列が age と name だけのときは、MySQL は Using index for skip scan を選びました。Skip Scan は先頭の列の値ごとに後ろの列の条件で範囲を読む方法で、1つの表だけを使い、インデックスに入っている列だけを参照する、などの条件を満たすときに選ばれます。SELECT * のように表の列が必要な SQL では選ばれず、ALL になりました。EXPLAIN ANALYZE では次のように表示されます。

User.select(:age, :name).where(name: "Alice").explain(:analyze)（一部を省略）

age に範囲の条件（20..25 は BETWEEN 20 AND 25 になる）を付けると、rows の見積もりは 2003 行で、age が 20〜25 の項目をすべて読みます。name は読んだ項目の中で確かめ、表の行を読む前に絞り込みます。これが Extra の Using index condition です。age を [20, 21]（IN）にすると、age と name の組ごとに位置を決められるので、rows は 2 になりました。

次の図は図 19-3 と同じ8行の (age, name) の項目で、範囲の条件と IN の条件のそれぞれで読む項目を比べたものです。左の範囲の条件では age だけで読む範囲が決まり、その中の項目を1つずつ name で確かめます。右の IN の条件では age と name の組ごとに位置を探します。

範囲の条件と IN の条件で読む項目図 19-3 と同じサンプル DB の8行で作った (age, name) のインデックスの模式図。色を付けた行が読む項目。左の図の縦線は age の条件だけで決まる読む範囲を表す。表の行を読む段階は省略している。

並べ替えにも複合インデックスが使われます。

ORDER BY の実行計画（表の枠と一部の列を省略）

age が 20 の項目の中は name の順に並んでいるので、order(:name) を付けても並べ替えの処理（Using filesort）が要りません。age の降順の一覧はインデックスを末尾から順に読む（Backward index scan）だけで並び、age と name しか使わないので表も読みません。type の index はインデックス全体を順に読むことを表します。

注意点

列の順はよく使う検索の条件から決めます。= で比べる列を先に、範囲で比べる列や ORDER BY に使う列を後に置くと、上の例のように範囲の絞り込みと並べ替えに同じインデックスを使えます。第22章「EXPLAIN で実行計画を読む」 では、公開中の記事を新しい順に並べる検索のために、同じ考え方で (status, published_at) のインデックスを選びます。

(age, name) があれば、age だけの検索にも使えるので、(age) のインデックスを別に作る必要は通常ありません。SQLite の資料は、あるインデックスが別のインデックスの先頭部分になっている組を持たず、列の少ないほうを消すよう勧めています。

1つのインデックスに含められる列は16列までです。列を増やすほどインデックスが大きくなり、前の節で見た書き込みの費用も増えます。

## EXPLAIN QUERY PLAN で SQLite の実行計画を読む（explain）

SQL の構文と考え方

EXPLAIN QUERY PLAN は、SQLite がどの表とインデックスをどう使う予定かを返します。SELECT の前に付けて実行すると計画の行が返り、SQL の結果や実際にかかった処理時間は返りません。

実行欄の EXPLAIN のサンプル

結果は id・parent・notused・detail の4列です。計画は親と子の段階からなる木の形をしていて、各行が1つの段階を表します。parent は親の段階の id、notused は使われていない列で、読むのは detail です。detail に出る主な語は次のとおりです。

detail の例 | 意味 |

SCAN users | 表を先頭から順に読む（全件の走査） |

SEARCH users USING INDEX i (email=?) | インデックス i を使い、表の行の一部だけを読む。括弧の中はインデックスを使った条件 |

SEARCH users USING INTEGER PRIMARY KEY (rowid=?) | 主キー（rowid）で行を探す |

… USING COVERING INDEX i | インデックスだけで必要な列がそろい、表の行を読まない |

SCAN users USING COVERING INDEX i | インデックスを先頭から順にすべて読む。インデックスを使っても、読む範囲を絞る SEARCH とは異なる |

USE TEMP B-TREE FOR ORDER BY | 並べ替えのために一時的な B-tree を作る。GROUP BY・DISTINCT のときも同じ形で出る |

SQLite は JOIN を、片方の表を1行ずつ読み、その行ごとにもう一方の表を探す入れ子のループで処理します。JOIN の計画では、行の順がループの入れ子の順を表し、上の行が外側のループです。SQLite の資料は、この出力を対話的な調査のためのものとし、出力の形式が SQLite のバージョンによって変わることがあると注意しています。

実行欄で試す

3つのサンプルを順に実行し、結果の表と実行計画の欄から SCAN、SEARCH、一時 B-tree を探します。

SQL を実行する：EXPLAIN

「生の実行計画」は、結果の表に id・parent・notused・detail の列が出ます。detail は、前の実行欄で作った idx_users_email が残っていれば SEARCH users USING INDEX idx_users_email (email=?)、無ければ SCAN users です。実行計画の欄には、EXPLAIN QUERY PLAN を除いた SELECT の計画が表示されます。

「ソートの計画」は、idx_users_age_name が無ければ SCAN users と USE TEMP B-TREE FOR ORDER BY の2行です。複合インデックスの実行欄で作ったインデックスが残っていれば、SCAN users USING COVERING INDEX idx_users_age_name の1行になり、一時 B-tree が消えます。

「JOINの計画」は SCAN o と SEARCH u USING INTEGER PRIMARY KEY (rowid=?) の2行です。

なぜそうなるか

SEARCH は検索の範囲を絞る計画、SCAN は順に読む計画です。「ソートの計画」では、インデックスが無いと表を読んだ後に age で並べ替える必要があり、そのための一時 B-tree が計画に出ます。(age, name) のインデックスがあれば、項目はすでに age の順に並び、name も入っているので、インデックスを末尾から読むだけで結果がそろいます。インデックス上の SCAN です。このとき、age が同じ Alice と Frank の順が、インデックスが無いときと入れ替わりました。ORDER BY の値が同じ行の順は決まっていないので、実行計画が変わると順も変わることがあります。

「JOINの計画」では、外側のループで orders（別名 o）を1行ずつ読み、その行の user_id で users（別名 u）を主キーから探します。orders の6行それぞれについて、users の1行を二分探索で探します。

SEARCH と表示されても、その SQL がすぐに終わるとは限りません。SEARCH は計画上の読み方を示すだけで、かかる時間は条件に一致する行の数、表の行を読む回数、JOIN の相手の表の読み方などで決まります。たとえば (age, name) のインデックスがあり 10,008 行のときの age = 20 は SEARCH ですが、一致する202行それぞれについて表の行を読みます。

この計画は SQLite のもので、MySQL の EXPLAIN とは出力の形式も、計画を選ぶ仕組み（オプティマイザー）も異なるため、そのまま MySQL の計画として読むことはできません。次の節で MySQL の EXPLAIN と対応させます。

## MySQL の EXPLAIN と Relation#explain（explain-rails）

利用者をメールアドレスで1人探すとき、MySQL はどこを読みに行くのでしょうか。ここで使う表形式の EXPLAIN では、まず type で表の読み方を、key で選んだインデックスを確かめます。ほかの列も含めて、次のように読めます。

type：表の読み方。const は一致する行が最大1行（主キーや一意インデックスで = の検索）、eq_ref は JOIN で相手の1行ごとに主キーなどで1行を読む、ref はインデックスで値が一致する行を読む、range はインデックスで範囲を読む、index はインデックス全体を順に読む、ALL は表全体を読む。

possible_keys：使える候補のインデックス。key：実際に使うことにしたインデックス。key_len：使ったインデックスの長さ。

rows：読む必要があると見積もった行数。filtered：そのうち条件で残る行の割合の見積もり（%）。

Extra：Using where（読んだ行を WHERE で絞る）、Using index（インデックスだけで値を取り出す）、Using index condition（インデックスの値で先に条件を確かめる）、Using filesort（並べ替えの処理を追加で行う）、Using temporary（結果を一時的な表に入れる）。

下の表の最初の2行は、どちらも同じメールアドレスを探す SQL です。インデックスを作る前は MySQL の type が ALL で、表を順に読みます。 作った後は ref で、key に出た index_users_on_email から一致する行を探します。実際に返る利用者は同じでも、そこに至るまでに調べる行数は変わります。rows は MySQL が読むと見積もった行数です。

SQL の例 | SQLite の detail | MySQL の type・key・Extra |

email で検索（インデックスなし） | SCAN users | ALL・NULL・Using where |

email で検索（インデックスあり） | SEARCH users USING INDEX … (email=?) | ref・index_users_on_email |

email で検索（一意インデックス） | SEARCH users USING INDEX … (email=?) | const・index_users_on_email |

age と name で検索し、age と name だけを返す | SEARCH users USING COVERING INDEX … | ref・index_users_on_age_and_name・Using index |

age の範囲と name で検索 | SEARCH … (age>? AND age<?) | range・index_users_on_age_and_name・Using index condition |

age の降順で name と age を返す（インデックスなし） | SCAN users、USE TEMP B-TREE FOR ORDER BY | ALL・NULL・Using filesort |

同じ SQL（(age, name) あり） | SCAN users USING COVERING INDEX … | index・index_users_on_age_and_name・Backward index scan; Using index |

department_id ごとの件数（GROUP BY） | SCAN users、USE TEMP B-TREE FOR GROUP BY | ALL・NULL・Using temporary |

users と orders の JOIN | SCAN o、SEARCH u USING INTEGER PRIMARY KEY | orders が ALL、users が eq_ref・PRIMARY |

JOIN の行は User.joins(:orders).select("users.name, orders.amount") の結果で、MySQL でも orders を先に読み、user_id で users を主キーから探しました。

Relation#explain の動き

explain は ExplainProxy というオブジェクトを返すだけで、この時点では SQL を送りません。SQL を送るのは、ExplainProxy の inspect が呼ばれたときです。inspect はオブジェクトを表示用の文字列にする Ruby のメソッドです。ExplainProxy の inspect は Relation の SELECT を実際に実行し、その間に送られた SQL を集めてから、SQL ごとに EXPLAIN を付けて実行します。すぐに SQL を送らないので、explain の後に count などを続けたときは、その SQL の計画を求められます（この節の後半で扱います）。

activerecord/lib/active_record/relation.rb（Rails 8.1.4.1、一部を省略）

MySQL 用のアダプターは、オプションが無ければ EXPLAIN、あれば EXPLAIN の後にオプションを大文字にしてつなげた文字列を SQL の前に付けます。explain(:analyze) は EXPLAIN ANALYZE に、explain("FORMAT=TREE") は EXPLAIN FORMAT=TREE になります。

activerecord/lib/active_record/connection_adapters/mysql/database_statements.rb（Rails 8.1.4.1）

図 19-4 Relation#explain が実行計画を返すまでRails 8.1.4.1 の relation.rb・explain.rb・mysql/database_statements.rb をもとにした流れ。

図 19-4 のとおり、表示のきっかけは inspect です。コンソールは戻り値を inspect で表示するので、explain を呼ぶだけで結果が出ます。一方、bin/rails runner などのスクリプトで puts User.where(age: 20).explain と書くと、#<ActiveRecord::Relation::ExplainProxy:0x…> と表示されるだけでした。スクリプトでは puts User.where(age: 20).explain.inspect と書きます。

集めた SQL ごとに EXPLAIN を実行するので、関連を先読みする Relation では SQL ごとの計画が並びます。User.where(email: "alice@example.com").includes(:orders).explain は、users の SELECT（ref・index_users_on_email）と、orders の WHERE orders.user_id = 1（ref・index_orders_on_user_id）の2つの計画を返しました。Rails ガイドも、explain は SQL を実行してから実行計画を求めると説明しています。

Rails 7.2 からは explain の戻り値に count・first・pluck・sum なども呼べ、その SQL の計画を返します。User.where(age: 20).explain.count は EXPLAIN SELECT COUNT(*) FROM users WHERE users.age = 20 を実行し、件数を数えるだけなので Extra が Using index になりました。

注意点

explain(:analyze) は SQL を実際に実行します。Rails が計画を求める前の SELECT と合わせると、同じ SQL が2回実行されます。本番の DB で重い SQL に使うときは、その負荷を考えます。

rows は統計からの見積もりで、実際の行数とずれることがあります。ANALYZE TABLE を実行すると、MySQL がインデックスの値の分布の統計を作り直します。見積もりと actual の rows の差が大きいときは、統計が古くないかを確かめます。

開発環境の DB は行が少なく、値の分布も本番と違うので、計画が本番と同じになるとは限りません。計画の確認と測定は、本番に近い行数と分布のデータで行います。

同じ SQL でも SQLite と MySQL で計画が違うことがあります。全行が一致する age >= 18 は SQLite で SEARCH、MySQL で ALL、email LIKE 'alice%' は MySQL でだけインデックスを使いました。

Rails 7.2 との違い

Relation#explain と ExplainProxy、オプションの渡し方、explain.count などは Rails 7.2.4 でも同じです。explain にオプションを渡す機能は 7.1.0 で加わったので、7.0 以前では explain(:analyze) を使えません。

## インデックスが使われない条件を EXPLAIN で確かめる（index-not-used）

インデックスがあっても、条件の書き方によっては使われません。MySQL の users（20,008 行）に index_users_on_email と index_users_on_age_and_name がある状態で、次の Relation の計画を確かめました。

Relation | type | key | rows |

User.where("LOWER(email) = ?", "alice@example.com") | ALL | NULL | 20197 |

User.where("email LIKE ?", "%alice%") | ALL | NULL | 20197 |

User.where("email LIKE ?", "alice%") | range | index_users_on_email | 1 |

User.where("email = 0") | ALL | NULL | 20168 |

User.where(email: "alice@example.com").or(User.where(department_id: 1)) | ALL | NULL | 20168 |

User.where(age: 18..) | ALL | NULL | 20197 |

User.where(age: 66..) | range | index_users_on_age_and_name | 800 |

列に関数をかけると、インデックスは使われません。インデックスが持っているのは email の値で、LOWER(email) の値ではないからです。MySQL 8.4 では式の値をインデックスにできます（関数インデックス）。add_index :users, "(lower(email))", name: "index_users_on_lower_email" で作ると、同じ式の条件で ref になりました。インデックスを使うには、WHERE に同じ式を書きます。

文字列を比べるときの規則を照合順序と呼びます。検証した表の照合順序（MySQL 8.4 の既定の utf8mb4_0900_ai_ci）は大文字と小文字を区別しないので、User.where(email: "ALICE@example.com") も alice@example.com の行を返し、計画は ref でした。大文字と小文字を区別しない比較のために LOWER を使う必要は、MySQL では通常ありません。実行欄の SQLite の = は大文字と小文字を区別し、同じ条件で0行でした。

LIKE は、パターンが % や _ で始まらない定数なら、インデックスで範囲を読めます。先頭が % だと、どこから読めばよいか決まらないので、全件の走査になります。SQLite の LIKE は既定で大文字と小文字を区別しないので、通常の（区別する）インデックスは LIKE 'alice%' にも使われず、実行欄では SCAN users でした。

文字列の列を数値と比べると、値の変換が要るので、インデックスを使えないことがあります。email = 0 は key が NULL でした。Rails の where(email: 0) は値を列の型（文字列）に変換するので、このずれは主に SQL を文字列で書いたときに起きます。

OR でつないだ条件の片方の列にインデックスが無いと、表全体を読みます。両方の列にインデックスがあると、MySQL は2つのインデックスの結果を合わせる計画（type が index_merge）を選ぶことがあり、email と age の OR ではそうなりました。

一致する行が表の大部分になる条件では、インデックスがあっても全件の走査が選ばれます。age が 18 以上の行は全行なので ALL、66 以上の行は 800 行なので range でした。ALL のときも possible_keys にはインデックスが出ていて、使えるのに使わなかったことがわかります。

どれも、インデックスを足す前に explain で key と rows を確かめれば見つけられます。遅い要求の中から時間のかかる SQL を探す手順は 第34章「時間のかかる場所をログから探す」 で扱います。

## SQL Sandbox で JOIN・集計・インデックスの SQL を試す（sandbox）

最後の実行欄は決まったレッスンを持たない自由入力の欄（SQL Sandbox）で、第17章・第18章 とこの章の SQL を続けて試せます。この章の実行欄は SQL の教材「RailsエンジニアのためのSQL/データベース」の実行欄を本書の章の中に置いたもので、SQL の実行には sql.js（ブラウザー上で動く SQLite。この実行欄の SQLite は 3.49.1）を使っています。

SQL Sandbox

使い方

入力欄に SQL を書き、「実行 · Ctrl + Enter」を押すか、Ctrl + Enter（Mac では ⌘ + Enter）で実行します。; で区切った複数の文は順に実行し、途中の文でエラーになっても、それより前の文は取り消しません。結果は先頭の200行まで表示します。

Example の選択欄には全件の SELECT、JOIN（LEFT・INNER・CROSS）、WHERE と HAVING、Subquery（WHERE IN・FROM 内・相関 EXISTS）、この章の Index・Composite Index・EXPLAIN のサンプルが入っています。選んで「サンプルSQL挿入」を押すと、入力欄に入ります。

「SQLリセット」は入力欄を空にするだけです。「サンプルDB初期化」は departments・users・orders・accounts の4つの表を最初の行に戻し、作ったインデックスや追加した行を消します。この操作は同じページのほかの実行欄にも反映されます。

実行すると、結果の表、SQL の構造、論理的な処理の順、JOIN の対応図、グループのメンバー、Subquery の内側の結果、EXPLAIN、表・Schema・Index の一覧が表示されます。

試すとよい SQL

次の3つは、ここまでの節の内容を確かめる例です。どれも 8 行のサンプル DB に「Generate 10,000 rows」で行を加え、10,008 行にした状態で試しました。

1. JOIN の相手の列にインデックスを作る

LEFT JOIN のサンプル（users を左に、orders を右に置く）の計画は、SCAN u と SEARCH o USING INDEX idx_orders_user_id (user_id=?) LEFT-JOIN になりました。users を1行ずつ読み、その id で orders をインデックスから探します。Rails の t.references :user が orders.user_id に作るインデックスと同じものです。

2. GROUP BY の計画

結果は SCAN users と USE TEMP B-TREE FOR GROUP BY の2行で、department_id ごとにまとめるための一時 B-tree が出ます。CREATE INDEX idx_users_department_id ON users(department_id); を実行してから同じ SQL を実行すると、SCAN users USING COVERING INDEX idx_users_department_id の1行になります。インデックスは department_id の順に並んでいるので、同じ値の行を順に数えるだけで済みます。

3. ANALYZE で統計を作ると計画が変わる

SELECT の後で ANALYZE を実行すると、実行計画の欄は監視中の SELECT の計画を取り直し、Before に SCAN users、After に SEARCH users USING INDEX idx_users_age_name (ANY(age) AND name=?) を表示します。CREATE INDEX と SELECT を一度に実行すると、CREATE INDEX IF NOT EXISTS の解析に失敗して、実行計画の欄が SELECT に切り替わらないことがあるので、1文ずつ実行します。age の値は51種類で、ほとんどの値に約200行ある、という統計から、SQLite は age の値ごとに name を探す skip-scan を選びました。複合インデックスの節で見た MySQL の Skip Scan と同じ考え方です。統計は「サンプルDB初期化」で消えます。

学習用の範囲と制限

SQL を実行するのは SQLite です。MySQL とは型、照合順序（文字列の比べ方）、関数、AUTO_INCREMENT、GROUP BY の制約（MySQL の ONLY_FULL_GROUP_BY）、DDL（CREATE TABLE など表の構造を変える文）の暗黙の COMMIT などが違うので、実行欄の結果が MySQL でも同じになるとは限りません。

SQL の構造の解析には MySQL の構文の解析器を使っています。EXPLAIN QUERY PLAN や CREATE INDEX IF NOT EXISTS のように、SQLite では実行できても解析に失敗する SQL があります。解析に失敗しても SQL の実行は止めません。

論理的な処理の順の表示は解析結果から作った SELECT を段階ごとに実行し直したもので、DB が実際に処理した順の記録ではありません。複数の文を実行したときは、最後の SELECT を、すべての文を実行した後の状態で表示します。段階の表示は基本的な SELECT が対象で、CTE・UNION・ウィンドウ関数は最終結果と EXPLAIN だけを表示します。

表示する行には上限があります（結果は200行、段階の表示は40行、JOIN の対応は30行、グループの図は先頭200行から最大20グループ・各6行）。集計そのものは DB が全行で計算します。

sql.js はブラウザーのメインスレッドで動きます。表示の上限は計算量の上限ではないので、大きな CROSS JOIN、重い並べ替え、再帰の SQL などを実行すると、終わるまでブラウザーが操作を受け付けなくなることがあります。中断するボタンはありません。

BEGIN・COMMIT・ROLLBACK は SQLite の1つの接続の中で動きます。2つのトランザクションの同時実行は 第20章 のシミュレーターで扱います。

データはメモリー上にあり、ページを再読み込みすると、作った表・インデックス・追加した行は消えます。

## まとめ（summary）

インデックスは表とは別に、列の値と行の位置の組を値の順に並べたデータです。並んでいるので二分探索で位置を決められ、全件の走査より読む行を減らせます。

インデックスでの探索は、インデックスで位置を探す段階と表の行を読む段階に分かれます。一致する行が表の大部分なら、全件の走査のほうが速いことがあります。

Rails では add_index :users, :email でインデックスを作り、名前は index_users_on_email になります。unique: true で一意インデックスになり、t.references は外部キーの列のインデックスも作ります。

インデックスは容量を使い、INSERT・UPDATE・DELETE のたびに更新されます。測定では、2つのインデックスで 200,000 行の INSERT の時間が約1.8倍になりました。

複合インデックスは CREATE INDEX や add_index の配列に書いた列の順で並び、先頭の列から連続した条件で使われます。後ろの列だけの条件では通常使われず、例外として Skip Scan があります。

SQLite の SCAN・SEARCH・USING COVERING INDEX・USE TEMP B-TREE は、MySQL の ALL・ref や range・Using index・Using filesort などにおおよそ対応します。計画を選ぶ仕組みは DB ごとに違います。

explain は SQL を実行して送った SQL を集め、SQL ごとに EXPLAIN を実行します。explain(:analyze) は EXPLAIN ANALYZE で、見積もりと実際の行数・時間を比べられます。

関数をかけた列、先頭が % の LIKE、型の違う比較、インデックスの無い列との OR では、インデックスが使われないことがあります。key と rows で確かめます。
