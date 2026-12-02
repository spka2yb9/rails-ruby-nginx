# JOIN・集計・サブクエリ

利用者一覧に部署名を表示したり、注文の件数を利用者ごとに数えたりするには、複数の表を一緒に使います。表を結ぶ列に注目して、SQL を実行したときにどの行が残るかを確かめます。

- 対応する部署や注文がない人を一覧に残すかどうかで JOIN を選べる

- 行を絞る WHERE と、人数や合計を求めた後で絞る HAVING を使い分けられる

- 別の問い合わせの結果を条件に使い、同じ条件を Active Record でも書ける

## なぜテーブルを分けて JOIN でつなぐのか（why-join）

ユーザーの一覧に部署名を表示し、各ユーザーの注文の金額も並べたいとします。1つの表で済ませるなら、users の行に部署名の列や「注文1の金額」「注文2の金額」のような列を持たせることになります。すると、部署名を変えるときにその部署のユーザーの行をすべて書き換えなければならず、注文の件数は人によって0件から何十件まで変わるので、列の数も決められません。

そこで、部署・ユーザー・注文を別々のテーブルに保存し、行どうしの関係は相手の行の id を入れた列で表します。この列を外部キー（foreign key）と呼びます。この章の実行欄のサンプル DB では、users の department_id が departments の id を、orders の user_id が users の id を指しています。id のように行を1つに決める列（主キー）とテーブルの基本は第17章「データベースとテーブル」で扱いました。

サンプル DB のテーブル定義（public/sql/database/schema.js から。accounts は省略）

REFERENCES は外部キー制約で、存在しない部署の id を department_id に入れようとすると DB が拒否します（SQLite では PRAGMA foreign_keys = ON で検査が有効になります）。users の department_id には NOT NULL が無いので、部署に属さないユーザーも保存でき、サンプルデータでは Hana の department_id が NULL です。orders の user_id は NOT NULL なので注文は必ずどれかのユーザーに属しますが、注文が1件も無いユーザー（Dave・Frank・Grace・Hana）はいます。

図 18-1 サンプル DB の3つのテーブルと外部キー実行欄のサンプル DB（public/sql/database/seed.js）の行をもとにした図。accounts は省略。

図 18-1 は3つのテーブルの行と、外部キーが指す行を示しています。この章の結果はどれもこの8人と6件の注文から計算されるので、最初に全体を載せました。点線の矢印1本が外部キーの値1つに当たり、矢印が多く集まる行ほど JOIN したときに結果の行が増えます。たとえば Alice（id 1）と Eve（id 5）には注文が2件ずつあるので、users と orders を JOIN すると2行ずつになります。

Rails では外部キーを持つ側のモデルに belongs_to を、指される側に has_many を書きます（関連の宣言と内部の仕組みは第23章「関連の基本的な使い方」）。この章では同じ構造のテーブルを MySQL 8.4.13 に作り、Ruby 4.0.9・Rails 8.1.4.1 の Active Record から問い合わせた結果を載せます。モデルは次のとおりです。

この章で使うモデル

User の paid_orders は、orders と同じ orders テーブルを指す関連に条件を足したものです。第2引数の -> { where(status: "paid") } が関連に付ける絞り込みの条件で、user.paid_orders は status が paid の注文だけを返します。関連の名前 paid_orders からはモデルのクラスを決められないので、class_name: "Order" でクラスを指定しています。

MySQL のテーブルは create_table と、外部キー制約を付けた t.references で作りました。id は Rails の既定の bigint で、データは実行欄と同じ id と値で入れています。

## 正規化で更新する場所を一つにする（normalization）

利用者の行に部署 ID と部署名を両方保存すると、部署名を変えるたびに所属者全員の行を変更します。一部だけ古い値が残ると、同じ部署 ID に複数の名前が表示されます。また、所属する利用者がいない部署は利用者の表に登録できません。そこで、部署名を departments に保存し、users には参照先の department_id を置きます。

正規形 | 注文を例に確認すること | 分け方の例 |

第1正規形 | 商品 ID のリストを、検索や制約に使う明細として管理したい | 1件の注文に複数の明細行を持たせる |

第2正規形 | 明細のキーが注文 ID と明細番号の組でも、注文日時は注文 ID だけで決まる | 注文日時を注文の行に置く |

第3正規形 | 注文者名の現在値は、注文 ID から注文者 ID を経由して決まる | 注文者名の現在値を利用者の行に置く |

分けた表は、主キーと外部キーで対応付けて JOIN できます。User の belongs_to :department はこの対応を Ruby の関連として表します。利用者の名前や商品名を「注文時に控えた値」として保存する場合は、現在値と役割が異なります。列名や更新の条件にその違いを表します。

## 実行欄の可視化で確かめること（lab-views）

SQL を実行すると、結果の下に「SQLの構造と内部処理」が表示されます。どの段階で行が増えたり減ったりしたかを追えます。入力欄の使い方は第17章「この章の実行欄の使い方」を参照してください。

記述順：入力した SQL を MySQL の文法で解析し（node-sql-parser）、句ごとに並べたものです。ORDER BY の ASC・DESC を省略すると null と表示されますが、実行は昇順です。

論理的な処理順：FROM・WHERE・GROUP BY などのボタンを押すと、その段階までの句だけを残した SELECT を作り直して実行し、その時点の行を表示します。作り直した SQL は「この段階のプレビューSQL」で読めます。FROM の段階の表の id:1 のような列は、2つ目の表にある同じ名前の列（orders の id など）です。

JOIN: 行の対応：ON の条件だけで組み合わせた行を、各表の主キーと name 列を使って「users の id と name ↔ orders の id」のように並べます。WHERE を適用する前の対応で、相手の無い側は「NULL · no match」と表示されます。

