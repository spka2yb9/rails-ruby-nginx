# モデルクラスと属性

articles テーブルの1行を取り出すと、Ruby では article.title のように値を読めます。行が記事のオブジェクトに変わる過程をたどり、タイトルを書き換えてから DB に保存するまでに何が変わるかを確かめます。

- テーブルの列の定義と、記事ごとに違う属性の値を区別できる

- 取得・作成・保存のコードと、実際に送られた SQL を対応付けられる

- 数値や日時が Ruby の値に変わる時点と、保存の前後で変更内容を調べる方法を説明できる

## articles テーブルの列と型（table）

ここからは、記事を投稿する Rails アプリケーションを使います。前の章の実行欄で扱った利用者や口座の表から、記事・著者・コメントの表に題材が変わります。 Rails で article.title と書いて読める値は、データベースのテーブルの列から来ています。そこで最初に、Rails を通さずにテーブルそのものを調べます。 このアプリが使う MySQL のデータベース demo_development にどんなテーブルがあるかを、mysql コマンドで表示しました。

mysql コマンドで実行（MySQL 8.4.13。起動時の表示は省略）

articles は記事、authors は著者、comments はコメントを保存するテーブルです。schema_migrations と ar_internal_metadata は Rails が管理に使うテーブルで、「マイグレーションでテーブルを作る」の節で扱います。articles テーブルの中身を、先頭から3件だけ表示しました（SELECT の書き方は 第17章「SELECT で列を取り出す」 で扱いました）。

1行が1件の記事で、id・title などの列が記事の項目です（図 21-1）。テーブル・行・列・主キーとは何かは、第17章「データベースとテーブル」で扱いました。デモの articles テーブルには約1万行あります。1件目と2件目のタイトルは、この本のほかの節の実験で書き換えたものです。

列ごとに、入れられる値の種類（型）が決まっています。DESCRIBE で articles テーブルの列と型を表示しました。

DESCRIBE の結果では、1行が articles テーブルの1つの列を表します。Field が列の名前、Type が型です。この表に出てくる型は次のとおりです。

bigint と int：整数

varchar(255)：255文字までの文字列

text：長い文字列

datetime(6)：日時（秒の小数点以下6桁まで）

decimal(10,2)：全体で10桁、そのうち小数点以下が2桁の数

tinyint(1)：小さな整数。Rails はこの型の列を真偽値（true と false）の列として扱い、published の 1 を true、0 を false として読みます（「列の型と型変換」の節）

Null が NO の列には、値が無いことを表す NULL を入れられません。Default は、行を追加するときにその列の値を指定しなかった場合に入る値で、既定値とも呼びます。

created_at は行を作った日時、updated_at は行を最後に更新した日時を入れる列です。どちらも Null が NO で、Default もありません。この2つを省いて INSERT すると、デモの MySQL の設定ではエラーになりました（INSERT の書き方は 第17章「INSERT で行を追加する」）。

Rails のメソッドで行を追加するときは、Rails がこの2つの列に今の日時を自動で入れます。

id の Key は PRI で、id がこのテーブルの主キーであることを表します。Extra の auto_increment は、行を追加するときに id を指定しなければ、MySQL がそれまでより大きい番号を自動で入れることを表します。Rails で作るテーブルは、特に指定しなければ id という名前の主キーを持ちます。

author_id はその記事を書いた著者の id を入れる列で、authors テーブルの行を指します（第23章）。author_id と status の Key にある MUL は、その列を先頭の列とする索引があることを表します。索引は列の値から行を早く探すために作る別のデータで、インデックスとも呼びます（第19章「インデックスは列の値の順に並べた別のデータ」）。

図 21-1 articles テーブルの行と列上の SELECT と DESCRIBE の結果をもとにした模式図。列は一部だけを描いている。

## マイグレーションでテーブルを作る（migration）

テーブルは CREATE TABLE という SQL の文で作ります。Rails では SQL を直接書く代わりに、マイグレーション（migration）という Ruby のファイルにテーブルの作り方を書き、bin/rails db:migrate で実行します。 SQL を手で実行してテーブルを変えると、ほかの開発者の環境や本番環境のデータベースに同じ変更をしたかどうかを、あとから確かめられません。マイグレーションのファイルは db/migrate ディレクトリに置き、アプリケーションのコードと一緒に管理します。そのため、どの環境のデータベースにも、同じ変更を同じ順に適用できます。

デモをコピーした環境で、記事のモデルとテーブルを作り直しました。デモのデータベースを変えないように、ch11_migrate という別のデータベースを使っています。bin/rails generate model にモデルの名前と「列の名前:型」を並べて渡すと、マイグレーションのファイルとモデルのファイルが作られます。

bin/rails generate model の出力

db/migrate/20261116070447_create_articles.rb（生成されたファイル）

create_table :articles のブロックの中で、t.string :title は title という文字列の列を、t.text は長い文字列の列を、t.boolean は真偽値の列を作る指定です。t.timestamps は created_at と updated_at の2つの列を作ります。id の列は書いていませんが、create_table が主キーの id を自動で加えます。ファイル名の先頭の 20261116070447 はファイルを作った日時で、マイグレーションを区別する番号（バージョン）として使われます。rspec と factory_bot の行は、デモに入れてあるテスト用の gem がテストのファイルも作ったことを表します（第31章）。

bin/rails db:create でデータベースを作り、bin/rails db:migrate でマイグレーションを実行しました。

ログ（log/development.log）には、実行された SQL が残っていました。

log/development.log（一部を省略）

