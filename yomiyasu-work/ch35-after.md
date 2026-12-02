# SQL で表を読み書きする

利用者一覧を例に、表から人を探す、1人追加する、その人の情報を更新する操作をブラウザーで試します。同じ操作を Rails で書いたときに、データベースへ送られる SQL と見比べます。

- 利用者1人を表す行を主キーで特定し、必要な列を選べる

- 条件に合う行や値のない行を探し、並べ替えた結果を実行欄で確かめられる

- 追加・更新・削除の対象を SQL と Rails の両方で表し、変更前に件数を確かめられる

- 保存できない入力を、Rails が検証する場合と DB の制約で拒む場合に分けて説明できる

## データベースとテーブル（database）

Web アプリケーションは利用者や注文のようなデータを保存しておき、必要になったときに取り出して画面に表示します。たとえば利用者が会員登録をすると、その人の名前とメールアドレスを保存し、次にログインしたときに読み出します。このデータはアプリケーションを再起動した後も残っている必要があります。また、多くの利用者からの要求が同じデータを読み書きします。

こうしたデータを保存し、条件に合うデータを探して返すソフトウェアをデータベース（database）と呼びます。このソフトウェアの正確な名前はデータベース管理システムです。本書のデモでは MySQL 8.4 を使います。この章には SQL を試せる欄（実行欄）があり、実行欄ではブラウザーの中で動く SQLite というデータベースを使います。

MySQL と SQLite は、データを行と列からなる表の形で保存するリレーショナルデータベースです。この表をテーブル（table）と呼びます。この章のサンプル DB には、利用者の users、部署の departments、注文の orders、口座の accounts の4つのテーブルがあります。users テーブルの中身を図 17-1 に示します。

図 17-1 users テーブルの行・列・主キーサンプル DB の users テーブル（8行）のうち4行を描いた図。

表の横の並びを行（row）と呼び、1行が1人の利用者を表します。行はレコードとも呼びます。縦の並びを列（column）と呼び、name（名前）、email（メールアドレス）、age（年齢）、department_id（所属する部署の番号）が利用者の項目です。列ごとに入れる値の種類が決まっていて、これを型（data type）と呼びます。age には整数を、name には文字列を入れます。

id は行を1つに特定するための番号で、この列を主キー（primary key）と呼びます。名前は同じ人が2人いることがあるので、行を指す目印には使えません。主キーの列には2つの行に同じ値を入れることも、値を入れずにおくこともできません。そのため「id が 3 の利用者」と書けば、Carol の行だけを指せます。

Hana の department_id は NULL です。NULL は値が無いこと（値が分からないこと）を表す特別な値です。数値の 0 とも空の文字列とも違います。ここでは、Hana がどの部署にも所属していないことを表しています。NULL を入れてよいかは列ごとに決めます。users の name・email・age は NULL を入れられない列（NOT NULL の列）です。

department_id の値は departments テーブルの id を指しています。Alice の department_id は 1 なので、Alice は departments の id が 1 の行（Engineering）に所属しています。このように、別のテーブルの主キーの値を入れて行を指す列を外部キー（foreign key）と呼びます。部署の名前は departments に1回だけ書き、users には部署の番号だけを入れます。部署の名前が必要なときは、その番号を使って departments から読み出せます。部署の名前を変えるときは departments の1行を書き換えれば済み、所属する利用者の行を1つずつ直す必要はありません。外部キーで2つのテーブルを組み合わせて読む方法は第18章で、MySQL の列の型は第21章「articles テーブルの列と型」で扱います。

## SQL の文の書き方（sql）

データベースへの命令は SQL という言語で書きます。SQL の1つの命令を文と呼びます。テーブルの行を読み書きする基本の文は、行を取り出す SELECT、行を追加する INSERT、行の値を書き換える UPDATE、行を削除する DELETE の4つです。20歳以上の利用者の名前と年齢を取り出す SELECT の文は次のように書きます。

SELECT・FROM・WHERE は SQL で意味の決まった語（キーワード）で、その後ろに列の名前、テーブルの名前、条件を書きます。キーワードとその後ろに書いた内容をまとめて句（clause）と呼びます。この文は SELECT 句（SELECT name, age）、FROM 句（FROM users）、WHERE 句（WHERE age >= 20）の3つの句でできていて、「users テーブルから、age が 20 以上の行の name と age を取り出す」という意味です。

書き方の決まりは次のとおりです。

キーワードは小文字で書いても同じ意味になります。この本では列やテーブルの名前と見分けやすいように大文字で書きます。

文字列の値は 'Alice' のように ' で囲み、数値はそのまま書きます。

文の終わりには ; を付けます。途中で改行しても、; までが1つの文です。

データベースは SELECT の結果を列と行からなる表の形で返し、INSERT・UPDATE・DELETE には変更した行の数を返します。Rails のアプリケーションも、Active Record（Rails のうちデータベースを扱う部分）が Ruby のメソッド呼び出しから組み立てた、この形の SQL を MySQL に送っています。開発環境の Rails のログには送った SQL が表示されるので、SQL を読めれば、コードが意図した行を読み書きしているかを確かめられます。この章では SQL を実行欄で試してから、同じ操作を Active Record でどう書くかを確かめます。

## この章の実行欄の使い方（lab）

SELECT・WHERE・INSERT・UPDATE・DELETE の節には、SQL を書いて実行できる欄（実行欄）を置いています。実行欄は教材「RailsエンジニアのためのSQL/データベース」の実行画面をレッスンごとに置いたものです。SQL はサーバーに送らず、sql.js（SQLite をブラウザーで動くようにしたライブラリ。1.13.0、SQLite 3.49.1）がブラウザーのメモリーの中のデータベースで実行します。行を削除したり書き換えたりしても、変わるのはこのブラウザーの中のデータだけです。

実行欄を表示した時点で、Example の先頭の例の SQL が入力欄に入っています。ほかの例は、Example で選んで「サンプルSQL挿入」を押すと入力欄に入ります。入力欄は自由に書き換えられます。

「実行」か Ctrl + Enter（Mac では ⌘ + Enter）で実行します。; で区切った複数の文は上から順に実行し、文ごとに「結果 1」「結果 2」…を表示します。SELECT は先頭200行までの表を、INSERT・UPDATE・DELETE は変更行数を表示します。

途中の文がエラーになると、エラーの内容を表示して止まります。エラーより前の文の変更は取り消されません。

「SQLリセット」は入力欄を空にします。「サンプルDB初期化」はデータベースを初期状態に戻し、入力欄の SQL は残します。