GROUP BY: 行をグループへ：WHERE を通過した行を、GROUP BY のキーの値ごとに箱へ分けます。

Subquery: 内側の結果 → 外側の条件／表：SQL の中の別の SELECT を取り出して単独で実行し、その結果を表示します。

これらは理解のために SELECT を分解して実行し直した表示で、DB が実際に処理する順番や回数（実行計画）ではありません。次の制限があります。

表示の上限は、実行結果が200行、段階表示が40行、JOIN の対応が30行です。グループの図は WHERE を通過した行の先頭200行から、最大20グループ・各6行を抜き出します。COUNT などの集計値は DB が全件から計算し、実行結果と GROUP BY の段階の表に出ます。

段階表示の対象は基本的な SELECT で、WITH（CTE）・UNION・ウィンドウ関数を含む SQL は最終結果だけを表示します（どれもこの章の本文では使わない構文です）。MySQL の文法で解析できない SQL は可視化されませんが、SQLite で実行され、結果は表示されます。

複数の SQL を続けて書くと、最後の SELECT を、すべてを実行した後の DB の状態で可視化します。RANDOM() のような関数は、段階ごとの再実行で値が変わることがあります。

SQL はブラウザーのメインスレッド（画面の描画とクリックへの応答も受け持つ処理の流れ）で実行され、中断できません。大きな表どうしの CROSS JOIN のような重い SQL は、ブラウザーの操作を長く止めることがあります。

サンプル DB は同じページの実行欄で共有しています。結果が本文と違うときは「サンプルDB初期化」で最初の状態に戻します。各テーブルの列と先頭30行は「Index と実行計画・Table / Schema の一覧」で確認できます（実行計画は第19章）。

実行欄の SQL は sql.js（SQLite を JavaScript で動かすライブラリ）に含まれる SQLite 3.49.1 で実行されるので、記述順の表示が MySQL の文法によるものでも、結果は SQLite のものです。MySQL 8.4 との違いは「MySQL 8.4 と実行欄の SQLite の違い」の節にまとめます。

## JOIN：関連する行を横につなぐ（join）

SQL の構文と考え方

JOIN は2つのテーブルの行を条件に合うものどうしで組み合わせ、横につないで1つの表にします。ユーザー名と注文の金額を並べる SQL は次のとおりです。

FROM の後に2つのテーブルを INNER JOIN で並べ、ON の後に組み合わせる条件を書きます。users u の u はこの SQL の中だけで使うテーブルの別名で、どちらの表にもある id 列を u.id・o.id のように区別します。o.id AS order_id の AS は結果の列に名前を付けます。JOIN の種類は次のとおりです。

INNER JOIN：ON の条件に合う組だけを結果にします。相手の無い行は出ません。

LEFT JOIN（LEFT OUTER JOIN）：左側（FROM で先に書いた表）の行をすべて残し、相手の無い行では右側の表の列を NULL（値が無いことを表す特別な値）にします。

CROSS JOIN：条件を付けず、すべての組み合わせを作ります。8行と3行なら 8 × 3 = 24 行です。

どの JOIN でも、結果の行は組み合わせの数だけできます。1人に注文が2件あれば、その人は結果に2行現れます。

図 18-1 のデータで、users の行ごとに ON の条件 u.id = o.user_id に合う orders の行を探すと、次の表になります。右の2列は、その users の行から作られる結果の行の数です。

users の行 | user_id が一致する orders の行 | INNER JOIN | LEFT JOIN |

Alice（id 1） | id 1・id 2 | 2行 | 2行 |

Bob（id 2） | id 3 | 1行 | 1行 |

Carol（id 3） | id 4 | 1行 | 1行 |

Dave（id 4） | なし | 0行 | 1行（orders の列は NULL） |

Eve（id 5） | id 5・id 6 | 2行 | 2行 |

Frank・Grace・Hana（id 6〜8） | なし | 0行ずつ | 1行ずつ（orders の列は NULL） |

合計 | 6件 | 6行 | 10行 |

INNER JOIN と LEFT JOIN の違いは、一致する orders の行が無い4人の行を結果に入れるかどうかだけです。次の実行欄で、この行数を実際の結果と比べます。

実行欄で試す

SQL を実行する：JOIN

実行欄には Example の「LEFT JOIN」のサンプルが入力されています。実行して次の点を確かめます。

実行結果は10行で、Alice と Eve は2行ずつ、Dave・Frank・Grace・Hana は order_id と amount が NULL の1行ずつです。

「JOIN: 行の対応」の Dave などの行の右端は「NULL · no match」で、一致する orders の行が無かったことを表します。

論理的な処理順の FROM を押すと、JOIN した直後の10行（users と orders の全列）が表示されます。この段階では Alice の注文が id 2、1 の順に表示され、ORDER BY を押すと u.id、o.id の順に並びます。

Example で「INNER JOIN」を選び、「サンプルSQL挿入」を押してから実行すると6行になります。「CROSS JOIN」では users と departments のすべての組み合わせの24行になります。

INNER・LEFT・CROSS を切り替えると、行の組み合わせと件数を比べられます。LEFT JOIN では注文がない利用者も残ります。注文に条件を付ける場合は、次の2つの SQL のどちらでその利用者が残るかを比べます。

(1) は4行で、注文の無い4人の行と、pending（未払い）の注文の行が消えます。論理的な処理順の WHERE を押すと、10行が4行に減るところを確認できます。(2) は8行で、8人全員が残り、paid（支払い済み）の注文が無い Dave などは order_id が NULL です。