Ruby で書いた create_table が CREATE TABLE の SQL になりました。string は varchar(255) に、boolean は MySQL の boolean になり、boolean の列は MySQL の中では tinyint(1) として作られます（前の節の DESCRIBE の published）。

続く INSERT は実行したマイグレーションのバージョンを schema_migrations テーブルに記録しています。Rails はこの記録を見て、どのマイグレーションを実行済みかを判断します。db:migrate をもう一度実行すると、記録済みのマイグレーションは実行されず、何も表示されませんでした。db:migrate:status はマイグレーションごとに実行済み（up）かどうかを表示します。

新しいマイグレーションのファイルを足して db:migrate を実行すると、まだ記録されていないファイルだけが実行されます。マイグレーションを実行した後、Rails はその時点のテーブルの構造を db/schema.rb に書き出します。マイグレーションのファイルは変更の手順を1つずつ記録したものなので、今のテーブルの形を知るには全部を順に読む必要があります。db/schema.rb を開けば、すべてを適用した結果を1つのファイルで確かめられます。

db/schema.rb（コメントを除く）

デモの articles テーブルは、このマイグレーションの後に、次の列を追加するマイグレーションを実行して、前の節で見た13列になっています。add_column は列を、add_index は索引を追加します。add_reference は著者の id を入れる author_id の列とその列の索引を追加します。foreign_key: true は、authors テーブルに無い id を author_id に入れられないようにする外部キーの制約も作る指定です。null: false は NULL を入れられない列にする指定、default: 0 は Default の値です。

db/migrate/20261111100002_extend_articles.rb（デモ）

## テーブルに対応するモデルのクラス（model）

generate model が作った app/models/article.rb は、次の2行だけです。

app/models/article.rb（生成されたファイル）

ApplicationRecord を継承したクラスをモデル（model）と呼びます。ApplicationRecord は ActiveRecord::Base を継承したクラスで、ActiveRecord は Rails のうちデータベースとのやり取りを受け持つ部分です。モデルのクラスは1つのテーブルに対応し、Article は articles テーブルを扱います。テーブル名はクラス名を小文字にして複数形にしたもので、クラスに書かなくても Rails が決めます。

Ruby のオブジェクトとリレーショナルデータベースの行を対応付ける仕組みを ORM（Object–Relational Mapping） と呼び、Active Record は Rails の ORM です。たとえば Article.find(1) と書くと、Active Record が検索の SQL を組み立てて MySQL に送り、取得した行から Article のオブジェクトを作ります。プログラムを書く人は SQL を書かずに Ruby のメソッドでデータを読み書きできます。

その代わり、どんな SQL が何回送られたかはコードからは見えません。関連したテーブルの読み込みや、複数行の集計を書いたときは、ログに出る SQL を確かめます。この章でも、メソッドを呼ぶたびにログの SQL を並べて示します。 また、モデルには保存する前に値を確かめる検証を書けますが、Rails のメソッドには検証をせずに保存するものもあります（第24章「検証とコールバックを通らないメソッド」）。そのため、値の重複や、存在しない行を指す ID を防ぐ制約は、モデルの検証に加えてデータベースにも設定します。

ここからは作り直した環境ではなく、demo_development のデータベースを使うデモのアプリケーションで、Article のメソッドを呼び、送られた SQL を確かめました。bin/rails runner（アプリケーションを読み込んだ状態で Ruby のスクリプトを実行するコマンド）でスクリプトを実行し、ActiveRecord がログに書く SQL を画面に表示しています。

bin/rails runner で実行（インスタンスの表示とログの一部を省略）

Article.first は主キーの小さい順に並べた最初の1行を取り出す SELECT を送り、その行の値から Article のインスタンスを作って返しました。ログの Article Load は Article の行を読み込んだことを、括弧の中はかかった時間を表します。`articles`.* は articles のすべての列、ORDER BY … ASC LIMIT 1 は id の小さい順に並べた先頭の1行という意味です（第17章「WHERE で行を絞り、ORDER BY で並べる」）。find(3) は WHERE で id が 3 の行を取り出し、count は行の数を数える COUNT(*) を送りました。

インスタンスの title や published は、その行の列の値を返します。article.rb には title というメソッドを書いていませんが、Rails がデータベースから列の一覧を読み、列と同じ名前のメソッドを用意します。column_names は Rails が読んだ列の名前です。このように列に対応してインスタンスが持つ値を属性（attribute）と呼び、title や title= のように属性を読み書きするメソッドを属性メソッドと呼びます。 テーブルの1行はレコードとも呼びました（第17章「データベースとテーブル」）。Rails では、1行を表すモデルのインスタンスもレコードと呼びます。

MySQL では published の値は 1 と 0 でしたが、Article のインスタンスでは true と false になっています。Rails は列の型に合わせて、データベースの値を Ruby の値に変換します（「列の型と型変換」の節）。ここまでのマイグレーション・テーブル・モデルの関係を図 21-2 にまとめます。

図 21-2 マイグレーション・テーブル・モデルこの節と前の節の実行結果をもとにした模式図。

次の節では、行を作成・取得・更新・削除する Rails のメソッドと、それぞれが送る SQL を確かめます。

## 基本操作と使い分け（crud）

レコードを作成・取得・更新・削除する基本のメソッドについて、戻り値と実行される SQL、失敗したときの動作を確かめます。同じ保存でも、失敗を戻り値の false で知らせるメソッドと、例外で知らせるメソッドがあり、どちらを使うかで失敗したときの処理の書き方が変わります。

この章から第25章までは、第2章で説明したデモのアプリケーションに著者（authors）・記事（articles）・コメント（comments）・タグ（tags、taggings）のテーブルを加え、MySQL 8.4.13 につないで実測します。記事は1万件、コメントは2970件入れてあります。articles テーブルの列とモデルは次のとおりです。