結果の下の「SQLの構造と内部処理」には、「記述順」と「論理的な処理順」の2つの表示があります。

「記述順」は、入力した SQL を node-sql-parser（5.3.8）で MySQL の文法として解析し、SELECT・FROM・WHERE などの句に分けて表示したものです。

「論理的な処理順」は、句を当てはめていく順に並べたボタン（FROM → WHERE → SELECT …）です。ボタンを押すと、その段階までを当てはめた行を40行まで表示します。この順の考え方は WHERE の節で説明します。この表示は SELECT を段階ごとの SQL に作り直して実行したもので、データベースが実際に行った処理の記録ではありません。

複数の文を実行したときは、すべての文を実行した後のデータベースで、最後の SELECT を分解します。

「Index と実行計画・Table / Schema の一覧」を開くと、テーブルごとの列の定義（Schema）と先頭30行（Data）を確かめられます。Schema の notnull が 1 の列は NOT NULL、pk が 1 の列は主キーです。同じ欄には実行計画（データベースが SQL を処理する手順。EXPLAIN という文で表示する）と索引（値から行を早く探すための仕組み）も表示されます。この2つは第19章で扱います。

このページの実行欄はすべて同じ1つのデータベースを使うので、INSERT の節で追加した行は後の節の実行欄でも見えます。結果が本文と違うときは「サンプルDB初期化」を押してください。初期化はほかの実行欄にも反映され、ページを再読み込みしても初期状態に戻ります。とても大きな結果を作る SQL を実行すると、終わるまで画面を操作できなくなることがあります。

サンプル DB

サンプル DB のテーブルと列は図 17-2 のとおりです。図は中央の users から見てください。破線の矢印は外部キーで、users の department_id が departments の id を、orders と accounts の user_id が users の id を指しています。

データベースは列やテーブルに付けた決まりに合わない行の追加や書き換えを拒否します。この決まりを制約（constraint）と呼びます。アプリケーションのコードに誤りがあっても、名前の無い利用者や、存在しない部署を指す利用者が保存されないようにするためのものです。サンプル DB には次の4種類があります。

制約 | 拒否する書き込み | サンプル DB の例 |

NOT NULL | その列が NULL になる書き込み | users の name・email・age |

主キー | ほかの行と同じ値になる書き込み、NULL になる書き込み | 4つのテーブルの id |

外部キー | 指す先のテーブルに無い値を入れる書き込み、指されている行の削除 | users の department_id、orders と accounts の user_id |

CHECK | 書いた条件に合わない値になる書き込み | accounts の balance（残高）の balance >= 0。残高を 0 未満にできない |

SQLite は外部キーの検査を既定では行わないので、実行欄はデータベースを作るときに PRAGMA foreign_keys = ON で検査を有効にしています。PRAGMA は SQLite の設定を変える文です。制約に合わない SQL を実行したときのエラーは、INSERT・UPDATE・DELETE の節で確かめます。

図 17-2 サンプル DB の4つのテーブル実行欄のサンプル DB の構造。列の型は SQLite での型。

SQLite と MySQL の違い

実行欄の SQLite と本書のデモの MySQL 8.4 では、同じ SQL でも結果が違うことがあります。この章に関係する違いは次の表のとおりで、どれも右端の節で確かめます。

項目 | 実行欄（SQLite 3.49.1） | MySQL 8.4 | 節 |

列の型と違う値 | INTEGER の列に 'twenty' を入れると文字列のまま保存する | エラー（既定の strict モード） | INSERT |

文字列の比較 | 大文字と小文字を区別する | 既定の照合順序では区別しない | where と order |

id の割り当て | 最大の id に1を足す。最大の行を消すと同じ id がまた使われることがある | AUTO_INCREMENT。割り当てた番号は再び使わない | INSERT |

外部キーの検査 | PRAGMA foreign_keys = ON のときだけ行う | InnoDB は foreign_key_checks が有効（既定）の間行う | DELETE |

UPDATE の変更行数 | 値が変わらなくても、条件に合った行を数える | mysql コマンドは条件に合った行と値が変わった行を分けて表示する | UPDATE |

表の中の用語の意味は次のとおりです。詳しくは右端の節で実際に試しながら説明します。

strict モードは列の型に合わない値などをエラーにする MySQL の動作です。

照合順序は文字列の比べ方の規則です。

AUTO_INCREMENT は行を追加するたびに MySQL が次の番号を id の列に入れる指定です。

InnoDB は MySQL が既定で使うストレージエンジン（テーブルの行を保存し、読み書きする部分）です。MySQL 8.4 で作るテーブルは、指定しなければ InnoDB になります。foreign_key_checks は外部キーを検査するかどうかを決める MySQL の設定の名前です。

mysql コマンドは MySQL に付属するコマンドで、入力した SQL を MySQL に送って結果を表示します。

このほか、2つの違いがあります。1つは GROUP BY（値が同じ行をまとめて集計する句）を使うときの制限で、第18章で扱います。もう1つは、CREATE TABLE などの文がトランザクション（複数の変更をまとめて確定するか、まとめて取り消す仕組み）を確定させる動作で、第20章で扱います。

## Active Record でテーブルを扱う（active-record）

Rails のアプリケーションでは SQL を直接書く代わりに Active Record のモデルのメソッドを呼びます。読み出した行は Ruby のオブジェクトとして受け取れるので、アプリケーションのコードで SQL の文字列を組み立てたり、返ってきた表を読み解いたりせずに済みます。

モデルは ApplicationRecord を継承したクラスで、1つのモデルが1つのテーブルに対応します。User クラスは users テーブルに、User のインスタンスは users の1行に対応します。インスタンスの name や age（属性）はその行の列の値を返します（第21章「テーブルに対応するモデルのクラス」）。テーブル名はクラス名を複数形にしたもので、Rails が決めます。

この章ではサンプル DB と同じ構造のテーブルを MySQL 8.4.13 に create_table で作って同じ行を入れ、Rails 8.1.4.1 の Active Record（Ruby 4.0.9）から操作しました。使ったのは Rails のアプリケーション全体ではなく、Active Record だけを読み込む Ruby のスクリプトです。そのため、新しく作った Rails 8.1 のアプリケーションと同じ動作になるように、2つの設定を加えています。

テーブルとモデル（実測に使ったスクリプトから抜粋）

このスクリプトの各部分は次のことをしています。先頭の2行の設定はテーブルとモデルの後に説明します。