なぜそうなるか

JOIN は左の表の各行について ON の条件が真になる右の表の行を探し、見つかった組ごとに1行を作ります。図 18-2 の左は LEFT JOIN の結果の10行で、実線の6行が ON に一致した組、つまり INNER JOIN の結果です。点線の4行は相手が無かった左側の行で、LEFT JOIN だけが右側の列を NULL にして残します。右の CROSS JOIN は ON が無いので、users の8行と departments の3行のすべての組（24行）ができます。

図 18-2 INNER JOIN・LEFT JOIN・CROSS JOIN の結果の行実行欄のサンプル（LEFT JOIN・CROSS JOIN）の結果をもとにした図。MySQL 8.4.13 でも同じ行が返った。

図のとおり、結果の行の数は左の表の行の数ではなく、組み合わせの数で決まります。users は8行ですが、INNER JOIN の結果は6行、LEFT JOIN の結果は10行です。

ON と WHERE の違いは条件を判定する時点にあります。ON の条件は組を作るときに使われ、一致しなかった左側の行は LEFT JOIN が NULL の行として残します。WHERE は組み合わせが終わった後の行を判定します。NULL の行では o.status = 'paid' が NULL と 'paid' の比較になり、結果は真でも偽でもない UNKNOWN（不明）です。WHERE は真の行だけを残すので、NULL の行は消えます。図 18-3 は (1) の10行の判定と (2) の結果を並べたものです。MySQL のマニュアルも、ON は表をつなぐ条件に、WHERE は結果に含める行を選ぶ条件に使うのが一般的だと説明しています。

図 18-3 右側の表の条件を WHERE に置く場合と ON に置く場合実行欄で (1)・(2) を実行した結果をもとにした図。判定の列は説明のために加えた。

Active Record ではこう書く

関連を宣言したモデルでは、joins(:orders) が INNER JOIN、left_joins(:orders)（left_outer_joins の別名）が LEFT OUTER JOIN の SQL を作り、ON の条件は関連の外部キー（user_id）から組み立てられます。以下のコードでは、# の行が実行された SQL、=> の行が戻り値です。

MySQL 8.4.13・Rails 8.1.4.1 での実行結果

SQL の NULL は Ruby の nil になります。JOIN した表の列は "orders.id" のように表名を付けて指定します。:name や :id のようにシンボルで書いた列は、Rails が呼び出し元のモデルの表名を付けて `users`.`id` にするためです。users と orders のどちらにもある id は、シンボルでは users の列になります。

JOIN した表の条件は where(orders: { status: "paid" }) のようにハッシュで書けます。外側のキー orders が表の名前で、内側のハッシュがその表の列と値です。この条件は WHERE 句に入るので、LEFT JOIN と組み合わせると (1) と同じく NULL の行が消えます。ON に条件を入れるには、最初の節で宣言した条件付きの関連 paid_orders を JOIN します。

JOIN では、関連のスコープの条件が ON 句に入りました。「注文が1件も無いユーザー」は、LEFT JOIN して右側の主キーが NULL の行を選ぶと求められます（MySQL のマニュアルにもこの例があります）。Rails では where.missing がこの SQL を作り、反対の where.associated は INNER JOIN と IS NOT NULL の条件を作ります。

where.associated の結果に Alice と Eve が2回ずつ出るのは、INNER JOIN の結果が注文の数だけ行を持つからです。belongs_to の関連も JOIN でき、関連で表せない CROSS JOIN などは joins に SQL の文字列を渡します。

部署の無い Hana は joins(:department) では結果から消え、left_joins では部署名が nil になります。

注意点

has_many の関連を joins すると、親のレコードが相手の数だけ重複します。User.joins(:orders).count は 6、distinct を付けると 4 でした（下のコード）。Rails ガイドも、一意にしたいときは distinct を使うよう説明しています。IN や EXISTS のサブクエリでも重複を避けられます。

LEFT JOIN の右側の表の条件を where に書くと、INNER JOIN と同じ結果になることがあります。相手の無い行も残すなら、条件を ON に入れます。

JOIN の結果の順序は ORDER BY を書かない限り決まりません。

## joins と includes・eager_load の違い（join-loading）

joins はテーブルを結合して検索するための指定です。includes は、取得したレコードの関連を先読みします。N+1 は、一覧の各行で関連を読むたびに SQL が実行され、発行回数が件数に比例して増える問題です（第23章「N+1 問題」）。joins は SQL に JOIN を足すメソッドで、includes と eager_load は後で使う関連のレコードを先にまとめて読み込むメソッドです。ここでは3つのメソッドが実行する SQL と作られるレコードを、各ユーザーの注文の件数（u.orders.size）で比べます。

joins は SQL に JOIN を加えて行を絞るだけで、orders のレコードを読み込みません。u.orders.size は、関連が読み込み済みなら読み込んだレコードの数を返し、読み込んでいなければ COUNT の SQL を実行します。そのため u.orders.size がユーザーごとに COUNT を実行しました（4人で4回）。結果は注文のあるユーザーだけです。

includes はこの例では JOIN を使わず、users を読んだ後に orders を IN でまとめて読みました（関連を別の SELECT で読む preload と同じ動き）。SQL はユーザーの人数に関係なく2回です。注文の無いユーザーも含まれます。

eager_load は LEFT OUTER JOIN の SQL 1回で両方を読み、結果の10行からユーザー8件とそれぞれの注文を組み立てました。SQL の t0_r0・t1_r0 は Rails が付けた列の別名で、t0 が users、t1 が orders、r の後の数字がその表の中での列の番号です。users と orders のどちらにもある id も、この別名で区別して読み取れます。