app/models/article.rb

belongs_to と has_many は関連の宣言です。関連は、記事とその著者、記事とそのコメントのように、別のテーブルの行とのつながりをメソッドで読めるようにします（第23章）。enum は列の整数に名前を付ける宣言（「attribute API と enum」の節）、scope は検索条件に名前を付ける宣言（第22章「where・order・limit をつなげて書く」）です。このモデルにも、列を読み書きするメソッドは書いていません。

create!・update!・destroy などが送る SQL は、同じ操作の SQL の文と並べて 第17章「create! と save：DB の制約とバリデーション」 などで確かめました。この節では、モデルに validates :title, presence: true（タイトルが空なら保存しないための検証。第24章「バリデーション」）を加えて実行しました。コードのコメントに書いた SQL は、デモのアプリケーションが実行したものです。

作成：new・save・create

new はオブジェクトを作るだけで、SQL を実行しません。データベースに行が入るのは save を呼んだときです。save は INSERT をトランザクション（transaction）（複数の SQL をまとめて確定するか、まとめて取り消す仕組み。第20章「Transaction：まとめて確定し、まとめて取り消す」）の中で実行し、成功すると true を返します。BEGIN で始めて COMMIT で確定しています。保存すると、MySQL が auto_increment で決めた id（ここでは 10006）がオブジェクトに入ります。

保存に失敗したときの動作は、メソッドによって違います。タイトルを空にして試しました。

save は、検証に失敗すると SQL を実行せずに false を返し、失敗の理由を errors に入れます。名前が ! で終わる save! は、false を返す代わりに ActiveRecord::RecordInvalid という例外を投げます。例外は、処理を途中で止めて失敗を呼び出し元に知らせる Ruby の仕組みです。rescue で受け止めなければ、それより後の処理は実行されません。

create は new と save を続けて行うメソッドで、保存できたかどうかに関係なく、作ったオブジェクトを返します。オブジェクトは Ruby の条件分岐では真として扱われるので、if Article.create(...) と書いても失敗を判定できません。結果を確かめるには persisted? を使うか、create! を使います。

取得：find・find_by・where

find は主キー（id）で1件を取り出し、見つからなければ ActiveRecord::RecordNotFound を投げます。コントローラーの中でこの例外が起きると、Rails は 404（ページが見つからないことを表す HTTP のステータスコード） の応答を返します（第16章「例外がエラー応答になるまで」）。

find_by は条件に合う最初の1件を返し、見つからなければ nil を返します。where は条件に合うすべての行を表す Relation（検索条件を保存したオブジェクト）を返し、each や to_a で中身を使うときに初めて SQL を実行します（第22章）。

更新：update・update!

最初に保存した a（id は 10006）を更新しました。

update は、渡した値を代入してから save します。UPDATE に入るのは、変更した列と updated_at だけです（この章の「変更の追跡」）。lock_version は第25章「楽観的ロック」の楽観的ロック（同じ行を2つの処理が同時に書き換えたとき、後から保存したほうを失敗させる仕組み）に使う列です。デモの articles テーブルにこの列があるため、SET で 1 に増やされ、WHERE には lock_version = 0 の条件が付いています。

検証に失敗すると update は false を返しますが、オブジェクトには代入した値が残ります。データベースの値に戻すには reload を使います。

削除：destroy

続けて、同じ a を削除しました。

destroy は DELETE を実行し、削除したオブジェクトを返します。削除したオブジェクトは凍結され、値を変更できなくなります。デモでは、BEGIN の後に ActiveStorage の添付ファイル（第29章）を調べる SELECT も実行されましたが、上では省略しています。destroy はコールバック（保存や削除の前後に実行するように登録しておく処理。第24章）を実行してから削除します。コールバックを実行しない delete との違いは第24章「検証とコールバックを通らないメソッド」で扱います。

ここまでの結果をまとめると、図 21-3 と次の表のようになります。

図 21-3 レコードの状態と、状態を変えるメソッドこの節の実行結果をまとめた模式図。破線は、検証に失敗して状態が変わらない場合を表す。

メソッド | 成功したときの戻り値 | 失敗したとき | SQL |

new | 保存前のオブジェクト | — | 実行しない |

save / save! | true | false / ActiveRecord::RecordInvalid | INSERT または UPDATE |

create / create! | 保存したオブジェクト | 保存していないオブジェクト / ActiveRecord::RecordInvalid | INSERT |

update / update! | true | false / ActiveRecord::RecordInvalid | UPDATE |

find | 1件のオブジェクト | ActiveRecord::RecordNotFound | SELECT … LIMIT 1 |

find_by / find_by! | 1件のオブジェクト | nil / ActiveRecord::RecordNotFound | SELECT … LIMIT 1 |

where | Relation | （該当が無ければ中身が0件） | 中身を使うときに SELECT |

destroy / destroy! | 削除したオブジェクト | false / ActiveRecord::RecordNotDestroyed（コールバックで中断したとき） | DELETE |

destroy の失敗は、削除の前に実行するコールバック（before_destroy）が削除を中断したときに起こります。デモで試すと、destroy は false を返し、destroy! は ActiveRecord::RecordNotDestroyed を投げました。

使い分け

! の有無は、失敗したときに処理をどう続けたいかで選びます。

利用者の入力を保存するコントローラーでは、検証に失敗するのは想定内です。save や update の戻り値で分岐し、入力画面にエラーを表示します（第27章「フォームから保存まで」）。