ActiveRecord::Schema.define のブロックは db/schema.rb（データベースの構造を表すファイル）と同じ書き方で、create_table がテーブルを作ります。id の列は書いていませんが、create_table が主キーの id を作ります。

null: false を付けた列は NOT NULL になります。

t.references :department, foreign_key: true は、department_id の列と、departments の id を指す外部キーの制約を作ります。null: false を付けていないので、department_id には NULL を入れられます。orders と accounts の t.references :user には null: false を付けたので、user_id は NOT NULL です。

t.check_constraint "balance >= 0" は CHECK 制約を作ります。

モデルのクラスの belongs_to と has_many は、テーブルどうしのつながり（関連）の宣言です。User の belongs_to :department, optional: true の optional: true は、department_id が nil の User も保存できるようにする指定です。関連は第23章「関連の基本的な使い方」で扱います。

先頭の2行は、新しく作った Rails 8.1 のアプリケーションで有効になっている設定です。partial_inserts = false にすると、行を追加するメソッド（create! や save。後の節で扱います）が送る INSERT に、値を渡さなかった department_id のような列も書きます。belongs_to_required_by_default = true にすると、belongs_to の関連に「関連先の行が存在しなければ保存しない」という検査が付きます。保存する前に Rails が値を検査するこの仕組みを、バリデーションと呼びます。どちらの動作も「create! と save」の節のログで確かめます。

列の型はサンプル DB と違いますが、行の値と制約はそろえています。たとえば id は bigint（大きな整数の型）の列で、MySQL が番号を入れる AUTO_INCREMENT が付いています。

「Rails で実行」の結果はどれもこの環境で記録したものです。1行目が実行した Ruby の式、字下げした行が Active Record のログ（送った SQL。括弧の中はかかった時間）、# => の後が式の値です。例外が起きたときは # !! の後に例外のクラスとメッセージを書きます。

Rails 8.1.4.1・MySQL 8.4.13 で実行