orders を条件にだけ使い、注文のレコードを画面に出さないなら joins で足ります。一覧の各行で u.orders を読むなら includes を付けて、ユーザーごとの SQL を無くします（使い分けは第23章「joins との違い」）。

includes は関連の表を条件や並び順に使うと eager_load と同じ JOIN の SQL に切り替わり（判定は第23章「includes の判定」）、条件に合わない関連のレコードは読み込まれません。

1つ目では、Alice の注文は2件あるのに u.orders には paid の1件（id 1）しか入っていません。WHERE が JOIN の結果の行を絞った後で、残った行からレコードを組み立てるからです。paid の注文があるユーザーの注文をすべて表示したいなら、2つ目のように絞り込みをサブクエリにして読み込みと分けます。Rails ガイドも、読み込む関連に条件を付けることはできるが、この種の問い合わせには joins を使う方法を勧めると書いています。

次の図は、上の2つの書き方で u.orders に入る注文が決まるまでを、上から順に並べたものです。左が1つ目、右が2つ目で、下段の表を見比べると Alice と Eve の注文の数が違います。

includes と where で読み込まれる注文上のコードの実行結果をもとにした模式図。左の4行は図 18-3 の (1) と同じ行。色を付けた行は2つの書き方で u.orders の中身が違うユーザー。

## GROUP BY：行をグループにまとめて集計する（group-by）

SQL の構文と考え方

集約関数は複数の行から1つの値を計算する関数で、COUNT(*) は行の数、SUM(列) は合計、AVG(列) は平均、MAX(列)・MIN(列) は最大・最小を返します。GROUP BY を書かずに使うと、WHERE を通過した行全体が1つのまとまりになり、結果は1行です。

COUNT(*) は行の数（8）、COUNT(department_id) は department_id が NULL でない行の数（Hana を除く7）、COUNT(DISTINCT department_id) は NULL 以外の異なる値の数（3）です。GROUP BY を書くと、指定した列の値が同じ行が1つのグループになり、集約関数はグループごとに計算されます。結果はグループごとに1行です。

department_id はグループごとに値が1つに決まるので SELECT に書けますが、集約関数で包んでいないほかの列（name など）は値が1つに決まりません。この列の扱いは DB によって異なり、注意点で説明します。

実行欄で試す

SQL を実行する：GROUP BY

Example の「部署ごとの人数」が入力されています。実行して次の点を確かめます。

実行結果は4行で、department_id が NULL・1・2・3 のグループの人数は 1・3・3・1 です。NULL もひとつのグループになります。

「GROUP BY: 行をグループへ」では、1 の箱に Alice・Bob・Frank が、NULL の箱に Hana が入っています。メンバーの行の NULL は空欄で表示されます。

論理的な処理順の GROUP BY を押すと、8行がグループごとの4行になり、この時点の集約値も表示されます。

Example で「平均とNULL」を選んで実行すると、部署ごとの平均年齢（AVG(age)）と、NULL のグループだけ 0 になる non_null（COUNT(department_id)）が表示されます。

1つ目の例の COUNT(*) を AVG(age) に変えると、同じグループごとに、件数に代わって平均年齢が返ります。

グループの図の「表示対象内 COUNT」は図に入れた行の数で、SQL が COUNT(department_id) を計算していても行数を表示します。そのため「平均とNULL」の NULL のグループでは、図の COUNT は 1、実行結果の non_null は 0 です。図は先頭200行から作るので、行が多いと全件の集計値とも一致しません。集計値は実行結果か GROUP BY の段階の表で確かめます。

なぜそうなるか

図 18-4 は users の8行を department_id でグループに分け、各グループから集約値を計算する流れです。上段の箱がグループ、下段の表が SELECT の結果で、箱1つが結果の1行になることと、NULL の行もひとつのグループになることを示しています。

図 18-4 GROUP BY でグループに分けて集計する実行欄の「平均とNULL」に COUNT(*) を加えた SQL の結果をもとにした図。AVG(age) の値は、SQLite では 21.333333333333332、MySQL 8.4.13 では 21.3333 だった。

NULL どうしは通常の比較（=）では等しいと判定されませんが、GROUP BY では1つのグループにまとまります。SQLite のマニュアルは行をグループに分けるときは NULL どうしを等しいとみなすと書き、MySQL のマニュアルも GROUP BY では2つの NULL を等しいとみなすと書いています。

COUNT(列) が NULL を数えないのは、COUNT(X) が X が NULL でない値の数を返すと定められているからで、AVG と SUM も NULL を除いて計算します。COUNT(age) は age が NULL でない行を数えます。全行を数えるのは COUNT(*)、異なる年齢の数は COUNT(DISTINCT age) です。サンプル DB の age は NOT NULL なので、COUNT(age) と COUNT(*) はどちらも 8 になります。NULL を許す department_id を使うと違いが分かります。

Active Record ではこう書く

group で GROUP BY を付けて count・sum・average・maximum・minimum で集計すると、グループのキーと集計値のハッシュが返ります。

User.group(:department_id).count は、部署 ID をキーにしたハッシュを返します。NULL のグループのキーは nil です。SQL の count_all や users_department_id は、Rails が結果を読み取るために付けた列の別名です。

average の値は BigDecimal で、0.213333e2 は 21.3333 です。MySQL は整数の列の AVG を DECIMAL で返します。実行欄の SQLite の AVG は 21.333333333333332 のような浮動小数点数です。

注文の無いユーザー（id 4・6・7・8）は sum のハッシュにキーがありません。sums = Order.group(:user_id).sum(:amount) としておき、表示するときは sums.fetch(user.id, 0) のように既定値を決めます。