初期データの投入、バッチ、ジョブ、テストのデータの準備など、失敗しないはずの保存には save! や create! を使います。戻り値の false を見落として、保存されていないまま処理が続くことを防げます。

URL の id で記事を表示するときのように、見つからなければ 404 にしてよい場合は find を使います。見つからないことが普通にある場合は find_by を使い、nil のときの処理を書きます。

save がどのモジュールを通り、検証・コールバック・SQL がどの順に実行されるかは第24章で、where が SQL になるまでは第22章で扱います。この章では、これらのメソッドが扱うモデルのクラスとインスタンスの中身を見ていきます。

## テーブルの規約と Active Record パターン（record-pattern）

前の節では、Article のインスタンス a に対して save・update・destroy を呼び、行を追加・更新・削除しました。a.title で値を読むのも、同じ a です。1つのオブジェクトが、テーブルの1行のデータ（属性）と、その行を保存・削除する操作（メソッド）の両方を持っています。 このような設計を Active Record パターンと呼び、Rails の Active Record はこのパターンを実装したものです。

データベースを扱う設計はほかにもあります。Data Mapper パターンでは、データを持つオブジェクトと、データベースへの保存を受け持つオブジェクトを分けます。記事のオブジェクトは値を持つだけで、保存するときは、保存を受け持つ別のオブジェクトに記事を渡します（次の図）。

Active Record パターンと Data Mapper パターン模式図。Rails のモデルは左の形で、記事のオブジェクト自身が save を持つ。

Active Record パターンでは、「タイトルが空なら保存しない」のような1件の記事についての規則も、その記事のモデルに書けます。前の節で見たとおり、save を呼ぶと、Rails はその検証を実行してから、トランザクションの中で SQL を送ります。

Rails はモデルとテーブルを名前の規約で対応付けます。規約に従っていれば設定を書かなくてよいという考え方は、第2章「Rails の規約と設計思想」で扱いました。テーブル名はクラス名の複数形で、Article は articles になります。Person が people になるように、不規則な複数形にも Rails の変換規則があります。主キーの列名は id です。

規約と違う名前の既存のデータベースを使うときは、モデルに設定を書きます。たとえば主キーの列が article_no という名前なら、self.primary_key = "article_no" と指定します。 Rails は UPDATE や DELETE の WHERE に主キーの値を書いて、対象の1行を指定します（前の節の SQL）。そのため primary_key には、データベースの主キーのように、同じ値が2つの行に入らないことをデータベースが保証する列を指定します。

更新処理の失敗を扱う単位

たとえば3件の記事をまとめて承認する処理で、2件目の update が検証に失敗して false を返したとします。戻り値を見ないままループを続けると、1件目と3件目は更新され、2件目だけが更新されないまま処理が終わります。

3件すべてを更新するか、1件も更新しないかのどちらかにしたい場合は、Article.transaction do … end のブロックの中で update! を使います。update! が例外を投げると、トランザクションが ROLLBACK され、それまでの更新も取り消されます（トランザクションの開始と終了）。

次の図は3件の記事を順に更新して2件目が検証に失敗した場合を、2つの書き方で比べたものです。左は update の戻り値を見ずにループを続けた場合、右はトランザクションの中で update! を使った場合です。どちらも上から時間の順に並べています。

3件の更新の途中で失敗したとき模式図。左で1件ごとに BEGIN と COMMIT が送られることは、「基本操作と使い分け」の節で update を実行して確かめた。右の破線の箱は実行されない処理、右端の太い青の矢印は、例外が起きて記事3を実行せずに ROLLBACK に進む経路を表す。

## クラスとインスタンスが持つもの（overview）

「テーブルに対応するモデルのクラス」の節で見たとおり、Article のインスタンスは articles テーブルの1行を表し、title などの属性でその行の列の値を返します。 published の列の型が tinyint(1) であることは全部の記事で同じですが、published の値は記事ごとに違います。 この2つの情報をクラスとインスタンスのどちらが持つかを、デモで確かめました。

bin/rails runner で実行

columns_hash は列の名前ごとに列の情報を返し、attribute_types は属性ごとの型を返します。どちらも Article クラスに対して呼ぶメソッドです。 published の値と、保存済みかどうか（persisted?）は、インスタンスごとに違う値が返りました。 全部の記事で同じ情報は Article クラスが1つだけ持ち、記事ごとに違う情報はそれぞれのインスタンスが持ちます。

ここでいう属性の型は、MySQL の列の型（tinyint(1) など）とは別のものです。上の結果の ActiveModel::Type::Boolean のように、データベースの値を Ruby の値に変換する規則を持つ Rails のオブジェクトを指します（「列の型と型変換」の節）。

Rails のソースでの名前を使って、クラスとインスタンスが持つものを整理すると次のようになります（図 21-4）。

クラス：列の名前ごとの列の情報（columns_hash）、属性ごとの型（attribute_types）、new で作るレコードに入れる初期値（_default_attributes）。 さらに祖先には、title などの属性メソッドを定義したモジュールがあります。祖先は、メソッドを探すときに Ruby が順にたどるクラスとモジュールの並びです（第4章「メソッド探索」）。

インスタンス：属性の値の集合（AttributeSet（attribute set））を入れたインスタンス変数 @attributes と、保存済みかどうか・削除済みかどうかなどの状態。

図 21-4 クラス側とインスタンス側が持つもの模式図。Rails 8.1.4.1 の model_schema.rb・attributes.rb・core.rb を読んでまとめた。

以降の節では、列の情報が読み込まれる時点、行からインスタンスと @attributes が作られる処理、属性メソッドの中身、型変換、変更の追跡を順に見ます。

## 列の情報を読み込む時点（schema）

