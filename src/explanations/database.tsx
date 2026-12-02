import { ChapterLink, Code } from '../components/content'
import { guide, primarySource, type Explanations } from './shared'

export const explanation11: Explanations = {
  sources: [
    primarySource('SHOW COLUMNS Statement', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/show-columns.html', 'MySQL 8.4'),
    primarySource('class Class（new・allocate）', 'Ruby Documentation', 'https://docs.ruby-lang.org/en/4.0/Class.html', 'Ruby 4.0'),
    primarySource('ActiveRecord::Enum', 'Rails API', 'https://api.rubyonrails.org/v8.1/classes/ActiveRecord/Enum.html', 'Rails 8.1'),
    primarySource('ActiveModel::Dirty', 'Rails API', 'https://api.rubyonrails.org/v8.1/classes/ActiveModel/Dirty.html', 'Rails 8.1'),
  ],
  sections: {
    overview: cite => <>
      <p>
        「テーブルに対応するモデルのクラス」の節で見たとおり、Article のインスタンスは articles テーブルの1行を表し、title などの属性でその行の列の値を返します。
        published の列の型が tinyint(1) であることは全部の記事で同じですが、published の値は記事ごとに違います。
        この2つの情報をクラスとインスタンスのどちらが持つかを、デモで確かめました。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`Article.columns_hash["published"].sql_type   # => "tinyint(1)"
Article.attribute_types["published"].class   # => ActiveModel::Type::Boolean
a = Article.find(5)
b = Article.find(3)
a.published              # => true
b.published              # => false
a.persisted?             # => true（データベースに保存済み）
Article.new.persisted?   # => false`} />
      <p>
        columns_hash は列の名前ごとに列の情報を返し、attribute_types は属性ごとの型を返します。どちらも Article クラスに対して呼ぶメソッドです。
        published の値と、保存済みかどうか（persisted?）は、インスタンスごとに違う値が返りました。
        全部の記事で同じ情報は Article クラスが1つだけ持ち、記事ごとに違う情報はそれぞれのインスタンスが持ちます。{cite}
      </p>
    </>,
    schema: cite => <>
      <p>
        テーブルにどんな列があり、それぞれの型が何かという構造を、テーブルのスキーマと呼びます。「articles テーブルの列と型」の節の DESCRIBE が表示したものです。
        Rails が属性メソッドを作るには列の名前が、値を変換する属性の型を決めるには列の型が必要です。そのため Rails は、モデルを最初に使うときにスキーマを読みます。
        Rails はふだん、マイグレーションのファイルや db/schema.rb を読まず、動いているデータベースに問い合わせてスキーマを読みます。MySQL では SHOW FULL FIELDS という SQL を使います。
      </p>
      <Code lang="text" title="mysql コマンドで実行" code={`mysql> SHOW FULL FIELDS FROM articles WHERE Field IN ('id', 'title', 'published');
+-----------+--------------+--------------------+------+-----+---------+----------------+---------------------------------+---------+
| Field     | Type         | Collation          | Null | Key | Default | Extra          | Privileges                      | Comment |
+-----------+--------------+--------------------+------+-----+---------+----------------+---------------------------------+---------+
| id        | bigint       | NULL               | NO   | PRI | NULL    | auto_increment | select,insert,update,references |         |
| title     | varchar(255) | utf8mb4_0900_ai_ci | YES  |     | NULL    |                | select,insert,update,references |         |
| published | tinyint(1)   | NULL               | YES  |     | NULL    |                | select,insert,update,references |         |
+-----------+--------------+--------------------+------+-----+---------+----------------+---------------------------------+---------+
3 rows in set (0.01 sec)`} />
      <p>
        DESCRIBE と同じ項目に加えて、文字列の比べ方（Collation）、使える操作（Privileges）、列の説明（Comment）が返ります。Rails はこの結果から列の名前・型・既定値などを読み取ります。
        読んだスキーマはメモリーに保存しておき、次からは問い合わせずに使います。一度読んだ結果を保存して使い回すことをキャッシュと呼び、保存したスキーマをスキーマキャッシュと呼びます。{cite}
      </p>
    </>,
    instantiate: cite => <>
      <p>
        Article.find(3) は SELECT を送り、返ってきた行から Article のインスタンスを作ります。インスタンスになる前の検索結果がどんな形かを見るために、Active Record のモデルを通さずに同じ SELECT を送りました。
        <code>with_connection</code> はデータベースとの接続を1つ借りてブロックに渡すメソッドで、<code>select_all</code> はその接続で SQL を送り、検索結果を列名と値の組として返すメソッドです。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`rows = ActiveRecord::Base.with_connection do |connection|
  connection.select_all("SELECT id, title, published FROM articles WHERE id = 3")
end
rows.class   # => ActiveRecord::Result
rows.to_a    # => [{"id" => 3, "title" => "記事3", "published" => 0}]`} />
      <p>
        published は MySQL の値の 0 のままで、まだ Article のインスタンスでもありません。Article.find(3) などは、この1行の値から Article のインスタンスを作ります。
        このとき、行の値に加えて「データベースから読んだ、保存済みの行である」という状態も設定します（persisted? が true になる）。
        Article.new で作る保存前のインスタンスとは状態が違うので、Rails は new を使わずに別の手順でインスタンスを作ります。
      </p>
      <p>
        Ruby の new はオブジェクトの領域を確保する allocate を呼んでから、そのオブジェクトの initialize を呼んで初期化します。このあと引用する Rails のコードは allocate を直接呼ぶので、領域の確保だけが行われ、initialize は呼ばれません。{cite}
      </p>
    </>,
    types: cite => <>
      <p>
        同じ値でも、MySQL と Ruby では表し方が違います。id が 3 と 5 の記事を、mysql コマンドと Rails で読み比べました。
      </p>
      <Code lang="text" title="mysql コマンドと bin/rails runner で実行" code={`mysql> SELECT id, published, status, price, published_at FROM articles WHERE id IN (3, 5);
+----+-----------+--------+--------+----------------------------+
| id | published | status | price  | published_at               |
+----+-----------+--------+--------+----------------------------+
|  3 |         0 |      2 | 160.23 | NULL                       |
|  5 |         1 |      1 | 853.05 | 2026-10-21 07:53:47.260464 |
+----+-----------+--------+--------+----------------------------+
2 rows in set (0.00 sec)

a = Article.find(5)
a.published         # => true
a.price             # => 0.85305e3
a.price.class       # => BigDecimal
a.published_at      # => 2026-10-21 07:53:47.260464000 UTC +00:00
a.published_at.class                        # => ActiveSupport::TimeWithZone
Article.new(views_count: "12").views_count  # => 12`} />
      <p>
        MySQL の 1 は Ruby の true になりました。decimal(10,2) の 853.05 は BigDecimal（小数を誤差なく扱う Ruby のクラス）になり、0.85305e3（0.85305 × 10³）と表示されています。
        datetime(6) の日時は、タイムゾーンの情報を持つ Rails の日時のクラス ActiveSupport::TimeWithZone になりました。フォームから届く値は "12" のような文字列ですが、整数の列の属性に代入すると整数の 12 になります。
      </p>
      <p>
        このように、値の表し方を変えることを型変換（型キャスト）と呼びます。Ruby の条件分岐では 0 も真として扱われるので、published が 0 のままだと <code>if a.published</code> は公開していない記事でも成り立ちます。true と false に変換されているので、published をそのまま条件に使えます。
      </p>
      <p>
        変換の規則は型ごとにあります。Rails は列の型をもとに、属性ごとに変換の規則を持つ型のオブジェクトを決めます。これを属性の型と呼びます。
        変換が起きるのは、データベースから読むとき・代入するとき・データベースに保存するときの3つの場面です。{cite}
      </p>
    </>,
    'attribute-api': cite => <>
      <p>
        enum はデータベースには整数を入れ、Ruby では名前で扱うための宣言です。デモの Article には <code>enum :status, {'{'} draft: 0, published: 1, archived: 2 {'}'}</code> があり、status 列の 0・1・2
        を、下書き（draft）・公開（published）・保管（archived）という名前に対応させています。「列の型と型変換」の節の最初の SELECT で見たとおり、id が 5 の記事の status は 1、id が 3 の記事は 2 です。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`Article.statuses   # => {"draft" => 0, "published" => 1, "archived" => 2}
a = Article.find(5)
b = Article.find(3)
a.status           # => "published"
b.status           # => "archived"
a.published?       # => true
Article.published.to_sql
# => "SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`status\` = 1"`} />
      <p>
        status を読むと名前の文字列が返り、published? のような名前ごとのメソッドや、Article.published のような検索条件も使えるようになります。
        データベースには 0・1・2 の整数が入っていても、コードでは "published" のように意味の分かる名前で読み書きできます。
      </p>
      <p>
        enum は次に見る attribute という宣言と同じ仕組みで、status の属性の型を置き換えています。attribute は属性の型を指定する宣言です。列の型と違う型を使うときや、テーブルに無い属性を加えるときに書きます。
        articles テーブルを使う検証用のクラスに、列の無い reading_minutes（記事を読むのにかかる分数）という整数の属性を加えました。self.table_name は、クラスが使うテーブルの名前を指定する設定です。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`class Reading11 < ApplicationRecord
  self.table_name = "articles"
  attribute :reading_minutes, :integer, default: 3
end

r = Reading11.find(5)
r.reading_minutes          # => 3
r.reading_minutes = "10"
r.reading_minutes          # => 10
Reading11.column_names.include?("reading_minutes")   # => false`} />
      <p>
        reading_minutes は列が無いので保存されませんが、既定値の 3 が入り、代入した "10" は整数の 10 に変換されました。列のある属性と同じように、型変換と既定値が働いています。{cite}
      </p>
    </>,
    dirty: cite => <>
      <p>
        取得した記事の title に新しい値を代入しても、その時点ではデータベースは変わりません。データベースに書き込むのは save を呼んだときです。
        ActiveRecord は読み込んだときの値と今の値の両方を覚えていて、どの属性が変わったかを返せます。データベースは書き換えずに確かめました。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`a = Article.find(5)
a.changed?            # => false
a.title = "記事5（改）"
a.changed?            # => true
a.title_was           # => "記事5"
a.changes             # => {"title" => ["記事5", "記事5（改）"]}
a.restore_attributes  # 代入した値を取り消す
a.changed?            # => false`} />
      <p>
        title_was は代入する前の値を、changes は変わった属性ごとに「元の値と今の値」を返します。このように変更を記録する仕組みを変更の追跡（Dirty）と呼びます。
        save は変わった列と、Rails が自動で更新する列（updated_at など）だけを UPDATE に入れます。保存した後は、何を保存したかを saved_changes で確かめられます。{cite}
      </p>
    </>,
  },
}