複数の列で group するとキーは値の配列になり、JOIN した表の列でもグループを作れます。

2つ目は INNER JOIN なので、部署の無い Hana は数えられません。集計値をハッシュではなくレコードの属性として受け取るには、select で集約関数の列に AS で別名を付けます。

ユーザーのいない部署があれば、相手の無い行の users.id は NULL なので、users_count が 0 の行として残ります。COUNT(*) と書くと、相手の無い行も1行と数えるので、ユーザーのいない部署が 1 になります。GROUP BY が departments.id だけでも departments.* を SELECT できる理由は、次の注意点で説明します。

注意点

GROUP BY に無く、集約関数でも包んでいない列を SELECT に書くと、実行欄の SQLite と MySQL 8.4 で結果が変わります。次の SQL を実行欄で試し、MySQL の結果と比べます。

SQLite はこのような列（bare column）の値をグループ内の任意の行から取ります。既定の ONLY_FULL_GROUP_BY が有効な MySQL 8.4 は、集約せずに参照する列について、GROUP BY の列から値が一つに決まるかなどを確かめます。上の Department の例が通ったのは、グループのキーである departments.id が主キーで、部署名も一つに決まるからです。

ERROR 1055 が出たら、エラーに書かれた列（上の例では name）でグループから何を取り出したいかを決めて、SQL を直します。

グループの中の最大や最小の値でよければ、MAX(name) のように集約関数で包みます。

その列でもグループを分けたいなら、GROUP BY department_id, name のように GROUP BY に加えます。グループの単位が部署から「部署と名前の組」に変わるので、名前がすべて異なるこの例では8人が1人ずつのグループになり、COUNT(*) はどれも 1 です。

グループの中のどの行の値でもよければ、MySQL の関数 ANY_VALUE(name) で包みます。

Active Record でも、SELECT や ORDER BY に GROUP BY に無い列が入ると同じエラーになります。

1つ目は group だけを付けて読み込み、SELECT が users.* のままになった例です。Rails ガイドの Order.group("status") の例も同じ形の SQL です。group を付けた Relation は、count などの集計のメソッドで終えるか、2つ目のように select で GROUP BY の列と集約関数だけを指定します。2つ目は、first が並び順の無い Relation に主キーの ORDER BY を足したため拒否された例で、order(:department_id).first のように並び順を指定すれば実行できます。

JOIN と集計を組み合わせるときは、COUNT が何の行を数えているかを確かめます。次の joins(users: :orders) は、departments に users を JOIN し、その users に orders を JOIN する書き方です。注文のあるユーザーの人数を部署ごとに求めるつもりで書いた1つ目と、数える対象を指定した2つ目を比べます。

JOIN してから集計すると、COUNT(*) は JOIN した後の行を数えます。上の Engineering の 3 は人数ではなく、Alice の2件と Bob の1件の注文の数です。人数なら distinct.count("users.id") とします。SUM も JOIN で増えた行の分だけ同じ値を重ねて足すことがあります。

グループの順序は ORDER BY を書かない限り決まりません。group(:department_id).order(:department_id).count のように指定します（count の別名を使った order(count_all: :desc) も動きました）。

対象の行が無いと、SQL の SUM・AVG・MAX は NULL を返します。Rails の sum はこれを 0 にし、average と maximum は nil を返しました。

## HAVING：集計した後のグループを絞り込む（having）

SQL の構文と考え方

WHERE はグループにまとめる前の1行ずつを判定し、HAVING は GROUP BY でまとめた後のグループを判定するので、COUNT(*) のような集約関数の値を条件に使えます。次の SQL は「20歳以上のユーザーが2人以上いる部署」を、人数の多い順に返します。

書くときは SELECT が先頭ですが、意味を考えるときは FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY の順に処理されるとみなします。この順番を論理的な処理順と呼びます。WHERE の時点ではグループが無く人数（COUNT(*)）が決まっていないので、「人数が2人以上」は HAVING に書きます。ORDER BY は SELECT の後なので、SELECT で付けた別名 user_count を使えます。

実行欄で試す

SQL を実行する：HAVING

入力済みのサンプルを実行すると、結果は department_id が 1（3人）と 2（2人）の2行です。

論理的な処理順のボタンを左から押すと、FROM で8行、WHERE で6行（19歳の Carol と17歳の Hana が消える）、GROUP BY で3グループ（1は3人、2は2人、3は1人）、HAVING で2グループ（Grace だけの部署3が消える）になります。

「GROUP BY: 行をグループへ」には部署3の箱も表示されます。この図は WHERE を通過した行を分けたもので、HAVING を適用する前の状態です。

WHERE を age >= 25 に変えると、集約前に Dave・Eve・Grace の3行になります。次に HAVING が、人数の条件を満たす部署2だけを残します。

なぜそうなるか

図 18-5 はこのサンプルの各段階で残る行とグループの数を、対応する Active Record のメソッドと並べたものです。行を減らす WHERE とグループを減らす HAVING が別の段階にあることを、数の変化で示しています。

図 18-5 論理的な処理順と、各段階で残る行・グループ実行欄の HAVING のサンプルで、論理的な処理順のボタンを順に押した結果をもとにした図。

この順番は SQL の意味を説明するための論理的な順番で、DB が実際に処理する順番ではありません。SQLite のマニュアルは、段階に分けた説明は説明のためのもので、どの DB もその手順どおりに処理する必要はないと書いています。

部署の人数は集約した後に決まるので、HAVING COUNT(*) >= 2 と書きます。WHERE に集約関数を書くと、SQLite は「misuse of aggregate: COUNT()」、MySQL 8.4.13 は「ERROR 1111 (HY000): Invalid use of group function」を返しました。ORDER BY に比較式を書くと、比較の結果で並べ替えます。行数は変わりません。