column_names は Rails がデータベースから読んだ列の名前で、name の列は NOT NULL なので columns_hash の null が false です。to_sql は組み立てた SQL をデータベースに送らずに文字列で返すので、ログに SQL が出ていません。名前を囲む `（バッククォート）は MySQL で名前を表す記号です。Active Record は列の名前の前にテーブルの名前を付けて SQL を組み立てるので、`users`.* は users テーブルのすべての列、後の節に出てくる `users`.`name` は users テーブルの name 列を表します。

メソッドを呼んでから結果が Ruby の値になるまでを図 17-3 に示します。図は左上の Ruby のコードから右へ読みます。Active Record が SQL を組み立てて MySQL に送り、返ってきた行を Ruby の値にして、左下の戻り値として返します。図のコードの where・order・pluck は後の節で扱います。

図 17-3 Active Record のメソッドと SQLこの章の実測をもとにした模式図。破線は SQL を送らずに確かめる経路を表す。

## SELECT で列を取り出す（select）

SELECT はテーブルから必要な列を取り出す文です。FROM の後に読むテーブルを、SELECT の後に返す列を書きます。すべての列を返すときは、列の名前の代わりに * と書きます。

実行欄で Example の「全列」を実行すると、users の8行が6列すべて表示されます。次に Example で「列を選ぶ」を選んで「サンプルSQL挿入」を押し、実行すると、name と age の2列だけの8行になります。

SQL を実行する：SELECT

「論理的な処理順」の FROM を押すと users の8行が6列のまま表示され、SELECT を押すと name と age の2列になります。FROM が対象の行を用意し、SELECT が出力する列を決める、と考えると結果の形を説明できます。「記述順」には SELECT の後に `name`, `age`、FROM の後に users と、書いた句が分かれて表示されます。

SELECT * は列を書かずに済みますが、使わない列も読み出して送ります。実務のコードでは必要な列に絞ると、データベースから送るデータの量を抑えられます。

結果の行は id の順に並んでいますが、この順は保証されていません。SQLite のマニュアルは ORDER BY の無い SELECT が返す行の順を未定義としています。決まった順で受け取りたいときは、次の節の ORDER BY で指定します。

## all・select・pluck で読む（select-rails）

前の節の2つの SELECT を Active Record で書きます。SELECT * FROM users にあたるのが User.all です。

Rails で実行

User.all が返すのは、どのテーブルからどの条件で行を読むかを覚えておくオブジェクト（Relation）です。Relation は作っただけでは SQL を送らず、map や to_a で中身を使うときに SELECT を送り、返ってきた8行を8つの User のインスタンスにします（第7章「ActiveRecord::Relation と配列」、第22章「where・order・limit をつなげて書く」）。ログの先頭の User Load は Active Record が SQL に付けた名前で、User の行を読み込む SQL であることを表します。この名前は操作ごとに変わり、pluck では User Pluck、後の節の create! では User Create になります。

列を絞るときは select を、列の値だけが必要なときは pluck を使います。

Rails で実行

select(:name, :age) は SELECT の列を name と age にします。1つ目の式は先頭の2件を返す first(2) を付けたので、SQL の末尾に ORDER BY `users`.`id` ASC LIMIT 2 が加わりました。ORDER BY … ASC は id の小さい順に並べる指定で、次の節で扱います。LIMIT 2 は結果を先頭の2行までにする指定です。戻り値は User のインスタンスですが、読み込んだ name と age しか持たず、id は nil です。

2つ目の式は take で1行を読み、その email を読もうとしています。SELECT で読んでいない email を読むと ActiveModel::MissingAttributeError になります。アプリケーションでこの例外が出たときは、そのインスタンスを読んだ select に、読もうとした列が入っているかを確かめます。

pluck は User のインスタンスを作らずに、列の値を Ruby の配列で返します。列が1つなら値の配列、2つ以上なら行ごとの配列の配列です。名前の一覧だけが必要なときは、インスタンスを作らないぶん select より処理が少なくなります。

Rails で実行

first は主キーの順に並べる ORDER BY `users`.`id` ASC を付けて先頭の1行を返し、take は並べずに1行を返します。take も Alice を返しましたが、この順は保証されていません。all や where は ORDER BY を付けないので、順が必要なら order を書きます（first・find・count などの SQL は第22章「first・find・count などの SQL」）。

SQL | Active Record | 戻り値 |

SELECT * FROM users | User.all | Relation（中身を使うときに User を読む） |

SELECT name, age FROM users | User.select(:name, :age) | Relation（name と age だけを持つ User を読む） |

SELECT name FROM users | User.pluck(:name) | 文字列の配列（SQL はすぐに送る） |

SELECT * FROM users ORDER BY id LIMIT 1 | User.first | User のインスタンス1つ |

## WHERE で行を絞り、ORDER BY で並べる（where）

WHERE は条件に合う行だけを残す句で、FROM の後に書きます。条件には比較の演算子（=、<>（等しくない）、<、<=、>、>=）を使います。age >= 20 は「age が 20 以上」という条件です。2つの条件を AND でつなぐと両方に合う行が、OR でつなぐとどちらかに合う行が残ります。

ORDER BY は結果の並べ方を決める句です。列の名前の後に DESC（大きい順）か ASC（小さい順）を書き、どちらも書かなければ ASC です。カンマで区切って列を2つ書くと、1つ目の列の値が同じ行を2つ目の列で並べます。

実行欄で Example の「絞り込みとソート」を実行すると、結果は Grace・Dave・Eve・Bob・Alice・Frank の6行です。「論理的な処理順」には FROM → WHERE → SELECT → ORDER BY が並びます。FROM では8行、WHERE を押すと age が 20 未満の Carol（19）と Hana（17）が除かれた6行になり、SELECT で2列に、ORDER BY で年齢の大きい順になります。

SQL を実行する：WHERE

次に、入力欄の age >= 20 を age >= 30 に書き換えて実行し、WHERE の段階で残る行を比べます。残るのは Dave（32）と Grace（35）の2行です。「記述順」の ORDER BY には `age` DESC, `id` null と表示されます。id の後の null は並べる向きを書かなかったことを表し、このとき id は ASC で並びます。

SQL は SELECT・FROM・WHERE・ORDER BY の順に書きますが、結果は FROM・WHERE・SELECT・ORDER BY の順に処理したと考えると説明できます（図 17-4）。WHERE は GROUP BY で行をグループにまとめる前の行に対して判定します（GROUP BY は第18章）。

図 17-4 SQL を書く順と処理の順上の SQL を、実行欄の「論理的な処理順」の段階に対応させた模式図。

NULL との比較

Example の「NULLを探す」（WHERE department_id IS NULL）を実行すると、Hana の1行が返ります。続けて、次の2つの SQL を1つずつ入力して実行してください。

1つ目は0行で、Hana は = NULL では見つかりません。「部署1以外」を探す2つ目は Carol・Dave・Eve・Grace の4行で、Hana は含まれません。

SQL の条件の結果には、TRUE（真）と FALSE（偽）のほかに UNKNOWN（不明）があります。NULL は値が分からないことを表すので、NULL を = や <> で比べた結果は TRUE にも FALSE にもならず、NULL（UNKNOWN）になります。Hana の department_id についても、1 と等しいかどうか、等しくないかどうかのどちらの比較も UNKNOWN になります。WHERE は条件が TRUE の行だけを残し、FALSE と UNKNOWN の行を除くので、Hana は2つの SQL のどちらでも除かれました。

NULL の行は IS NULL で、NULL でない行は IS NOT NULL で探します。NULL と 0 は別の値なので、department_id = 0 でも Hana は見つかりません。

次の表は、users の8行を3つの条件で判定し、結果を TRUE・FALSE・UNKNOWN に分けたものです（括弧の中は department_id の値）。WHERE は TRUE の欄の利用者だけを残します。

条件 | TRUE（残る） | FALSE（除く） | UNKNOWN（除く） |

department_id = NULL | なし | なし | 8人すべて（Hana の NULL も含む） |

department_id <> 1 | Carol（2）・Dave（2）・Eve（2）・Grace（3） | Alice（1）・Bob（1）・Frank（1） | Hana（NULL） |

department_id IS NULL | Hana（NULL） | Hana 以外の7人 | なし |

同じ値の並び順と括弧

Alice と Frank はどちらも20歳で、ORDER BY age DESC だけでは2人の順は決まりません。MySQL のマニュアルも、ORDER BY の列の値が同じ行は、実行計画によってどの順でも返り得ると書いています。サンプルは2つ目に id を加え、Alice（id 1）、Frank（id 6）の順に決めています。

AND と OR を混ぜるときは括弧を付けます。次の2つの SQL を実行して、行の数を比べてください。

1つ目は Alice・Bob・Dave・Eve・Frank の5行、2つ目は Dave と Eve の2行です。AND は OR より先に結び付くので、1つ目は department_id = 1 OR (department_id = 2 AND age >= 25) と同じ意味になり、部署1の利用者は年齢に関係なく残ります。「部署1か2で、25歳以上」という意図なら、2つ目のように括弧で OR の範囲を示します。

## where と order で条件と順を書く（where-rails）

前の節の「絞り込みとソート」を Active Record の where と order で書きます。

Rails で実行

where に渡した文字列は括弧で囲まれて WHERE に入ります。文字列の中の ? をプレースホルダー（placeholder）と呼びます。Active Record は2つ目の引数の値をクォートして、? の位置に入れます。クォートは値を SQL の値として安全な形に変換することです。たとえば文字列なら ' で囲み、中にある ' の前には \ を付けます。:min のように名前も付けられます。order には「列の名前: :desc」の形で並べ方を渡します。結果は実行欄と同じ6人で、順も同じです。値を文字列に直接書かずにプレースホルダーを使う理由は、この節の「値を条件の文字列に埋め込まない」で確かめます。

SQL の中で、値の 20 が '20' と文字列になっています。MySQL のアダプター（Active Record のうち、MySQL に合わせた SQL を作って送る部分）が、プレースホルダーに入れる数値を文字列としてクォートするためです。Rails のソースのコメントはその目的を、問い合わせを書き換える攻撃を防ぐためと説明しています。

数値のまま入れると何が起きるかを、文字列の列 email で確かめます。MySQL は文字列と数値を比べるとき、どちらも数値に変換してから比べます。そのため email を数値の 0 と比べる条件では、数値に変換すると 0 になる email がすべて条件に合います。条件の文字列に 0 を直接書いた場合と、プレースホルダーに 0 を渡した場合を比べます。

Rails で実行

1つ目は SQL に数値の 0 がそのまま入りました。MySQL は 'alice@example.com' のように数値として読めない文字列を 0 に変換して比べるので、8行すべてが条件に合いました。2つ目は Active Record が 0 を '0' という文字列にしたので、email が '0' という文字列と等しい行を探す条件になり、0行でした。文字列の列を探す条件のプレースホルダーに数値が渡されても、すべての行に合う条件にはなりません。

整数の列 age と '20' の比較も数値どうしになるので、結果は age >= 20 と同じです。

ハッシュの条件と NULL

列の名前と値の組（ハッシュ）を where に渡すと、Active Record が列の型と値の種類を見て SQL を組み立てます。

Rails で実行

範囲の 20..（20以上）は >= 20 になり、整数はクォートされません。nil は IS NULL になって Hana が見つかり、配列の中の nil は IS NULL の条件として OR でつながります。文字列の条件にはこの変換が無く、? に nil を渡すと = NULL になって1行も見つかりません。

次に、前の節の「部署1以外」（department_id <> 1）を where.not で書きます。

Rails で実行

否定の条件の where.not(department_id: 1) は != 1 になり、前の節の <> 1 と同じく Hana を含みません。Rails ガイドも NULL を入れてよい列に nil 以外の値で否定の条件を付けると、その列が nil の行は返らないと書いています。NULL の行も含めたいときは、or で IS NULL の条件を加えます。

or と括弧

前の節の「部署1か2で、25歳以上」を or と where で書き、SQL のどこに括弧が付くかを to_sql で確かめます。3つ目の式は、括弧の無い条件を文字列で渡した場合です。

Rails で実行

Active Record は or でつないだ条件を括弧で囲んでから AND で次の条件をつなぐので、結果は前の節の括弧を付けた SQL と同じ Dave と Eve です。文字列の条件は全体を括弧で囲むだけなので、中の括弧は自分で付けます。付けなければ、前の節の括弧の無い SQL と同じ5人が返ります。

値を条件の文字列に埋め込まない

条件の文字列に、Ruby の式展開（"name = '#{name}'"）で値を入れてはいけません。利用者が入力した値に ' が入っていると、値が SQL の一部として解釈されます。

Rails で実行

埋め込んだ SQL は name = 'x' OR '1'='1' となり、'1'='1' は常に TRUE なので8行すべてが合いました。入力の中の ' が文字列の終わりとして読まれ、その後ろの OR '1'='1' が条件として働いたためです。プレースホルダーやハッシュで渡すと、値の中の ' は \' に変換されます（エスケープ）。\' は文字列の終わりではなく文字の ' として読まれるので、名前がその文字列の利用者を探す条件のままです。入力が SQL の命令の一部として解釈されるこの攻撃を SQL インジェクションと呼びます。対策の全体は第33章「SQL インジェクションの対策」で扱います。

文字列の大文字と小文字

先頭を小文字にした alice で、name が Alice の行を探します。

Rails で実行

MySQL 8.4 の既定の照合順序（文字列の比べ方の規則）utf8mb4_0900_ai_ci は大文字と小文字を区別しないので、name = 'alice' が Alice の行に合いました。実行欄で SELECT id, name FROM users WHERE name = 'alice'; を実行すると0行です。SQLite の既定の比べ方（BINARY）はバイトをそのまま比べるので、大文字と小文字を区別します。

## INSERT で行を追加する（insert）

INSERT は新しい行を追加する文です。INSERT INTO の後にテーブル名と値を入れる列の名前を括弧で並べ、VALUES の後に値を同じ順で並べます。列の名前を書くと、どの値がどの列に入るかを読み取れます。書かなかった列にはその列の既定値（値を指定しなかったときに入れる値として、列ごとに決めておく値）が入り、既定値の無い列には NULL が入ります。

実行欄の Example「追加して確認」を実行すると、結果 1 に「変更行数 1」が、結果 2 に Iris の行が表示されます。id は書いていませんが 9 が入り、created_at には既定値の 2026-01-01 が入っています。もう一度実行すると id が 10 の Iris が追加され、結果 2 は Iris の2行になります。Table / Schema の一覧の users でも確かめられます。

SQL を実行する：INSERT

「SQLの構造と内部処理」の段階のボタンは SELECT にだけ表示されます。INSERT だけを実行すると INSERT の文だけが表示されるので、サンプルのように SELECT を続けて、追加した後の表で段階を確かめます。

id の割り当て

サンプル DB の id の列は SQLite の INTEGER PRIMARY KEY で、SQLite が行ごとに持つ番号（rowid）の別名です。id を書かなければ、ふつうはその時点の最大の番号に1を足した値が入ります。そのため、最大の番号の行を削除すると、同じ番号がまた使われることがあります。Example を2回実行した後に次の SQL を実行すると、新しい Iris の id も 10 になります。

MySQL の AUTO_INCREMENT は一度割り当てた番号を再び使いません。同じ操作を、mysql コマンド（入力した SQL を MySQL に送って結果を表示するコマンド）で MySQL に対して行いました。mysql> の後が入力した SQL、-> で始まる行はその続き、罫線で囲んだ表が結果です。MySQL のテーブルの created_at には既定値が無いので、今の日時を返す NOW(6)（6 は秒の小数点以下の桁数）を書いています。

mysql コマンドで実行（MySQL 8.4.13。サンプル DB と同じ行を入れた直後）

LAST_INSERT_ID() は直前の INSERT で割り当てた番号を返す関数です。MySQL は削除した 9 を使わずに 10 を割り当てました。

データベースへの変更は、確定させる前なら取り消せます。この取り消しをロールバックと呼び、次の節のログで確かめます。InnoDB はロールバックした INSERT が割り当てた番号も再び使いません。そのため、id には抜けができることがあります。本番のテーブルで id の番号が飛んでいても、行が削除されたとは限りません。

制約に合わない行

次の SQL を1つずつ実行して、エラーを確かめます。

1つ目は name を書いていないので name が NULL になり、「NOT NULL constraint failed: users.name」で失敗します。NOT NULL の列に NULL を入れようとしても、空の文字列や 0 に置き換えられることはなく、制約のエラーになります。2つ目は存在しない部署 99 を指そうとして「FOREIGN KEY constraint failed」で失敗します。どちらも行は追加されません。MySQL では次のエラーになりました。

mysql コマンドで実行（MySQL 8.4.13）

ERROR の後の 1048 や 1452 は MySQL のエラー番号で、その後がメッセージです。外部キーのエラーの括弧の中は、違反した制約を表します。`ch35`.`users` は ch35 というデータベースの users テーブル、fk_rails_f29bf9cdf2 は Rails が外部キーの制約に付けた名前です。FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) は、department_id が departments の id を指す制約であることを表します。Rails の例外にも同じメッセージが入るので、この部分から、どのテーブルのどの列が存在しない行を指したかを読み取れます。

最後の例は整数の列 age に 'twenty' を入れようとしてエラーになりました。MySQL 8.4 の既定の SQL モード（SQL の文法や値の検査のしかたを切り替える MySQL の設定）には strict モード（STRICT_TRANS_TABLES）が含まれます。strict モードでは、不正な値や足りない値はエラーになり、その文は取り消されます。

SQLite は列の型を厳密には検査せず、INTEGER の列に数値として読めない文字列を入れると、文字列のまま保存します。実行欄で同じ値の INSERT と、age の値とその型を表示する SELECT を実行します。

INSERT はエラーにならず、結果 1 は「変更行数 1」です。typeof は値の型を返す SQLite の関数で、結果 2 の Kate の行は age が twenty、typeof(age) が text です。ほかの行の typeof(age) は integer です。

成功する文と失敗する文をまとめて実行すると、実行欄は「エラー前の文は実行済みです」と表示します。

2つ目の INSERT のエラーで止まりますが、結果 1 の Leo の行は取り消されずに残ります。すべての文が成功したときだけ確定させるには、複数の文をまとめて確定するか、まとめて取り消す仕組みであるトランザクションを使います（第20章「Transaction：まとめて確定し、まとめて取り消す」）。試した後は「サンプルDB初期化」で元に戻すと、次の節からの結果が本文と合います。

## create! と save：DB の制約とバリデーション（insert-rails）

INSERT にあたる Active Record のメソッドは create!（または new の後の save）です。名前の最後の ! は、保存できなかったときに例外を投げることを表します。実行欄と同じ Iris を MySQL のサンプル DB に2回追加しました。

Rails で実行

create! は BEGIN でトランザクションを始め、INSERT を送って COMMIT で確定します。BEGIN の後に送った SQL の変更は、最後に COMMIT を送ると確定し、代わりに ROLLBACK を送るとすべて取り消されます。渡していない created_at には Rails が今の日時を入れました。戻り値は保存した User で、MySQL が割り当てた id が入っています。new・save・create の使い分けは第21章「基本操作と使い分け」で扱います。

DB の制約が止めるもの

この時点の User には保存する前に値を検査する規則（バリデーション）を書いていません。そのため Active Record は値を検査せずに INSERT を送ります。name を nil にしたり、存在しない部署を指したりすると、MySQL の制約が INSERT を拒否します。

Rails で実行

name が nil のときは INSERT に NULL が入り、MySQL が拒否しました。Active Record はこのエラーを ActiveRecord::NotNullViolation の例外にして、トランザクションを ROLLBACK で取り消します。外部キーのエラーは ActiveRecord::InvalidForeignKey になりました。渡していない department_id も NULL として INSERT に入っています。これが partial_inserts = false の動作です。

一方、空の文字列 "" は NULL ではないので、NOT NULL の制約を通り、名前が空の利用者が保存されました。

バリデーションが止めるもの

NOT NULL が止めるのは値が無いことだけです。空の名前を止めたり、利用者に分かる言葉で理由を返したりするには、モデルにバリデーションを書きます（第24章「保存する前に値を検証する」）。User に presence の検証を加えて試しました。

Rails で実行（User に validates :name, :email, :age, presence: true を加えた）

presence は値が nil、空の文字列、空白だけの文字列のときに失敗します。失敗すると、save は SQL を送らずに false を返し、理由を errors に入れます。save! と create! は ActiveRecord::RecordInvalid の例外を投げます。空の文字列も、今度は保存されません。

save(validate: false) や insert_all（複数の行を1つの INSERT で追加するメソッド）は、バリデーションを実行しません。b.save(validate: false) はバリデーションを飛ばして INSERT を送り、MySQL の NOT NULL の制約が NULL を止めました。

新しく作る Rails のアプリケーションでは、belongs_to の関連に、関連先が存在することを確かめるバリデーションが付きます。Order の user_id に存在しない 999 を入れると、Active Record が SELECT で users を探し、見つからないので「User must exist」で止めました。この章のスクリプトでは、belongs_to_required_by_default = true がこのバリデーションを付けています。User の belongs_to :department には optional: true を書いたのでこのバリデーションが無く、前の例の存在しない部署 99 は MySQL の外部キーの制約で止まりました。

2つの検査の使い分け

バリデーションと DB の制約は検査する場所と止める範囲が違います（図 17-5）。

バリデーションは SQL を送る前に Rails のプロセス（実行中の Rails のアプリケーション）の中で値を検査します。利用者に見せるエラーメッセージを作れるのが利点です。ただし、バリデーションを実行しないメソッドや、別のアプリケーション・mysql コマンドからの書き込みは検査しません。2つの処理が同時に同じメールアドレスを保存すると、重複を見つけられないこともあります（第24章「一意性の検証と競合」）。両方の処理が、相手が保存する前に重複の有無を確かめると、どちらも「重複なし」と判定するからです。この重複は、同じ値を2つの行に入れられなくする一意の索引を DB に作って止めます。

DB の制約は、どの経路から来た書き込みも MySQL が検査します。ただし違反は例外として Rails に届くので、そのままでは利用者に分かるメッセージになりません。

どちらの検査で止まったかは、例外のクラスで見分けられます。ActiveRecord::RecordInvalid は、バリデーションが止めた保存です。ActiveRecord::NotNullViolation や ActiveRecord::InvalidForeignKey は、SQL が MySQL まで届いてから制約に拒否されたことを表します。バリデーションを通らないメソッドを使ったか、その規則をバリデーションに書いていなかったかのどちらかです。

Rails ガイドもモデルのバリデーションを勧めたうえで、ほかのアプリケーションが同じデータベースを使う場合はデータベースの制約も使うとよいと書いています。NOT NULL・外部キー・CHECK を DB に置き、利用者に理由を示したい規則はバリデーションにも書けば、一方を通らない経路でも、もう一方で止められます。

図 17-5 バリデーションと DB の制約この節の実行結果をまとめた模式図。破線の箱は保存できなかった場合を表す。

## UPDATE で値を書き換える（update）

UPDATE は既存の行の値を書き換える文です。UPDATE の後にテーブル名を、SET の後に「列 = 新しい値」をカンマで区切って並べ、WHERE で書き換える行を指定します。WHERE を省くと、テーブルのすべての行が書き換わります。

実行欄の Example「1行を更新」を実行すると、結果 1 は「変更行数 1」、結果 2 は age が 21 になった Alice の行です。WHERE の id = 1 に合う1行だけが変わりました。

SQL を実行する：UPDATE

UPDATE は WHERE の条件に合う行を探してから、その行の値を書き換えます。書き換える前に同じ WHERE で SELECT を実行し、対象の行を確かめておくと、意図しない行の書き換えを防げます。部署1の利用者の年齢を1ずつ増やす例で試します。

最初の SELECT で対象が Alice・Bob・Frank の3行だと確かめられます。UPDATE の変更行数は 3 で、最後の SELECT では3人の age がそれぞれ1増えています。age = age + 1 の右辺の age は、その行を書き換える前の値です。

WHERE を省いた UPDATE

実行欄で UPDATE users SET age = 0; を実行すると、変更行数は 8 になり、全員の age が 0 になります。試した後は「サンプルDB初期化」を押してください。

CHECK 制約に合わない値への書き換えは失敗します。UPDATE accounts SET balance = -1 WHERE id = 3; は「CHECK constraint failed: balance >= 0」になり、balance は 8000 のままです。MySQL 8.4 も CHECK 制約を INSERT と UPDATE で検査し、違反するとエラーにします。

索引（値から行を早く探すための仕組み）のある列を書き換えると、データベースは索引も書き換えます。索引は第19章で、2つの処理が同じ行を同時に書き換えるときの動作（ロック）は第20章のシミュレーターで扱います。

変更行数の数え方

Example の「1行を更新」をもう一度実行すると、age は 21 のままですが、SQLite は WHERE に合った行を数えるので、変更行数は 1 です。mysql コマンドは、条件に合った行（Rows matched）と値が変わった行（Changed）を分けて表示します。

mysql コマンドで実行（MySQL 8.4.13）

## update! と update_all（update-rails）

1行を書き換えるときは、行を読んでから update!（または update）を呼びます。サンプル DB を初期化した状態から実行しました。

Rails で実行

update! は渡した値を代入してから save! を呼びます。UPDATE の SET には値が変わった age だけが入り、WHERE には主キーの id が入りました。同じ値でもう一度 update! を呼ぶと、変わった列が無いので SQL を1つも送らずに true を返しました。どの列が変わったかを記録する仕組みは第21章「変更の追跡」で扱います。

update と update! は保存の前にバリデーションを実行します。presence の検証がある User で name を nil にすると、update は SQL を送らずに false を返し、update! は例外を投げました。CHECK 制約の違反は ActiveRecord::CheckViolation になりました。

Rails で実行

update_all でまとめて書き換える

条件に合う複数の行を1つの UPDATE で書き換えるときは、where で作った Relation に update_all を呼びます。1つ目の式は部署の無い利用者（Hana）の department_id を 3 にします。2つ目以降は、前の節の「部署1の利用者の年齢を1ずつ増やす」操作です。update_all の前に、同じ Relation の to_sql と count で WHERE と対象の行の数を確かめています。

Rails で実行

update_all は Relation の条件を WHERE にした UPDATE を1回だけ送り、変わった行の数を返します。行を読み込まず、User のインスタンスも作りません。そのため、バリデーションもコールバックも実行しません。コールバックは保存や削除の前後に実行するようにモデルに登録した処理です。また、モデルを通して保存すると Rails は更新日時の updated_at の列も書き換えますが、update_all は書き換えません（サンプルの users には updated_at の列がありません）。文字列を渡すとそのまま SET に入るので、age = age + 1 のように今の値を使って書き換えられます。

WHERE の無い更新

Relation に条件が無ければ、update_all は WHERE の無い UPDATE を送ります。すべての行が書き換わっても元に戻せるように、ここではトランザクションの中で実行し、ActiveRecord::Rollback で取り消しました。transaction のブロックの中で ActiveRecord::Rollback を raise すると、Active Record はブロックの中で送った変更を ROLLBACK で取り消し、この例外をブロックの外には伝えません。次のログでは、2つの式のどちらも最後が ROLLBACK で、行は書き換わっていません。

Rails で実行

User.update_all(age: 0) は UPDATE `users` SET `users`.`age` = 0 を送り、条件を付け忘れるとすべての行が書き換わることが分かります。クラスの update に id を渡さずに属性だけを渡した場合も、すべての行が対象です。User.update(age: 30) は全員を読み込み、1行ずつ update します。1行だけを書き換えるつもりなら、User.update(1, age: 23) のように id を渡すか、find で読んでから update します。

## DELETE で行を削除する（delete）

DELETE は行を削除する文です。DELETE FROM の後にテーブル名を書き、WHERE で削除する行を指定します。WHERE を省くと、すべての行が削除の対象になります。

実行欄の Example「参照のない行を削除」は、注文も口座も持たない Hana（id 8）を削除してから users を表示します。変更行数は 1 で、結果 2 は Hana のいない7行です。次に Example の「外部キー制約を試す」（DELETE FROM users WHERE id = 1;）を実行すると、「FOREIGN KEY constraint failed」で失敗し、「SQLは完了しませんでした」と表示されます。Alice の行は残ったままです。

SQL を実行する：DELETE

Alice は orders の id 1・2 と accounts の id 1 から user_id で参照されています。Alice を消すと、それらの行（子の行）は存在しない利用者（親の行）を指すことになるので、外部キーの制約が削除を拒否しました。INSERT の節で存在しない部署 99 を指す行の追加を拒否したのと同じ規則です。

次の図は、実行欄で試した2つの DELETE と、users の行を参照する orders・accounts の行を並べたものです。中央の users の行から見てください。Alice の行は右の3行から参照され、Hana の行はどの行からも参照されていません。

Alice を参照する子の行と2つの DELETEサンプル DB の初期状態の模式図。破線の矢印は外部キーの参照（子の行の user_id → 親の行の id）を表す。users のほかの6行と、Alice 以外を参照する子の行は省略した。

削除のときの動作は外部キーを作るときの ON DELETE で変えられます。何も書かなければ、MySQL は参照されている親の行の削除を拒否します（NO ACTION。InnoDB では RESTRICT と同じ）。CASCADE を書くと子の行も一緒に削除し、SET NULL を書くと子の行の外部キーの列を NULL にします。サンプル DB は ON DELETE を書いていないので、削除は拒否されます。

WHERE を省いた DELETE FROM users; も外部キーのエラーで失敗します。続けて SELECT COUNT(*) FROM users; を実行すると、参照されていない行も含めて1行も削除されていないことが分かります。1つの文がエラーで止まると、その文が途中までに行った変更も取り消されるためです。参照されていないテーブルなら、WHERE の無い DELETE はすべての行を削除します。未払い（status が pending）の注文だけを削除するなら、WHERE を付けます。

変更行数は 2 で、orders には status が paid の4行が残ります。試した後は「サンプルDB初期化」で元に戻せます。

SQLite は外部キーの検査を既定では行わず、接続ごとに PRAGMA foreign_keys = ON で有効にします。MySQL の InnoDB は foreign_key_checks が有効（既定）の間、外部キーを検査します。mysql コマンドで Alice を削除すると、次のエラーになりました。

mysql コマンドで実行（MySQL 8.4.13）

INSERT の節のエラーは child row（子の行）の追加を拒否したもので、このエラーは parent row（親の行）の削除を拒否したものです。括弧の中は削除を止めた制約で、accounts の user_id が users の id を指す外部キーが表示されています。このメッセージから、Alice を参照する行が accounts にあると分かります。orders にも Alice を参照する行がありますが、メッセージに表示されたのは accounts の制約だけです。

## destroy・delete・delete_all・destroy_all（delete-rails）

まず、1行を削除する destroy と delete を比べます。サンプル DB を初期化した状態から実行しました。

Rails で実行

destroy は読み込んだインスタンスに対して呼び、トランザクションの中で DELETE を送ります。戻り値は削除したインスタンスで、destroyed? が true になります。参照されている Alice では、外部キーのエラーが ActiveRecord::InvalidForeignKey になって ROLLBACK され、destroy! も同じ例外でした。destroy! が自分で投げる例外は ActiveRecord::RecordNotDestroyed で、これはコールバックが削除を中断したときに使われます。Alice の削除を止めたのはコールバックではなく MySQL の外部キーの制約なので、destroy! でも InvalidForeignKey になりました。

クラスの delete は id を指定して DELETE を直接送ります。行を読み込まず、コールバックも実行しません。where に続ける delete_all も、条件に合う行を1つの DELETE で削除し、削除した行の数を返します。

複数の行を削除する

条件に合う行をまとめて削除するメソッドは destroy_all と delete_all です。1つ目の式は未払いの注文を destroy_all で削除します。2つ目と3つ目は、条件を付けずに delete_all を呼んだ場合です。前の例の続きなので、users は Hana・Grace・Frank を削除した後の5行です。

Rails で実行

destroy_all は条件に合う行を SELECT で読み込み、1行ずつ destroy します。1行ごとに BEGIN と COMMIT があるので、途中の行の削除が失敗しても、それより前に削除した行は削除されたままです。全体をまとめて確定させたいときは transaction のブロックで囲みます（第25章「トランザクションの開始と終了」）。行の数だけ SQL を送るので、多くの行を削除するときは時間がかかります。

delete_all は DELETE を1つ送るだけです。条件の無い Order.delete_all は DELETE FROM `orders` で残りの4行をすべて削除しました（ロールバックしています）。ログの間にある 4 は、p が表示した delete_all の戻り値（削除した行の数）です。User.delete_all は外部キーのエラーで失敗し、users は1行も削除されませんでした（User.count の 5 は Hana・Frank・Grace を削除した後の行の数）。

dependent とコールバック

destroy と delete の違いは、コールバックを実行するかどうかです。has_many に dependent: :destroy を付けると、親の行を destroy するときに、関連する子の行も destroy するコールバックが登録されます。User の orders と accounts に付けて、Alice を destroy しました（ロールバックしています）。

Rails で実行（User に has_many :orders, dependent: :destroy と has_many :accounts, dependent: :destroy を書いた）

destroy は Alice の注文2件と口座1件を1行ずつ削除してから Alice を削除しました。User.delete(1) はコールバックを実行しないので、子の行が残ったまま削除しようとして外部キーのエラーになります。dependent: :restrict_with_error にすると、子の行があるときは削除せずに false を返し、errors に理由を入れます。

更新と削除のメソッドを、行を読み込むかどうかで分けると図 17-6 のようになります。

図 17-6 モデルを通すメソッドと SQL を直接送るメソッドこの節と「update! と update_all」の節の実行結果をまとめた模式図。

戻り値は、update! が true、update_all が変わった行の数、destroy が削除したインスタンス、delete と delete_all が削除した行の数、destroy_all が削除したインスタンスの配列です。

コールバックを通らないメソッドの一覧と、counter_cache（関連する子の行の数を親の行の列に記録しておく機能）などへの影響は第24章「検証とコールバックを通らないメソッド」で扱います。

## 送る SQL と対象の行を確かめる（check-sql）

UPDATE と DELETE は条件を間違えると多くの行を一度に変えるので、コードが送る SQL と対象の行を次の方法で確かめます。

where・order・select などで作った Relation は SQL を送らない to_sql で確かめます。

呼んだ時点で SQL を送る update_all と delete_all は、同じ Relation の to_sql と count で WHERE と行の数を確かめてから呼びます。

create! や update! などが送る SQL は、開発環境のログ（log/development.log）や bin/rails console（アプリケーションを読み込んだ状態で Ruby の式を実行できるコマンド）の表示で確かめます。

データを残さずに試すときは、transaction のブロックの中で実行して ActiveRecord::Rollback で取り消すか、bin/rails console --sandbox を使います。--sandbox のコンソールはデータベースへの操作をトランザクションで囲み、終了するときにロールバックします。

SQL の実行計画を確かめる explain は第19章「MySQL の EXPLAIN と Relation#explain」と第22章「EXPLAIN で実行計画を読む」で扱います。

## まとめ（summary）

テーブルの1行が1件のデータ、列が項目です。主キーは行を1つに特定し、外部キーは別のテーブルの行を指します。NULL は値が無いことを表し、0 とも空の文字列とも違います。

SELECT の結果の順は、ORDER BY が無ければ保証されません。

WHERE は条件が TRUE の行だけを残します。NULL との比較は UNKNOWN になるので、NULL は IS NULL で探します。AND と OR を混ぜるときは括弧を付けます。

where のハッシュの条件は nil を IS NULL にしますが、文字列の ? に nil を渡すと = NULL になります。値はプレースホルダーかハッシュで渡します。

NOT NULL・外部キー・CHECK の違反は MySQL が例外にし、バリデーションの違反は INSERT・UPDATE を送る前に止まります。どちらかを通らない経路があるので、両方を使います。

UPDATE と DELETE は、WHERE を省くとすべての行が対象です。同じ条件の SELECT や count・to_sql で対象を確かめてから実行します。

update_all・delete・delete_all は SQL を1つ送るだけで、バリデーションもコールバックも実行しません。destroy と destroy_all はコールバック（dependent を含む）を実行します。

外部キーは存在しない行を指す行の追加と、参照されている行の削除を拒否します。