テーブルにどんな列があり、それぞれの型が何かという構造を、テーブルのスキーマと呼びます。「articles テーブルの列と型」の節の DESCRIBE が表示したものです。 Rails が属性メソッドを作るには列の名前が、値を変換する属性の型を決めるには列の型が必要です。そのため Rails は、モデルを最初に使うときにスキーマを読みます。 Rails はふだん、マイグレーションのファイルや db/schema.rb を読まず、動いているデータベースに問い合わせてスキーマを読みます。MySQL では SHOW FULL FIELDS という SQL を使います。

mysql コマンドで実行

DESCRIBE と同じ項目に加えて、文字列の比べ方（Collation）、使える操作（Privileges）、列の説明（Comment）が返ります。Rails はこの結果から列の名前・型・既定値などを読み取ります。 読んだスキーマはメモリーに保存しておき、次からは問い合わせずに使います。一度読んだ結果を保存して使い回すことをキャッシュと呼び、保存したスキーマをスキーマキャッシュと呼びます。

Article クラスを定義しただけでは、列の情報は読み込まれません。読み込みは、最初にレコードを作るときなどに load_schema で行われます。 次の load_schema! は、load_schema から呼ばれて実際に読み込む部分です。列の情報をどこから取り出し、モデルが使う列をどう決めるかを確かめます。

activerecord/lib/active_record/model_schema.rb（604〜618行目）

列の情報は、接続プール（データベースとの接続をためておき、使い回す仕組み。第25章「接続プール」）ごとのスキーマキャッシュ（schema_cache）から取り出します。キャッシュに無ければ、MySQL では SHOW FULL FIELDS で問い合わせます。

only_columns と ignored_columns は、モデルが使う列を絞るための設定です。only_columns を指定すると、slice で指定した列だけを残します。ignored_columns を指定すると、except で指定した列を除きます。 除いた列には属性メソッドが作られず、SQL にも使われません。ignored_columns は、列を削除するマイグレーションを実行する前に、アプリケーションからその列を使わないようにしておくときに使われます。こうしてモデルが使う列の一覧が決まります。

Puma のようにスレッドで複数の要求を同時に処理するサーバーでは、初めて記事を読む要求が同時に2件届くことがあります。このときも、同じ読み込みを二重にする必要はありません。load_schema は Ruby の Monitor（複数のスレッドが同じ処理に同時に入らないようにする仕組み）で、読み込む処理を1つに絞ります。後から入った処理は、読み込み済みの情報を使います（同じファイルの 550〜562 行目）。

load_schema を呼ぶのは、属性メソッドを定義する define_attribute_methods などです。次のコードでは、2回目以降の呼び出しをどこで終わらせるかと、load_schema の後にどこで属性メソッドを定義するかを見ます。

activerecord/lib/active_record/attribute_methods.rb（104〜125行目）

最初の行は @attribute_methods_generated が true なら何もせずに戻ります。属性メソッドを一度定義したクラスでは、ここで終わります。 初回は LOCK.synchronize で同時に1つのスレッドだけが中に入るようにしてから、load_schema で列の情報を読み込みます。続く super(attribute_names) が、属性の名前ごとに title などのメソッドを定義します。

define_attribute_methods は、レコードを初期化するとき（core.rb の init_internals）や、定義前のメソッドが呼ばれた method_missing から呼ばれます。デモのアプリケーション（development。開発用の設定で動かす環境）で、起動直後に Article.first を実行したときの SQL を記録しました。

最初の SET は接続したときの設定です。主キーの列名を調べてから SELECT を実行し、取得した行からレコードを作る段階で SHOW FULL FIELDS が実行され、属性メソッドが定義されました。同じプロセスでの2回目以降のリクエストでは、スキーマキャッシュと定義済みのメソッドを使うので、スキーマの問い合わせは行われません。

次の図は上の SQL の記録と、その間に呼ばれるメソッドを並べたものです。左の列を上から読むと時間の順になり、右の列にはそれぞれの時点で MySQL に送られた SQL を置きました。SHOW FULL FIELDS が SELECT の後に送られるのは、行からレコードを作る段階で列の情報を読み込むためです。

起動直後の Article.first で列の情報を読み込む順上の実行結果と引用したコードをもとにした模式図。右の最初の箱は [SCHEMA] が付いたログの最初の3行をまとめたもの。右から左への矢印は MySQL から返る結果、太い青の矢印は列の情報の問い合わせを表す。

補足

bin/rails db:schema:cache:dump で列の情報を db/schema_cache.yml に書き出しておくと、本番で起動した後の最初のリクエストでスキーマを問い合わせずに済みます。 さらに Rails 8.1.4.1 の ActiveRecord::Railtie には、起動時に属性メソッドを定義しておく初期化処理があります。この処理が動くのは、production で、このキャッシュのファイルがあり、config.active_record.check_schema_cache_dump_version が false の場合です。 コメントによると、既定でこれを行わないのは、データベースが応答しないときでもアプリケーションを起動できるようにするためです（railtie.rb の 148〜185 行目）。

## データベースの行からレコードを作る（instantiate）

Article.find(3) は SELECT を送り、返ってきた行から Article のインスタンスを作ります。インスタンスになる前の検索結果がどんな形かを見るために、Active Record のモデルを通さずに同じ SELECT を送りました。with_connection はデータベースとの接続を1つ借りてブロックに渡すメソッドで、select_all はその接続で SQL を送り、検索結果を列名と値の組として返すメソッドです。

bin/rails runner で実行