Active Record ではこう書く

Active Record では、where・group・having を呼んだ順序によらず、Rails が SQL の各句を構文どおりに並べます。

値が '20'・'2' と引用符付きなのは、MySQL のアダプター（Active Record の中で MySQL 向けの SQL の書き方を受け持つ部分）が ? に渡した数値を文字列として埋め込むからで、Rails のドキュメントは問い合わせを操作する攻撃を防ぐためと説明しています。比べる列 age は数値の列なので、MySQL は '20' を数値に変換して比べ、結果は変わりません。範囲のハッシュ where(age: 20..) なら `users`.`age` >= 20 と引用符なしで書かれました。

SQL のサンプルと同じ2列を、人数の多い順に受け取ることもできます。

戻り値は User のインスタンスの配列ですが、中身は部署ごとの集計の行で、u.id は nil です。Rails ガイドの having の例も、select の別名で集計値を読んでいます。user_count は users の列ではないので、Rails は表名を付けずに `user_count` と書きました。

注意点

集約関数を使わない条件は WHERE に書きます。MySQL のマニュアルは、HAVING は結果をクライアントに送る直前に最適化なしで適用されると書き、WHERE に書くべき条件を HAVING に書かないよう注意しています。

HAVING user_count >= 2 のような SELECT の別名は、MySQL 8.4.13 でも実行欄の SQLite でも使えました。MySQL のマニュアルによると、これは MySQL の拡張で、標準 SQL の HAVING で参照できるのは GROUP BY の列と集約関数の中の列です。

## サブクエリ：SELECT の結果を条件や表として使う（subquery）

SQL の構文と考え方

サブクエリ（subquery）は SQL の中に括弧で囲んで書いた別の SELECT で、置く場所によって使い方が変わります。

WHERE の IN の右側：内側の SELECT が返した値の集合に、外側の行の値が含まれるかを判定します。

FROM の中：内側の結果を1つの表として扱い、外側でさらに絞り込みます。この表を導出表（derived table）と呼び、MySQL では別名が必須です。

EXISTS の右側：内側の SELECT が1行以上返すかどうかを判定します。

3つ目の内側の SELECT は外側の列 u.id を参照しています。外側の行を参照するサブクエリを相関サブクエリ（correlated subquery）と呼び、外側の行ごとに u.id が変わるので内側の結果も行ごとに変わります。1つ目の内側は外側を参照しないので、単独で実行できます。1つ目と3つ目は同じユーザーを返します。

3つ目の SELECT 1 は、見つかった行ごとに定数の 1 を返す書き方です。EXISTS は内側に行があるかどうかだけを判定し、列の値を使わないので、列の代わりに 1 と書いています。

実行欄で試す

SQL を実行する：Subquery

入力済みの「WHERE IN」を実行すると、「Subquery: 内側の結果 → 外側の条件／表」に内側の SELECT とその結果（user_id が 1・3・5）が表示されます。実行結果は Alice・Carol・Eve の3行です。

Example の「FROM内Subquery」を実行すると、記述順の FROM は「(Subquery) AS totals」になり、論理的な処理順の FROM の段階に内側の結果（4人分の合計）が表として表示されます。WHERE の段階で合計 8000 の user_id 2 が消え、3行が残ります。

「相関EXISTS」を実行すると、サブクエリの欄に「相関Subquery: 外側の行を参照するため単独では実行できません」と表示されます。内側は外側の u.id が決まらないと実行できないからです。結果は WHERE IN と同じ3人です。

FROM の中のサブクエリから AS totals を消しても、実行欄の SQLite は同じ結果を返します。MySQL 8.4.13 は別名を必須とし、「ERROR 1248 (42000): Every derived table must have its own alias」を返しました。

なぜそうなるか

図 18-6 は同じ3人を求める IN（左）と相関 EXISTS（右）を並べたものです。左の内側の結果は1つの集合（1・3・5）で、外側のどの行にも同じ集合を使います。右は外側の行ごとに u.id を当てはめた内側の SELECT を考え、1行以上あれば TRUE、0行なら FALSE です。

図 18-6 IN のサブクエリと相関 EXISTS実行欄の「WHERE IN」と「相関EXISTS」の結果をもとにした図。右の表は外側の行ごとの判定を説明のために書き出したもの。

EXISTS は内側の SELECT が返す行があるかどうかだけを見て、SELECT の後に書いた列や値は結果に影響しません。EXISTS は内側の問い合わせの結果が1行以上あるかを判定します。SELECT 1 の列の値は判定に使いません。

図は問い合わせの意味を順に示したものです。SQLite のマニュアルでは、相関サブクエリは結果が必要になるたびに再評価し、相関のないサブクエリは1回だけ評価して結果を再利用すると説明しています。MySQL のオプティマイザーは、IN や EXISTS のサブクエリを準結合（semijoin）に変換して処理することがあります。選ばれた処理は実行計画で確かめます（第19章）。

Active Record ではこう書く

where のハッシュの値に Relation（まだ実行していない問い合わせ）を渡すと、Rails は IN のサブクエリを組み立てます。

IN のサブクエリは users の1行ごとに、id が内側の集合に含まれるかを判定するだけです。注文が何件あってもユーザーは1回しか結果に出ないので、joins(:orders) で Alice と Eve が2回ずつ出たような重複は起きません。

内側の Relation に select が無いときは、その表の主キー（2つ目では users.id）が SELECT されます。Rails 8.1.4.1 では次の部分の処理です。

activerecord/lib/active_record/relation/predicate_builder/relation_handler.rb（6〜21行目）