export const explanation12: Explanations = {
  sources: [
    guide('active_record_querying', 'Active Record Query Interface'),
    primarySource('Working with NULL Values', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/working-with-null.html', 'MySQL 8.4'),
    primarySource('Pattern Matching', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/pattern-matching.html', 'MySQL 8.4'),
    primarySource('How MySQL Uses Indexes', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/mysql-indexes.html', 'MySQL 8.4'),
    primarySource('Server Status Variables（Handler_read_*）', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/server-status-variables.html', 'MySQL 8.4'),
  ],
  sections: {
    lazy: cite => <>
      <p>
        「where・order・limit をつなげて書く」の節で見たとおり、<code>Article.where(...)</code> や <code>Article.all</code> は Relation を返します。
        Relation は「articles テーブルから、どの条件で、どの順に、何行を取り出すか」を覚えておくオブジェクトです。SQL を MySQL に送るのは、each や to_a で記事そのものが必要になったときです。{cite}
      </p>
      <p>
        SQL が送られる時点は、ログを読むときと、例外の発生場所を調べるときに関係します。コントローラーのアクションに{' '}
        <code>@articles = Article.where(author_id: 3).order(views_count: :desc)</code> と書いても、この行では SQL は送られません。ビューの{' '}
        <code>@articles.each</code> で初めて送られるので、ログの Article Load の行は、ビューを描画している間に出ます。<code>where("veiws_count &gt; 900")</code>{' '}
        のように列の名前をつづり間違えた場合の例外も、<code>where</code> の行ではなく、SQL を送る <code>each</code> の行で発生します。
      </p>
    </>,
    values: cite => <>
      <p>
        「where・order・limit をつなげて書く」の節では、r3 を作った後も r1 の SQL は WHERE だけのままでした。条件を足すたびに新しい Relation ができるので、共通の条件から複数の検索を作れます。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`base   = Article.where(status: :published)
newest = base.order(published_at: :desc)
oldest = base.order(published_at: :asc)
[base.order_values.size, newest.order_values.size]   # => [0, 1]`} />
      <p>
        order_values は、Relation が覚えている並べ方の一覧です。newest に order を加えても、base には並べ方が加わっていません。
        もし order が base 自身を書き換えるなら、後から作った oldest には、大きい順と小さい順の2つの並べ方が入ってしまいます。
        本文では複製を作る spawn と、複製に条件を書き込む where! を見ます。{cite}
      </p>
    </>,
    arel: cite => <>
      <p>
        SQL の文字列をつなぎ合わせて条件を作ると、括弧の位置、値の囲み方、データベースごとの書き方の違いを、呼び出す側で気にする必要があります。
        Arel は SQL の部品（テーブル、列、比較、AND など）を Ruby のオブジェクトで表すライブラリで、Article.arel_table から使えます。
        title が 'Ruby' で published が真、という条件を Arel で組み立てました。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`t = Article.arel_table                      # Arel::Table
cond = t[:title].eq("Ruby").and(t[:published].eq(true))
cond.class                     # => Arel::Nodes::And
cond.children.map(&:class)     # => [Arel::Nodes::Equality, Arel::Nodes::Equality]
cond.children[0].left.name     # => "title"
cond.children[0].right.value   # => "Ruby"
Article.where(cond).to_sql
# => "SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`title\` = 'Ruby' AND \`articles\`.\`published\` = TRUE"`} />
      <p>
        eq は「等しい」の比較（Equality）を、and は AND（And）を表すオブジェクトを作ります。And は2つの Equality を子として持ち、1つ目の Equality は左辺に列の title を、右辺に値の "Ruby" を持ちます。
        このように、オブジェクトが子のオブジェクトを持ち、その子がさらに子を持つ形を木構造と呼びます。木の中の1つ1つのオブジェクトを節点（ノード）と呼び、SQL の文を木構造で表したものを構文木と呼びます。
        where に構文木を渡すと、Rails はそれを SQL の文字列にしました。構文木から SQL の文字列を作る処理は、本文の後半で扱います。{cite}
      </p>
    </>,
    load: cite => <>
      <p>
        「where・order・limit をつなげて書く」の節で見たとおり、Relation は each や to_a で中身が必要になったときに SQL を送り、結果を受け取ると loaded? が true になります。
        このとき Rails は次の3つを順に行います。
      </p>
      <ol>
        <li>Relation の条件から SQL の文字列を作る（「Arel の構文木と SQL」の節の build_arel と visitor）</li>
        <li>SQL を MySQL に送り、結果の行を受け取る</li>
        <li>受け取った行から Article のインスタンスを作る（<ChapterLink n={11} section="instantiate" /> で見た instantiate_instance_of）</li>
      </ol>
      <p>
        この節では、3つの処理を Relation のどのメソッドが受け持つかをソースで追います。どのメソッドの中で SQL が送られるかが分かると、ログに出た SQL と、それを送ったコードを結びつけやすくなります。
        主なメソッドの役割は次のとおりです。{cite}
      </p>
      <ul>
        <li>records：each や to_a から呼ばれ、load を呼んでから、読み込んだ記事の配列を返す</li>
        <li>load：読み込み済みかを調べ、まだなら exec_queries を呼んで、結果を @records に保存する</li>
        <li>exec_queries：exec_main_query で行を受け取り、instantiate_records で行からインスタンスを作る</li>
        <li>exec_main_query：接続を借り、SQL の文字列を作って MySQL に送る（実際の作業は、ここから呼ぶ select_all などが行う）</li>
      </ul>
    </>,
    conditions: cite => <>
      <p>
        WHERE の条件には、<code>=</code> のほかに次の書き方があります。デモの articles テーブルで、それぞれの条件に合う行の数を数えました。
      </p>
      <Code lang="text" title="mysql コマンドで実行（-- の後ろは COUNT(*) の結果）" code={`SELECT COUNT(*) FROM articles WHERE id IN (1, 2, 3);                   -- 3
SELECT COUNT(*) FROM articles WHERE views_count BETWEEN 100 AND 200;   -- 974
SELECT COUNT(*) FROM articles WHERE title LIKE '記事1%';               -- 1111
SELECT COUNT(*) FROM articles WHERE published_at IS NULL;              -- 3989
SELECT COUNT(*) FROM articles WHERE published_at = NULL;               -- 0`} />
      <p>
        IN は列の値が並べた値のどれかに一致する行を、BETWEEN 100 AND 200 は100以上200以下の行を選びます。LIKE は文字列の形で選ぶ条件で、% は0文字以上の任意の文字列を表すので、'記事1%' は「記事1」で始まる title に合います。
        OR はどちらかの条件に合う行を選びます。
      </p>
      <p>
        published_at = NULL に合う行が0件なのは、= で NULL と比べた結果が真にも偽にもならないためです。NULL との比較と、where に nil を渡すと IS NULL になることは
        <ChapterLink n={35} section="where-rails" /> で扱いました。{cite}
      </p>
    </>,
    delegation: cite => <>
      <p>
        「where・order・limit をつなげて書く」の節で見た recent のように、scope はよく使う検索条件に名前を付ける宣言です。
        デモの Article では、enum :status が published という名前の検索条件（WHERE status = 1）も作ります。そのため Article.published.recent は「公開済みの記事を新しい順に」並べる Relation になり、各呼び出しが Relation を返すので、さらに where や limit を続けられます。
      </p>
      <Code lang="ruby" title="bin/rails runner で実行" code={`Article.published.recent.limit(5).to_sql
# => "SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`status\` = 1
#     ORDER BY \`articles\`.\`published_at\` DESC LIMIT 5"`} />
      <p>
        recent は Article クラスに定義されたメソッドですが、ここでの呼び出し先は published が返した Relation です。
        Relation が受け取った呼び出しを Article.recent にそのまま渡すと、recent の中の order は条件の無い Article.all から始まるので、published の条件が失われます。Rails はクラスのメソッドを実行している間だけ、呼び出し元の Relation の条件を引き継がせる仕組み（scoping）を使って、条件を保ちます。{cite}
      </p>
    </>,
    'query-cache': cite => <>
      <p>
        キャッシュは一度取り出した結果を保存しておき、同じものがもう一度必要になったときに、保存した結果を返す仕組みです。データベースに問い合わせる回数が減るぶん、早く応答できます。
        その代わり、保存した後にデータベースの値が変わると、保存した結果は古くなります。
      </p>
      <p>
        Rails のクエリキャッシュは結果を保存しておく期間を1件のリクエストの処理の間に限っています。
        Rails はリクエストを処理する前と後に決まった処理を実行し、この仕組みを Executor と呼びます（<ChapterLink n={8} section="executor" />）。
        処理の前に呼ばれる run でクエリキャッシュを有効にし、処理の後に呼ばれる complete で保存した結果を捨てます。
        たとえばビューの2か所で同じ Article.find(1) を呼ぶと、2回目は SQL を送らずに保存した結果を使います。
        本文の接続プールはデータベースとの接続をためておき、使い回す仕組みです（<ChapterLink n={15} section="pool" />）。{cite}
      </p>
    </>,
    explain: cite => <>
      <p>
        索引（インデックス）の無い列で探すと、MySQL は表の先頭の行から最後の行まで読み、1行ずつ条件を確かめます（全件走査）。索引があれば、条件の値の位置から読み始め、条件に合う範囲だけを読めます。
        索引の並び方と全件走査との違いは <ChapterLink n={37} section="what-is-index" /> で扱いました。
      </p>
      <p>
        デモの articles テーブルには author_id の索引があり、title には索引がありません。MySQL が行を読んだ回数を数える状態変数（Handler_read_ で始まる値）を FLUSH STATUS で0に戻してから、それぞれの列で検索しました。
      </p>
      <Code lang="text" title="mysql コマンドで実行（FLUSH STATUS の行を省略。SELECT の結果は -- の後ろに書き、SHOW SESSION STATUS は2つの値だけを表示）" code={`mysql> SELECT COUNT(*) FROM articles WHERE author_id = 3;     -- 482
mysql> SHOW SESSION STATUS LIKE 'Handler_read%';
| Handler_read_next     | 482   |
| Handler_read_rnd_next | 0     |

mysql> SELECT COUNT(*) FROM articles WHERE title = '記事5';   -- 1
mysql> SHOW SESSION STATUS LIKE 'Handler_read%';
| Handler_read_next     | 0     |
| Handler_read_rnd_next | 10005 |`} />
      <p>
        Handler_read_next は索引の順に次の行を読んだ回数、Handler_read_rnd_next はテーブルの行を順に読んだ回数です。
        author_id の検索では索引で author_id = 3 の位置を見つけ、条件に合う482行だけを読みました。title の検索では、合う行は1件なのに、テーブルの行を約1万回読んでいます。
      </p>
      <p>
        索引はマイグレーションで作ります。デモの2つの索引は <ChapterLink n={11} section="migration" /> で見た add_reference（author_id の列と一緒に索引も作る）と add_index で作りました。
        ただし、索引があっても MySQL がそれを使うとは限りません。MySQL は SQL を受け取ると、どの索引を使い、どの順に読むかを決めてから実行します。この手順を実行計画と呼び、SQL の前に EXPLAIN を付けると、MySQL は結果の行の代わりに実行計画を返します。{cite}
      </p>
    </>,
  },
}

export const explanation13: Explanations = {
  sources: [guide('association_basics', 'Active Record Associations'), guide('active_record_querying', 'Active Record Query Interface — Eager Loading'), guide('active_record_migrations', 'Active Record Migrations')],
  sections: {
    basics: cite => <>
      <p>
        関連は、2つのモデルのつながりを <code>has_many</code> や <code>belongs_to</code> でモデルのクラスに宣言したものです（<ChapterLink n={13} section="join">「関連の宣言と JOIN の条件」の節</ChapterLink>）。
        関連を宣言するのは、相手の行を読むたびに外部キーの値を条件に書かなくて済むようにするためです。
        たとえば記事の著者を読むとき、関連が無ければ <code>Author.find(article.author_id)</code> と書きます。著者が書いた記事を読むなら <code>Article.where(author_id: author.id)</code> です。
        関連を宣言すると、同じ読み込みを <code>article.author</code>、<code>author.articles</code> と書けます。関連を通して記事を作れば、author_id の値も Rails が入れます。{cite}
      </p>
    </>,
    objects: cite => <>
      <p>
        <code>article.comments</code> を呼んだとき、Rails は2種類の情報を使います。
        1つは、相手のモデルが Comment で、外部キーの列が article_id だという関連の定義です。これは <code>has_many :comments</code> の1行から決まり、どの記事でも同じです。
        もう1つは、その記事のコメントをすでに読み込んだか、読み込んだならどのコメントかという状態です。これは記事ごとに違います。
        そこで Rails は、関連の定義はクラスに1つ、読み込みの状態はレコードごとに1つ、別々のオブジェクトとして持ちます。{cite}
      </p>
    </>,
    preload: cite => <>
      <p>
        記事を先に取得すると、必要な author_id の一覧が分かります。
        その id に一致する著者を1回の SELECT で取得し、id で対応付けて各記事の author に入れておけば、著者ごとの問い合わせを避けられます。
        SQL の <code>IN (...)</code> は、指定した複数の値のどれかに一致するという条件です。
      </p>
      <p>
        preload は、この手順で関連を読む方法です。記事を読む SQL と著者を読む SQL は別々で、この例では合わせて2回です。
        どの記事にどの著者を入れるかという対応付けも、preload の処理に含まれます。{cite}
      </p>
    </>,
    'eager-load': cite => <>
      <p>
        <ChapterLink n={36} section="join" /> で見たとおり、JOIN は ON の条件に合う行どうしをつないだ結果を1回の SELECT で返します。
        LEFT OUTER JOIN は相手の無い行も残し、相手の列を NULL にします。
        eager_load はこの LEFT OUTER JOIN を使い、記事の列と著者の列を同じ結果の行で受け取ります。
        そのため、著者のいない記事も、著者の列が NULL の行として結果に残ります。{cite}
      </p>
    </>,
    joins: cite => <>
      <p>
        著者名などの条件で記事を絞るために JOIN する場合、画面に表示するのは記事の列だけでよいことがあります。
        一方、後で <code>article.author.name</code> を表示するなら、著者のレコードも読み込んでおく必要があります。
        絞り込みに相手のテーブルを使うことと、関連として使える状態に読み込んでおくことは、別の目的です。
        JOIN を使ったというだけで N+1 が無くなるとは限らないので、後で関連を参照したときに SQL が増えないかを確かめます。{cite}
      </p>
    </>,
  },
}

export const explanation14: Explanations = {
  sources: [guide('active_record_validations', 'Active Record Validations'), guide('active_record_callbacks', 'Active Record Callbacks')],
  sections: {
    'call-chain': cite => <>
      <p>
        「保存する前に値を検証する」と「保存の前後に処理を足すコールバック」の節で見たとおり、save を1回呼ぶと、検証、コールバック、SQL の送信が決まった順に実行されます。
        INSERT の前後の BEGIN と COMMIT は、保存の変更をまとめて確定するトランザクションの SQL で、途中で失敗すれば ROLLBACK で取り消します（<ChapterLink n={38} section="transaction" />）。
      </p>
      <p>
        Rails はこれらを1つの大きな save に書かず、機能ごとのモジュールに同じ名前の save を定義し、super でつないでいます。
        super は ancestors（メソッドを探す順に並べたクラスとモジュールの一覧）で次にある、同じ名前のメソッドを呼びます（<ChapterLink n={3} section="super" />）。小さな例で確かめます。
      </p>
      <Code lang="ruby" title="super_chain.rb と実行結果（Ruby 4.0.9）" code={`class Base
  def save
    puts "  SQL を送る"
    true
  end
end

module Validations
  def save
    puts "  検証する"
    super
  end
end

module Transactions
  def save
    puts "  BEGIN"
    result = super
    puts "  COMMIT"
    result
  end
end

class Record < Base
  include Validations
  include Transactions
end

p Record.ancestors.take(4)  # => [Record, Transactions, Validations, Base]
p Record.new.save
#   BEGIN
#   検証する
#   SQL を送る
#   COMMIT
# => true`} />
      <p>
        後から include した Transactions が ancestors の前のほうにあるので、先に呼ばれます。
        Transactions の save が BEGIN を出して super を呼ぶと Validations の save が呼ばれ、そこからさらに super で Base の save が呼ばれます。Base から戻った後に COMMIT が出ました。
        ActiveRecord の save も、同じ形でモジュールを順にたどります。{cite}
      </p>
    </>,
    'callback-order': cite => <>
      <p>
        「保存の前後に処理を足すコールバック」の節で見た before_ と after_ のほかに、around_ で始まるコールバックがあります。
        around のコールバックは対象の処理を自分の中から呼ぶメソッドです。次の例では、yield の行で保存の処理が実行されるので、前と後の両方を1つのメソッドで扱えます。
        yield を呼ばなければ、その先の処理には進みません。
      </p>
      <Code lang="ruby" title="around_save の書き方" code={`around_save :log_around

def log_around
  puts "around_save（前）"
  yield            # ここで保存の処理が進む
  puts "around_save（後）"
end`} />
      <p>
        保存は、検証する段階、新規作成なら INSERT・更新なら UPDATE を送る段階、トランザクションを COMMIT で確定する段階の順に進みます。
        after_save は INSERT か UPDATE を送った後に呼ばれ、after_commit は COMMIT の後に呼ばれます。
        同じ「後」でも、after_save の時点の変更はまだ ROLLBACK で取り消される可能性があり、after_commit の時点の変更は確定しています。
        次の記録で、各コールバックがこの3つの段階のどこで呼ばれるかを確かめます。{cite}
      </p>
    </>,
    validations: cite => <>
      <p>
        「保存する前に値を検証する」の節で見たとおり、<code>validates</code> は検証の規則を登録する宣言で、規則は valid? や save のときに確かめられます。
        規則を書いた時点でレコードを調べるわけではありません。
        この節では検証の中で SQL を実行する規則と、型変換の前の値を調べる規則を見ます。
      </p>
      <p>
        belongs_to の存在の検証は、外部キーが指す相手の行が本当にあるかを、相手のテーブルを SELECT して確かめます（<ChapterLink n={13} section="basics" />）。
        型変換はフォームから文字列で届いた値を、列の型に合わせて整数や日時に変えることです（<ChapterLink n={11} section="types" />）。{cite}
      </p>
    </>,
    uniqueness: cite => <>
      <p>
        著者のメールアドレスのように、ほかの行と同じ値になってはいけない列があります。
        一意性の検証は、保存する前に同じ値の行がすでにないかを調べ、あれば検証エラーにする規則です。
      </p>
      <p>
        ただし、「同じメールアドレスがないかを調べる」ことと「同じメールアドレスを保存させない」ことは、同時に処理が進む場合には一致しません。
        たとえば、同じメールアドレスの登録の要求 A と B がほぼ同時に届いたとします。
        A と B がどちらも先に存在を確かめ、どちらも「まだない」と判断した後に、それぞれ保存することがあり得ます。
        1件ずつ順に試す確認ではこの重なりが起きないので、問題は見つかりません。
      </p>
      <p>
        この重複を DB の側で防ぐのが一意の索引です。
        索引（インデックス）は、列の値から行をすばやく探すために DB が作るデータです（<ChapterLink n={37} section="what-is-index" />）。
        索引を作るときに一意（unique）を指定すると、DB は同じ値を持つ2行目の INSERT や UPDATE を拒否します。これを一意の索引（一意インデックス）と呼びます。
        デモの authors テーブルの email 列に付いている index_authors_on_email が、一意の索引の例です。
      </p>
      <p>
        モデルの一意性の検証は、利用者に検証エラーを返すために使えます。
        同じ値の保存を確実に防ぐのは、DB 側の一意の索引です。
        アプリ側の確認だけで一意性を保証できないのは、確認してから保存するまでの間に、別の処理が同じ値を保存できるからです。{cite}
      </p>
    </>,
    'after-commit': cite => <>
      <p>
        DB の変更は ROLLBACK で取り消せますが、外部へ送ったメールを DB の操作で取り消すことはできません。
        たとえば保存の直後にメールを送り、その後に同じトランザクションの中で処理が失敗すると、DB には保存が残らず、メールだけが送信済みになります。
        保存の後にメールの送信のような外部への処理を行うときは、SQL を送った時点と、変更が COMMIT で確定した時点を区別します。
      </p>
      <p>
        after_commit は、DB の変更が確定した後に呼ばれるコールバックです。
        ただし、そこで行う外部への処理が成功することまで、DB が保証するわけではありません。
        保存が確定していることは after_commit の中で前提にできますが、外部への処理が失敗したときに記録や再試行をどうするかは、別に設計する必要があります。{cite}
      </p>
    </>,
  },
}

export const explanation15: Explanations = {
  sources: [primarySource('Active Record Transactions', 'Ruby on Rails API', 'https://api.rubyonrails.org/v8.0/classes/ActiveRecord/Transactions/ClassMethods.html', 'Rails 8.0'), primarySource('Active Record Connection Pool', 'Ruby on Rails API', 'https://api.rubyonrails.org/v8.0/classes/ActiveRecord/ConnectionAdapters/ConnectionPool.html', 'Rails 8.0'), guide('active_record_querying', 'Active Record Query Interface — Locking'), primarySource('SET TRANSACTION Statement', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/set-transaction.html', 'MySQL 8.4'), primarySource('EXPLAIN Output Format', 'MySQL 8.4 Reference Manual', 'https://dev.mysql.com/doc/refman/8.4/en/explain-output.html', 'MySQL 8.4')],
  sections: {
    transaction: cite => <>
      <p>
        注文を保存して在庫を減らすときは、両方が成功した場合に変更を確定します。途中で失敗した場合は、注文と在庫への変更を取り消します。この範囲を Ruby のコードで指定するのが <code>transaction do … end</code> です（<ChapterLink n={38} section="transaction" />）。
        Rails は同じ接続でこの範囲の SQL を実行します。MySQL が処理する範囲を <code>BEGIN</code> で始め、<code>COMMIT</code> で確定するか、<code>ROLLBACK</code> で取り消します。
      </p>
      <p>
        開始した範囲を意図的に取り消すには <code>ActiveRecord::Rollback</code> を発生させます。Rails はこの例外を捕まえ、呼び出し元では通常どおり次の行から実行を続けます。入れ子のブロックを使う場合は、内側がどのトランザクションで処理されるかによって、取り消される範囲が変わります。{cite}
      </p>
    </>,
    nested: cite => <>
      <p>
        注文を作る処理から、明細を保存するメソッドを呼び出すとします。両方のメソッドが <code>transaction</code> を使うと、ブロックが入れ子になります。
        Rails の通常の呼び出しでは、外側のブロックを開始したトランザクションで、内側の SQL も実行します。
      </p>
      <p>
        MySQL では、内側の呼び出しに <code>requires_new: true</code> を付けると、その開始時点に <code>SAVEPOINT</code> が付きます。セーブポイントは、トランザクションの途中に付ける取り消し位置です。その位置まで戻すと、内側で行った保存だけが取り消されます。外側の注文は、外側の処理が <code>COMMIT</code> した時点で確定します。{cite}
      </p>
    </>,
    isolation: cite => <>
      <p>
        注文を処理する途中で、別の接続が同じ商品の在庫を変更することがあります。処理中に在庫をもう一度読むとき、どの時点の値が見えるかを決めるのが分離レベルです。
        MySQL では READ UNCOMMITTED・READ COMMITTED・REPEATABLE READ・SERIALIZABLE の4つから選べ、既定は REPEATABLE READ です。
      </p>
      <p>
        たとえば MySQL の READ COMMITTED では、通常の <code>SELECT</code> を実行するたびに、その時点までに確定した値を読みます。REPEATABLE READ では、同じトランザクション内の通常の読み取りで、最初の読み取り時点のスナップショット（データの状態）を引き続き使います。
        分離レベルごとに読める値の違いと、スナップショットの仕組みは、<ChapterLink n={38} section="isolation" /> と同じ章の「<ChapterLink n={38} section="mvcc">MVCC：行のバージョンとスナップショット</ChapterLink>」の節で確かめました。この節では、Rails で分離レベルを指定したときの動作を見ます。{cite}
      </p>
    </>,
    optimistic: cite => <>
      <p>
        2人が同じ記事の編集画面を開き、順に保存する場面を考えます。後から保存する人は、先に保存された変更を知らないまま上書きすることがあります。楽観的ロックは、保存するときに、記事を開いた後でほかの更新があったかを確かめる仕組みです。
        行の更新回数を表す番号を読み取り時に覚えておき、保存時にデータベースの現在の番号と比べます。番号が変わっていれば、アプリケーションは例外を受け取り、最新の記事を読み直すよう利用者に伝えられます（<ChapterLink n={38} section="concurrent-updates" />）。{cite}
      </p>
    </>,
    pessimistic: cite => <>
      <p>
        残り1個の商品を2人が同時に注文したとします。在庫の行をロックしてから残数を読み、注文と在庫を更新すると、2人目は1人目の処理が終わった後の在庫を読みます。このように、読む時点で更新を待たせる方法を悲観的ロックと呼びます（<ChapterLink n={38} section="lock" />）。
        ロックを取った処理が外部サービスの応答を待ち続けると、次の注文の待ち時間も延びます。ロックを持つ範囲には、在庫を確かめて変更するために必要な処理を入れます。{cite}
      </p>
    </>,
    'lock-index': cite => <>
      <p>
        索引は、列の値から行をすばやく探すために DB が作るデータです（<ChapterLink n={37} section="what-is-index" />）。
        articles の author_id には索引があり、title にはありません。
        EXPLAIN（SQL をどう実行する予定かを MySQL に表示させる命令。<ChapterLink n={37} section="explain-rails" />）で、2つの条件を比べました。
      </p>
      <Code lang="text" title="EXPLAIN の結果から type・key・rows の列を抜き出したもの（MySQL 8.4.13）" code={`EXPLAIN SELECT * FROM articles WHERE title = '記事100';
  type: ALL   key: NULL                          rows: 9838
EXPLAIN SELECT * FROM articles WHERE author_id = 13;
  type: ref   key: index_articles_on_author_id   rows: 475`} />
      <p>
        <code>type: ALL</code> は、表のすべての行を順に調べる計画です。<code>rows</code> は実行前の見積もりです。題名で探す側は約1万行、著者の番号で探す側は索引を使って 475 行と見積もっています。
        次は <code>BEGIN</code> の後で <code>FOR UPDATE</code> を実行します。主キーの索引にあるロックを <code>data_locks</code>（MySQL が現在のロックを表示する表）で数えると、実際にどの範囲が他の更新を待たせたかが分かります（<ChapterLink n={38} section="lock" />）。
      </p>
      <Code lang="text" title="lockcount.rb の実行結果（数えた後は ROLLBACK）" code={`WHERE title = '記事100' FOR UPDATE: 一致した行 1 件、主キーで数えたロックした行 10004 行
WHERE author_id = 13 FOR UPDATE: 一致した行 475 件、主キーで数えたロックした行 475 行`} />
      <p>
        一致したのは1件でも、title で探すと表の 10,004 行すべてにロックが掛かりました。author_id で探すと、ロックが掛かったのは一致した 475 行でした。
        索引 index_articles_on_author_id の側にも、読んだ範囲にロックが掛かります。{cite}
      </p>
    </>,
    pool: cite => <>
      <p>
        「データベースとの接続」の節で見たとおり、接続を作るには SQL を1つ送るより長い時間がかかります。
        SQL のたびに接続を作って閉じる代わりに、作った接続を残しておき、スレッドに貸し出して使い回すのが接続プールです。
      </p>
      <p>
        たとえば2本まで貸せる設定で、スレッド2本がそれぞれ接続を使っているとします。3本目のスレッドは接続が返るまで待ちます（<ChapterLink n={23} section="thread" />）。この待ち時間は SQL を送る前に生じます。MySQL の中で行のロックが外れるのを待つ時間は、SQL が届いた後に生じます。{cite}
      </p>
    </>,
  },
}