published は MySQL の値の 0 のままで、まだ Article のインスタンスでもありません。Article.find(3) などは、この1行の値から Article のインスタンスを作ります。 このとき、行の値に加えて「データベースから読んだ、保存済みの行である」という状態も設定します（persisted? が true になる）。 Article.new で作る保存前のインスタンスとは状態が違うので、Rails は new を使わずに別の手順でインスタンスを作ります。

Ruby の new はオブジェクトの領域を確保する allocate を呼んでから、そのオブジェクトの initialize を呼んで初期化します。このあと引用する Rails のコードは allocate を直接呼ぶので、領域の確保だけが行われ、initialize は呼ばれません。

SELECT の結果の各行は、列名と値のハッシュとして ActiveRecord に渡され、次のメソッドでレコードになります。

activerecord/lib/active_record/persistence.rb（311〜314行目）

記事を読む例なら、klass は Article、最初の attributes は先ほどの id・title・published などの値です。build_from_database がこれらの値と列の型の情報を組み合わせます。 次に klass.allocate で記事1件分のオブジェクトを用意し、init_with_attributes で属性を渡して保存済みの状態にします。取得後に呼ぶ処理を登録してあれば、ここで after_find、after_initialize の順に呼びます（core.rb の 509〜521 行目）。

build_from_database が作るのは ActiveModel::LazyAttributeSet です。行の値と型の一覧を受け取るだけで、この時点では型変換をしません。 変換は、属性が初めて読まれたときに1つずつ行います。たとえば13列の行を読んでも title しか使わなければ、残りの列の変換は行われません。 次の fetch_value は属性の値を読むときに呼ばれるメソッドです。

activemodel/lib/active_model/attribute_set/builder.rb（41〜58行目）

最初の if は、代入などで、その属性の Attribute のオブジェクト（1つの属性の名前・値・型を持つオブジェクト）がすでに作られている場合です。データベースから読んだだけの属性は、続く @casted_values.fetch のブロックに進みます。

id が 3 の記事で article.published を初めて読むと、name は列名の "published"、value は DB から届いた 0 です。type.deserialize(value) が 0 を Ruby の false に変え、@casted_values に記録します。もう一度同じ記事の published を読むと、変換をやり直さずに、記録した値を取り出します。まだ読んでいない列の変換は後に残ります。

図 21-5 行から値を読むまでRails 8.1.4.1 の persistence.rb・core.rb・attribute_set/builder.rb を読んでまとめた図。

## 属性メソッドの中身（accessors）

Article に def title を書かなくても、article.title でその記事のタイトルを読めます。「列の情報を読み込む時点」の節で、define_attribute_methods が列ごとにこのメソッドを定義することを見ました。ここでは、定義される title の中身を確かめます。 次の引用は Rails が読み取り用のメソッドを作る箇所です。batch << に続く3つの文字列を上からつなぐと、メソッドの定義文になります。

activerecord/lib/active_record/attribute_methods/read.rb（11〜22行目）

第8章で見た、文字列のコードを class_eval する方法です。生成される title は _read_attribute("title") を呼ぶだけで、_read_attribute は @attributes.fetch_value を呼びます。書き込みの title= も同じ形で、_write_attribute から @attributes.write_from_user を呼びます（write.rb の 15〜43 行目）。

メソッドが定義される場所を調べると、次のようになりました。

属性メソッドは Article クラス自身ではなく、祖先に入った Article::GeneratedAttributeMethods モジュールに定義されます。第4章「Rails のモデルで ancestors を確かめる」の図 4-6 では、このモジュールの添字は 2 でした。第3部の Article には enum を定義したので、enum のメソッドを入れる無名のモジュールが添字 1 に入り、1つずれています。

メソッドがクラスではなくモジュールにあるので、モデルで def title を書くと、生成されたメソッドより先に見つかります。その中で super を呼ぶと、生成されたメソッドに処理を渡せます（第5章）。たとえば、読み出したタイトルの前後の空白を取り除いてから返す、といった処理を足せます。関連のメソッドを入れる GeneratedAssociationMethods も同じ考え方です（第8章）。

## 列の型と型変換（types）

同じ値でも、MySQL と Ruby では表し方が違います。id が 3 と 5 の記事を、mysql コマンドと Rails で読み比べました。

mysql コマンドと bin/rails runner で実行

MySQL の 1 は Ruby の true になりました。decimal(10,2) の 853.05 は BigDecimal（小数を誤差なく扱う Ruby のクラス）になり、0.85305e3（0.85305 × 10³）と表示されています。 datetime(6) の日時は、タイムゾーンの情報を持つ Rails の日時のクラス ActiveSupport::TimeWithZone になりました。フォームから届く値は "12" のような文字列ですが、整数の列の属性に代入すると整数の 12 になります。

このように、値の表し方を変えることを型変換（型キャスト）と呼びます。Ruby の条件分岐では 0 も真として扱われるので、published が 0 のままだと if a.published は公開していない記事でも成り立ちます。true と false に変換されているので、published をそのまま条件に使えます。

変換の規則は型ごとにあります。Rails は列の型をもとに、属性ごとに変換の規則を持つ型のオブジェクトを決めます。これを属性の型と呼びます。 変換が起きるのは、データベースから読むとき・代入するとき・データベースに保存するときの3つの場面です。

属性の型は、列の情報の sql_type（"tinyint(1)" のような MySQL の型の名前）をもとに、接続アダプターが持つ型の対応表で決まります。接続アダプターは、ActiveRecord の中で、MySQL など特定のデータベースとのやり取りを受け持つ部分です。デモのアプリケーションで attribute_types を調べた結果は次のとおりです。

列 | MySQL の型 | 属性の型（attribute_types） |