引数の attribute は where のキーに書いた外側の列（2つ目の例では orders.user_id）、value は値に渡した Relation（User.where(department_id: 2)）です。

value.eager_loading? の3行は、内側の Relation に eager_load が付いているか、includes が JOIN に切り替わる場合に、JOIN を含む問い合わせへ作り直す処理です。この節の例は該当しません。

value.select_values は select に渡した列の配列です。empty? が真なら、内側の Relation で select を呼んでいません。

composite_primary_key? は、主キーが複数の列でできているモデルで真になります。1つの列と比べる IN には使えないので、ArgumentError にしています。

value.select(value.table[model.primary_key]) が、内側の表の主キーの列を select に指定する行です。2つ目の例の内側が SELECT `users`.`id` になったのは、この行の結果です。

最後の attribute.in(value.arel) が「外側の列 IN (内側の SELECT)」の条件を作ります。value.arel は、Relation を SQL の文字列にする前の内部の表現です（第22章「Arel の構文木と SQL」）。

select を省くと主キーが使われるので、外側の列と比べたい列が内側の主キーでないとき（1つ目の例の orders.user_id）は select が必要です。付け忘れた場合の結果は注意点に載せます。

次の図は、call の判定を上から順に並べ、この節の2つの例と注意点の例がどちらの経路を通るかを書き込んだものです。経路は value.select_values.empty? の判定で左右に分かれます。

where に Relation を渡したときの call の判定relation_handler.rb の call の判定を上から順に並べた模式図。例ごとに、1行目が where に渡した Relation、2行目が内側の SELECT の列。eager_loading? はこの節の例では偽。

どちらの例も SQL は1回で、内側の Relation は SQL の文字列に組み込まれるだけです。pluck で id の配列を先に取り出すと、SQL が2回になり、id の数だけ IN のリストが長くなります。

FROM の中のサブクエリは from で書き、第2引数が別名です。下の Order.from(totals, :totals) は、Order の問い合わせの FROM を orders テーブルから、totals という別名を付けたサブクエリに置き換えます。where の total と pluck の totals.user_id は、どちらもサブクエリの結果の列です。SELECT は既定の `orders`.* のままなので、外側で読む列は select や pluck で指定します。

この例は2つ目のように HAVING でも同じ結果になります。FROM の中のサブクエリは集計した結果をさらに JOIN したり、もう一度集計したりするときに使います。

Rails 8.1 には EXISTS 用のメソッドがありません（引数なしの where に続けて呼べるのは not・associated・missing の3つです）。EXISTS は条件の文字列の ? に Relation を渡して書けます。Rails 8.1.4.1 の sanitization.rb は、? に Relation が渡されるとその SQL（to_sql の結果）を埋め込みます。

内側の "orders.user_id = users.id" が外側の users を参照する相関の条件です。Order.where(...).arel.exists を where に渡してもほぼ同じ SQL（SELECT 1 の代わりに `orders`.*）になりましたが、Arel（Active Record が SQL を組み立てるために内部で使うライブラリ）の SelectManager は Rails の公開 API の文書に含まれない（:nodoc:）クラスです。この章では、文字列の ? に Relation を渡す上の書き方を使います。

名前の似た exists? は、条件に合う行があるかを true・false で返し、呼ぶたびに SQL を1回実行する別のメソッドです（find の SELECT は省略）。

一覧のループの中で exists? を呼ぶとユーザーごとに SQL が実行されるので、注文のあるユーザーを SQL 1回で選ぶなら、EXISTS のサブクエリや where(id: ...) を使います。

注意点

内側の select を付け忘れると主キーどうしを比べる SQL になります。User.where(id: Order.where(amount: 10000..)) は `users`.`id` IN (SELECT `orders`.`id` ...) になり、注文の id（1・4・5）と同じ id のユーザー（Alice・Dave・Eve）を返しました。エラーにならないので、生成された SQL を確かめます。

NOT IN は、内側の結果に NULL があると1行も返らないことがあります（次の節）。

## 否定の条件と NULL：where.not・NOT IN・NOT EXISTS（not-and-null）

SQL の構文と考え方

NULL は値が無いことを表すので、department_id <> 1 のような比較は NULL の行で UNKNOWN になります（図 18-3 の WHERE の判定と同じ）。WHERE は真の行だけを残すので、否定の条件を書くと NULL の行は条件に合う側にも合わない側にも入りません。NULL かどうかは IS NULL・IS NOT NULL で調べます（第17章「WHERE で行を絞り、ORDER BY で並べる」）。

NOT IN のサブクエリでも同じことが起きます。「20歳未満のユーザーがいない部署」を NOT IN と NOT EXISTS で書きます。

実行欄で試す

この節には実行欄を置きません。サンプル DB はページの中で共有しているので、1つ前の「SQL を実行する：Subquery」の実行欄に上の2つの SQL を入力して実行します。

NOT IN の結果は0行です。サブクエリの欄を見ると、内側の結果は department_id が 2（19歳の Carol）と NULL（17歳の Hana）の2行です。

論理的な処理順の WHERE を押すと、FROM の段階の3行がすべて消えています。

NOT EXISTS の結果は Engineering と Design の2行です。相関サブクエリなので、サブクエリの欄には単独では実行できないと表示されます。

なぜそうなるか

id NOT IN (2, NULL) は id <> 2 AND id <> NULL と同じ意味です（MySQL のマニュアルは NOT IN を <> ALL の別名と説明しています）。AND は両方が TRUE のときだけ TRUE になり、どちらかが FALSE なら FALSE、残りの組み合わせでは UNKNOWN です。id <> NULL は常に UNKNOWN なので、AND の結果は FALSE か UNKNOWN で、TRUE にはなりません。SQLite のマニュアルの表でも、右側に NULL を含み左側の値が見つからないとき、NOT IN の結果は NULL です。