id | bigint | ActiveModel::Type::Integer |

title | varchar(255) | ActiveModel::Type::String |

published | tinyint(1) | ActiveModel::Type::Boolean |

status | int | ActiveRecord::Enum::EnumType（enum で置き換え） |

price | decimal(10,2) | ActiveModel::Type::Decimal |

published_at | datetime(6) | …TimeZoneConversion::TimeZoneConverter |

MySQL には真偽値の型が無く、BOOLEAN は TINYINT(1) の別名です。Rails の MySQL アダプターは、tinyint(1) の列を Boolean 型として扱います。

activerecord/lib/active_record/connection_adapters/abstract_mysql_adapter.rb（757〜763行目）

emulate_booleans は既定で true です（同じファイルの 29 行目）。そのため、tinyint(1) の列に 0 と 1 以外の数を入れて使っているテーブルでも、Rails からは真偽値に見えます。後で引用する Boolean の変換規則では 2 や 3 も true になるので、article.published を読んでも元の数は分かりません。

1つの属性の値は ActiveModel::Attribute のオブジェクトが持ちます。このオブジェクトは同じ値を次の3つの形で返せます。

value_before_type_cast：データベースから来た値、または代入された値そのもの

value：Ruby で扱う値。データベースからの値は型の deserialize、代入された値は型の cast で作る

value_for_database：保存するときの値。value を型の serialize で戻して作る

データベースから読んだ属性は Attribute のサブクラスの FromDatabase、代入した属性は FromUser のオブジェクトになり、それぞれ deserialize と cast を使います（図 21-6）。

図 21-6 3つの値と変換模式図。ActiveModel::Attribute の FromDatabase は deserialize、FromUser は cast を使う（attribute.rb の 181〜208 行目）。

デモのアプリケーションで、読み込んだレコードの値と、代入したときの変換を調べました。read_attribute_before_type_cast は、value_before_type_cast を属性の名前で読むメソッドです。

Boolean の変換規則は次のとおりです。

activemodel/lib/active_model/type/boolean.rb（16〜25行目、40〜46行目）

空文字列は nil、FALSE_VALUES に含まれる値は false、それ以外はすべて true です。"yes" だけでなく "no" も true になります。Integer の変換は文字列に to_i を呼ぶので、"12abc" は 12、"abc" は 0 になります（type/integer.rb の 112〜122 行目）。フォームから来た数値を検証するときは、numericality のバリデーション（値が数値かどうかを確かめる検証）が value_before_type_cast を見るので、"abc" を誤りとして検出できます（第24章）。

注意

日時の列は、既定では UTC（世界の時刻の基準。日本時間は UTC より9時間進んでいる）で保存されます。読み込むと、config.time_zone（アプリケーションで使うタイムゾーンの設定）のタイムゾーンの ActiveSupport::TimeWithZone になります。デモのアプリケーションは config.time_zone を設定していないので UTC のままです。業務のアプリケーションで config.time_zone = "Tokyo" としている場合も、MySQL に入る値は UTC です（config.active_record.default_timezone の既定は :utc）。MySQL のクライアントで直接 SELECT するときは9時間ずれて見えます。

## attribute API と enum（attribute-api）

enum はデータベースには整数を入れ、Ruby では名前で扱うための宣言です。デモの Article には enum :status, { draft: 0, published: 1, archived: 2 } があり、status 列の 0・1・2 を、下書き（draft）・公開（published）・保管（archived）という名前に対応させています。「列の型と型変換」の節の最初の SELECT で見たとおり、id が 5 の記事の status は 1、id が 3 の記事は 2 です。

bin/rails runner で実行

status を読むと名前の文字列が返り、published? のような名前ごとのメソッドや、Article.published のような検索条件も使えるようになります。 データベースには 0・1・2 の整数が入っていても、コードでは "published" のように意味の分かる名前で読み書きできます。

enum は次に見る attribute という宣言と同じ仕組みで、status の属性の型を置き換えています。attribute は属性の型を指定する宣言です。列の型と違う型を使うときや、テーブルに無い属性を加えるときに書きます。 articles テーブルを使う検証用のクラスに、列の無い reading_minutes（記事を読むのにかかる分数）という整数の属性を加えました。self.table_name は、クラスが使うテーブルの名前を指定する設定です。

bin/rails runner で実行

reading_minutes は列が無いので保存されませんが、既定値の 3 が入り、代入した "10" は整数の 10 に変換されました。列のある属性と同じように、型変換と既定値が働いています。

attribute :name, :type, default: ... は、最終的に次のメソッドで型と既定値を登録します。

activerecord/lib/active_record/attributes.rb（243〜251行目）

クラス本体を評価した時点では、列の情報はまだ読み込まれていません（「列の情報を読み込む時点」の節）。attribute の指定もその時点では適用されず、いったん保存されます。 そして、列の情報を読み込んで _default_attributes を作るときに、列から作った型の上に重ねて適用されます（apply_pending_attribute_modifications、同じファイルの 253〜266 行目）。

enum もこの仕組みを使っています。status 列の型は int から作った Integer ですが、enum :status がそれを EnumType で包むので、データベースの 1 は "published" に、代入した "archived" は 2 に変換されます。定義に無い値を代入すると、「列の型と型変換」の節の実行結果のように ArgumentError になります。

enum は型の置き換えのほかに、published?・published! のメソッドと、Article.published のようなスコープも定義します。このスコープは WHERE status = 1 を作ります（第22章）。

## 変更の追跡（dirty）