図 18-7 NOT IN と NOT EXISTS の判定実行欄で NOT IN と NOT EXISTS の SQL を実行した結果をもとに、部署ごとの判定を書き出した図。

図 18-7 は、内側に NULL が1つ入ると NOT IN と NOT EXISTS の結果が分かれる例です。NOT EXISTS は、その部署と一致する利用者がいないかを判定します。Hana の部署 ID は NULL なので、どの部署にも一致しません。NOT IN では、NULL と比較する結果が UNKNOWN になるため、WHERE に残る行が変わります。

Active Record ではこう書く

where.not はハッシュの条件を否定した SQL を作り、値が1つなら !=、配列やサブクエリなら NOT IN になります。Rails ガイドと API ドキュメントは、NULL を許す列に NULL 以外の値で where.not を書くと、その列が NULL のレコードは返らないと注意しています。

3つ目のように複数の条件を渡すと全体を NOT で包むので、両方に当てはまる Alice と Frank だけが除かれます。Hana が残るのは、department_id = 1 が UNKNOWN でも age = 20 が FALSE なので AND が FALSE になり、NOT で TRUE になるからです。

where.not にサブクエリを渡すと NOT IN になり、内側に NULL があると空の結果になりました。内側で where.not(department_id: nil) によって NULL を除くか、NOT EXISTS で書けば、Engineering と Design が返ります。内側の列が NOT NULL なら、この問題は起きません。たとえば orders.user_id は NOT NULL なので、User.where.not(id: Order.select(:user_id)) は Dave・Frank・Grace・Hana を返し、where.missing(:orders) と同じ結果でした。

注意点

否定の条件を書くときは、対象の列が NULL を許すかをスキーマで確かめます。NULL の行も含めるなら .or(User.where(department_id: nil)) のように明示し、NOT IN の内側の列が NULL を許すなら、NULL を除くか NOT EXISTS や where.missing で書きます。

NOT IN の結果が0件になる動作は、内側の SELECT が NULL を1つでも返すようになった時点から始まり、エラーは出ません。上の例では、部署の無い20歳未満のユーザーが Hana 1人いるだけで、どの部署も返りませんでした。NULL の行が無いテストデータでは再現しないので、内側の列が NULL を許すかどうかを列の定義で確かめます。

## MySQL 8.4 と実行欄の SQLite の違い（mysql-sqlite）

この章の SQL を実行欄の SQLite 3.49.1 と MySQL 8.4.13 で実行し、結果が異なったものをまとめます。MySQL のエラーは MySQL 8.4.13 で実際に表示されたものです。

確かめた SQL | 実行欄（SQLite 3.49.1） | MySQL 8.4.13 |

GROUP BY に無い列を SELECT（SELECT department_id, name, COUNT(*) … GROUP BY department_id） | グループ内のどれか1行の値を返す | ONLY_FULL_GROUP_BY により ERROR 1055 |

整数の列の AVG（AVG(age)） | 浮動小数点数（21.333333333333332） | DECIMAL（21.3333）。Rails の average は BigDecimal |

WHERE に集約関数（WHERE COUNT(*) >= 2） | misuse of aggregate: COUNT() | ERROR 1111 Invalid use of group function |

FROM の中のサブクエリに別名を付けない | 実行できる | ERROR 1248 Every derived table must have its own alias |

HAVING で SELECT の別名を使う（HAVING user_count >= 2） | 実行できる | 実行できる（MySQL の拡張） |

FULL OUTER JOIN | 実行できる | 構文エラー（ERROR 1064） |

表の最後の FULL OUTER JOIN は、左右どちらの表についても、相手の無い行を NULL で補って残す JOIN です。LEFT JOIN が残すのは左側の表の相手の無い行だけでした。MySQL 8.4.13 では構文エラーになるので、この章の本文では使っていません。

GROUP BY を使う SQL は、実行欄でエラーにならなくても、MySQL 8.4 の既定の設定（ONLY_FULL_GROUP_BY が有効）では拒否されることがあります。Rails のアプリケーションでは、開発環境の MySQL で実行するか、to_sql で生成された SQL を確かめてから使います。

## まとめ（summary）

SQL | Active Record（Rails 8.1） | 戻り値と注意点 |

INNER JOIN | joins(:orders) | Relation。相手の数だけレコードが重複する |

LEFT OUTER JOIN | left_joins(:orders) | 右側の表の条件を where に書くと NULL の行が消える |

LEFT JOIN … WHERE orders.id IS NULL | where.missing(:orders) | 相手の無いレコード |

GROUP BY と集約関数 | group(:department_id).count・sum・average | キーと集計値のハッシュ。NULL のキーは nil、average は BigDecimal |

HAVING | having("COUNT(*) >= ?", 2) | 集約した後のグループを絞る。行の条件は where に書く |

IN (SELECT …) | where(id: Order.where(…).select(:user_id)) | SQL は1回。select が無いと主キーが使われる |

FROM (SELECT …) AS t | from(relation, :t) | 外側で読む列を select や pluck で指定する |

EXISTS (SELECT …) | where("EXISTS (?)", relation) | 専用のメソッドは無い。exists? は true・false を返す別のメソッド |

NOT IN (SELECT …) | where.not(id: relation) | 内側に NULL があると空になる |

joins は行を絞るだけで、関連を読み込むのは includes・preload・eager_load です。行の条件は WHERE、集約値の条件は HAVING に書きます。