取得した記事の title に新しい値を代入しても、その時点ではデータベースは変わりません。データベースに書き込むのは save を呼んだときです。 ActiveRecord は読み込んだときの値と今の値の両方を覚えていて、どの属性が変わったかを返せます。データベースは書き換えずに確かめました。

bin/rails runner で実行

title_was は代入する前の値を、changes は変わった属性ごとに「元の値と今の値」を返します。このように変更を記録する仕組みを変更の追跡（Dirty）と呼びます。 save は変わった列と、Rails が自動で更新する列（updated_at など）だけを UPDATE に入れます。保存した後は、何を保存したかを saved_changes で確かめられます。

デモのアプリケーションで、変更から保存までを確かめました。

UPDATE 文には、変更した title と、Rails が自動で更新する updated_at・lock_version だけが入りました。保存する列を変更されたものに絞る仕組みを部分更新（partial updates）と呼びます。

save は、既存の行を更新するときに _update_record、新しい行を追加するときに _create_record を呼びます。変更の追跡を受け持つモジュールは、この2つを次のように上書きしています。

activerecord/lib/active_record/attribute_methods/dirty.rb（233〜247行目）

attribute_names_for_partial_updates は、partial_updates? が true なら変更された属性の名前だけを、false ならすべての属性の名前を返します。_update_record はこの名前の列を UPDATE に入れて送り、その後に changes_applied を呼びます。

保存した後の changes_applied で、今回の変更は saved_changes に移り、changes は空になります。2回目の save! では保存する列が無いので UPDATE を実行せず、トランザクションの BEGIN も送られませんでした。lock_version という名前の列があると楽観的ロックが自動で有効になり、WHERE に lock_version = 0 が付きます。この仕組みは第25章で扱います。

ここからは、Rails が変更をどう覚えているかを見ます。1つの属性の値は ActiveModel::Attribute のオブジェクトが持ち、インスタンスの @attributes に入っています。データベースから読んだ属性は FromDatabase、代入した属性は FromUser という種類のオブジェクトです（「列の型と型変換」の節）。

title= などで属性に値を代入すると、Rails は @attributes の write_from_user を呼びます。このとき、元の Attribute を書き換えずに新しい Attribute が作られます。write_from_user は with_value_from_user を呼び、元の属性を original_attribute として持つ FromUser の属性に置き換えます。元の値が残っているので、title_was や changes で代入前の値を返せます。

activemodel/lib/active_model/attribute.rb（66〜81行目）

changed? は、代入による変更か、読み出した値そのものを書き換えた変更（title << "!" で文字列の末尾に直接 ! を足すような操作）があれば真になります。後者は、元のデータベースの値と現在の値を型の changed_in_place? で比べて検出します。

図 21-7 代入と変更の検出模式図。save に成功すると changes_applied が呼ばれ、forgetting_assignment で現在の値を元の値とする属性に置き換わる。

補足

Rails 8.1 の新規アプリケーションの production（本番環境）では config.active_record.attributes_for_inspect = [ :id ] が設定されており、デモのアプリケーションでも Article.first.inspect は #<Article id: 1> だけを表示しました。inspect は p やコンソールでオブジェクトを表示するときに使う文字列を返すメソッドです。この設定で inspect が id 以外の属性を表示しなくなるので、ログやエラー通知に属性の値が出るのを減らせます。また、config.filter_parameters（ログに値を出さないパラメーター名の一覧）に入っている :email などに一致する属性は、inspect で [FILTERED] と表示されます。

Rails 7.2 との違い

列の情報の読み込み、LazyAttributeSet、属性メソッドの定義、変更の追跡の仕組みは Rails 7.2.4 でも同じです（7.2.4 の同じファイルと比べて確認）。only_columns は 8.1 で追加されたもので、7.2 では ignored_columns だけが使えます。attributes_for_inspect は 7.2 にもあり、7.2 の production の設定ファイルにも同じ行があります。

## まとめ（summary）

DESCRIBE は列ごとの型、NULL を入れられるか、既定値、主キーや索引の有無を表示します。NULL を入れられず既定値も無い列を省いて INSERT すると、デモの MySQL ではエラーになります。

Rails ではマイグレーションでテーブルを作ります。db:migrate は CREATE TABLE などの SQL を送り、実行したバージョンを schema_migrations に記録します。

モデルのクラスは1つのテーブルに対応します。Article.first は SELECT を送り、返ってきた行の値を属性として持つインスタンスを返します。

new は SQL を実行せず、save・update・destroy がトランザクションの中で INSERT・UPDATE・DELETE を実行します。検証に失敗すると、save と update は false を返し、名前が ! で終わるメソッドは例外を投げます。create は失敗しても保存していないオブジェクトを返すので、結果は persisted? か create! で確かめます。

find は見つからなければ RecordNotFound（コントローラーでは 404）、find_by は nil を返します。where は Relation を返し、中身を使うときに SQL を実行します。

クラスは列の情報・属性の型・初期値と、属性メソッドのモジュールを持ち、インスタンスは属性の集合 @attributes と状態を持ちます。

列の情報は最初に必要になったときに読み込まれ（MySQL では SHOW FULL FIELDS）、属性メソッドも同じときに GeneratedAttributeMethods に定義されます。

データベースの行は allocate と init_with_attributes でレコードになり、LazyAttributeSet が値を読まれたときに型変換します。

MySQL の tinyint(1) は Boolean 型になります。代入した値は型の cast で変換され、"abc" が 0 に、"no" が true になるなどの規則があります。

attribute と enum は、列から作った型の上に別の型を重ねます。

属性に値を代入すると、元の属性を残した新しい属性が作られます。changes で変更を、saved_changes で保存した変更を確認できます。UPDATE には変更した列だけが入ります。
