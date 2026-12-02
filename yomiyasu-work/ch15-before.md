# トランザクション・ロック・接続プール

2人が同じ行を更新するときは、どの接続で、いつ値を読んだかが結果を左右します。Rails が MySQL の接続を貸し出すところから、更新の衝突や接続の空き待ちが起きるところまでを追います。

- 入れ子の transaction で、どの範囲の変更を取り消せるかを説明できる

- 古い値に基づく更新を検出する方法と、行を先にロックして待たせる方法を選べる

- 行のロックを待っている場合と、接続プールの空きを待っている場合を区別できる

## データベースとの接続（db-connection）

Rails のアプリケーションと MySQL は別々のプログラムです。デモでは、MySQL は Rails とは別のコンテナ（rbdemo-mysql）で動いています。SQL を送るには、まずアプリケーションが MySQL のサーバーにネットワークでつなぎ、ユーザー名とパスワードで認証を受けます。その後は、このつながりを通して SQL を送り、結果を受け取ります。このつながりを接続（connection）と呼びます。デモの Rails は mysql2 という gem（MySQL と通信するライブラリ）で接続を作ります。

MySQL は接続ごとに番号を付け、接続ごとに専用のスレッドで認証と SQL の処理を行います。スレッドは、1つのプロセス（実行中のプログラム）の中で同時に進められる処理の流れです（第39章「スレッドと同時に進む処理」）。デモで、2つのスレッドがそれぞれ接続を借りて待っている間に、メインのスレッドから MySQL の PROCESSLIST（MySQL が受け付けている接続の一覧）を読みました。CONNECTION_ID() は今使っている接続の番号を返す MySQL の関数です。

次のスクリプトは Thread.new で2つのスレッドを作ります。それぞれのスレッドは接続を借りて番号を表示し、借りたまま 1.5 秒待ちます。メインのスレッド（スクリプト自体を実行しているスレッド）は 0.5 秒待ってから自分も接続を借りるので、その時点では3つのスレッドが同時に接続を使っています。select_value は、SQL の結果の1行目の1列目の値を返すメソッドです。

conn.rb（bin/rails runner で実行。PROCESSLIST を表示する部分は省略）

実行結果（Rails 8.1.4.1・MySQL 8.4.13。最後の行の SQL は一部を省略）

PROCESSLIST の各行は左から接続の番号、接続元のアドレスとポート、データベース、状態、実行中の SQL です。2つのスレッドとメインのスレッドは、それぞれ別の接続（259・260・262）を使っていました。11 は同じコンテナで動いている開発サーバー（Puma）の接続です。COMMAND が Sleep の接続は、つながったまま次の SQL を待っています（図 25-1）。この例では、各スレッドは with_connection のブロックに入るときに接続を借り、抜けるときに返します。すでに接続を持つ場合の動作は「接続プール」の節で扱います。

本番で SQL の応答が返ってこないときも、この一覧の COMMAND と実行中の SQL の列を見れば、どの接続が何を実行しているかを確かめられます。

接続を作るには時間がかかります。mysql2 で、接続を作って SELECT 1 を送ってから閉じる処理と、作っておいた接続で SELECT 1 を送る処理を、200 回ずつ実行して比べました。

conntime.rb の実行結果（デモの Rails のコンテナから MySQL のコンテナへ接続）

接続を作る処理は、SQL を1つ送る処理の約15倍の時間がかかりました。そのため Rails は作った接続を閉じずに残しておき、後の SQL でも使います。この仕組みが接続プールです。

接続には、その接続だけの状態があります。トランザクション（複数の変更をまとめて確定し、まとめて取り消す仕組み。第20章「Transaction：まとめて確定し、まとめて取り消す」）も接続ごとにあり、ある接続で始めたトランザクションに、別の接続から送った SQL は入りません。上の例のように、Rails では同時に動くスレッドがそれぞれ別の接続を使うので、あるスレッドのトランザクションに、別のスレッドの SQL が入ることはありません。

図 25-1 アプリケーションと MySQL の接続上の2つの実行結果をもとにした図。

## トランザクションの開始と終了（transaction）

第20章「Transaction：まとめて確定し、まとめて取り消す」 では、Account.transaction のブロックで BEGIN から COMMIT までの範囲を決め、ブロックの中で例外が起きると ROLLBACK が送られることを確かめました。この節では、そのブロックの中で Rails が何をしているかを見ます。 ActiveRecord::Base.transaction は、そのスレッドが使っている接続（「データベースとの接続」の節）に、トランザクションを始めさせます。

下のコードに出てくるスタックは、最後に積んだものから順に取り出すデータの並べ方です。requires_new: true を付けて transaction を入れ子にすると、内側のトランザクションが外側の上に積まれ、内側のブロックが終わると上から取り除かれます。 ActiveRecord::Rollback は Rails が用意した例外で、ブロックの中で投げるとトランザクションを取り消しますが、ほかの例外と違ってブロックの外へは伝わりません。

この節では、Rails のソースで2つのことを確かめます。1つは、transaction のブロックの中でもう一度 transaction を呼んだときに何が起きるかです。もう1つは、BEGIN と COMMIT をいつ送るかです。

ActiveRecord::Base.transaction は、接続の transaction を呼びます。次の引用は、そのメソッドの引数と最後の分岐です。

activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb（355〜382行目、一部省略）

すでにトランザクションが開いていて、requires_new を指定していなければ、新しいトランザクションを作らずに今のトランザクションに参加します。そうでなければ within_new_transaction で新しいトランザクションを始めます。ブロックの中で ActiveRecord::Rollback が投げられると、ここで捕捉され、呼び出し元には伝わりません。引用の行とは次のように対応します。

current_transaction は、その接続で今開いているトランザクションのうち、一番内側のものを返します。何も開いていないときは、joinable? が false を返す NullTransaction というオブジェクトを返します。そのため、最初の transaction は else の側に進みます。

joinable? は、そのトランザクションに参加できるかを返します。通常の transaction で始めたものは true です。トランザクションが開いていて requires_new を渡していなければ if の側に進み、yield でブロックを実行するだけで終わります。BEGIN も COMMIT も ROLLBACK も送りません。「参加する」とは、この動作のことです。

最後の rescue ActiveRecord::Rollback は def に直接付いているので、メソッド全体が対象です。if の側と else の側のどちらのブロックで例外が投げられても、ここで捕捉します。rescue の中にはコメントしか無いので、例外はここで消えます。

else の側の within_new_transaction（transaction.rb）は、次の順に進みます。

begin_transaction で、新しいトランザクションを始めます（下の引用）。

ブロックを実行します。

ブロックから例外が出たら、rollback_transaction でそのトランザクションを取り消し、同じ例外をもう一度投げます。例外が出なければ commit_transaction で確定します。一番外側のトランザクションなら、送る SQL は ROLLBACK と COMMIT です。

取り消しの SQL を送るのは、else の側を通ったときだけです。if の側で参加したブロックの中で ActiveRecord::Rollback を投げると、取り消しの SQL は送られず、例外だけが消えます。この違いは「入れ子のトランザクション」の節で実行して確かめます。

次の図は、上の引用の分岐を上から順にたどれるように並べたものです。中央の条件で左の if の側と右の else の側に分かれます。どちらの側でも、ブロックから出た例外は一番下の rescue に届きます。

transaction の分岐と例外の行き先Rails 8.1.4.1 の database_statements.rb と transaction.rb を読んでまとめた模式図。青の太い矢印は、参加したブロックで投げた ActiveRecord::Rollback が、取り消しの SQL を送らずに rescue で消える経路を表す。if の側で例外が出ずにブロックが終わる経路と、BEGIN・SAVEPOINT を送る時点（図 25-2）は省略した。

トランザクションは、接続ごとの TransactionManager がスタックで管理しています。begin_transaction は、スタックが空なら RealTransaction（BEGIN と COMMIT）、すでに積まれていれば SavepointTransaction（SAVEPOINT）を積みます。SAVEPOINT は、トランザクションの途中に、そこまで戻れる位置を記録する SQL です。

activerecord/lib/active_record/connection_adapters/abstract/transaction.rb（527〜566行目、一部省略）

@connection.lock.synchronize do … end は、ブロックを同時に1つのスレッドだけが実行するようにします。1つの接続のスタックを、複数のスレッドが同時に書き換えないためです。

@stack は、開いているトランザクションを順に入れた配列です。空なら RealTransaction を、そうでなければ SavepointTransaction を作ります。SavepointTransaction の2番目の引数 "active_record_#{@stack.size}" は SAVEPOINT の名前で、すでに1つ積まれていれば active_record_1 になります。

materialize! は、BEGIN（SavepointTransaction では SAVEPOINT）を MySQL へ送るメソッドです。materialized? は、送った後かどうかを返します。mysql2 の接続では unless の中の if の側に進み、@has_unmaterialized_transactions = true で「まだ送っていないトランザクションがある」と記録するだけで、何も送りません。

最後に @stack.push でスタックに積みます。isolation・joinable・run_commit_callbacks は、作るオブジェクトにそのまま渡している値です。

トランザクションのオブジェクトを作っても、すぐには BEGIN を送りません（materialize! を遅らせる）。最初の SQL を送るときに、まだ送っていない BEGIN や SAVEPOINT を先に送ります。デモで中身の無い ActiveRecord::Base.transaction { } を実行すると、SQL は1つも送られませんでした。第24章で、BEGIN が INSERT の直前に送られていたのはこのためです。

遅らせると、SQL を1つも送らずに終わるブロックでは、BEGIN と COMMIT の2回の送信が無くなります。ログを読むときは、BEGIN の行が transaction do の位置ではなく、ブロックの中の最初の SQL の直前に出ることに注意します。ブロックの先頭に時間のかかる Ruby の処理があっても、その間はまだトランザクションが始まっていません。

図 25-2 は、左が接続のスタック、右上が requires_new: true を付けた入れ子、右下が付けない入れ子です。破線の矢印は、内側の transaction の SQL がスタックのどのトランザクションで実行されるかを指しています。

図 25-2 トランザクションのスタックRails 8.1.4.1 の transaction.rb・database_statements.rb を読んでまとめた模式図。

## 入れ子のトランザクション（nested）

保存処理を複数のメソッドへ分けると、呼び出した先でもtransactionを使っている場合があります。 コード上でブロックが入れ子でも、DBで独立したトランザクションを同じように入れ子にできるとは限りません。 Railsでは、通常は外側ですでに開始したトランザクションへ参加します。

SAVEPOINTはトランザクションの途中に取り消し用の位置を設けるDBの機能です。requires_new: trueを使う場合、対応するDBではこの機能で内側の範囲を分けます。 外側へ参加しただけなのか、取り消し位置を新しく設けたのかが、内側で失敗した後に残る変更を左右します。

内側の transaction で ActiveRecord::Rollback を投げたとき、requires_new の有無で結果が変わります。

requires_new を付けない内側の transaction は外側に参加しているだけなので、内側の ActiveRecord::Rollback は内側で捕捉され、何も取り消されずに外側が COMMIT しました。内側だけを取り消したい場合は requires_new: true を付け、SAVEPOINT を使います。ActiveRecord::Rollback 以外の例外はブロックの外まで伝わり、外側のトランザクション全体がロールバックされます。

## 分離レベルの指定（isolation）

COMMIT する前の変更は、ほかの接続からは見えません（第20章「Transaction：まとめて確定し、まとめて取り消す」）。 ほかの接続が COMMIT した変更が、自分のトランザクションの途中でいつから見えるかを決めるのが分離レベルです。 MySQL では READ UNCOMMITTED・READ COMMITTED・REPEATABLE READ・SERIALIZABLE の4つから選べ、既定は REPEATABLE READ です。

分離レベルによって、通常の SELECT がいつの時点のスナップショット（ある時点で確定していたデータの状態）を読むかが変わります。 分離レベルごとに読める値の違いと、スナップショットの仕組みは、第20章「Isolation Level：ほかのトランザクションの変更の見え方」 と同じ章の「MVCC：行のバージョンとスナップショット」の節で確かめました。この節では、Rails で分離レベルを指定したときの動作を見ます。

Rails では transaction(isolation: :read_committed) のように、トランザクションごとに分離レベルを指定できます。指定すると、RealTransaction の materialize! が begin_isolated_db_transaction を呼び、BEGIN の前に SET TRANSACTION ISOLATION LEVEL を送ります。この SQL は、次に始めるトランザクションの分離レベルを決めます（第20章「Isolation Level：ほかのトランザクションの変更の見え方」）。

分離レベルは、入れ子のトランザクション（SAVEPOINT）や、すでに開いているトランザクションに参加するときには指定できません。「トランザクションの開始と終了」の節で見た database_statements.rb は、参加するときに今のトランザクションと違う分離レベルが指定されていると TransactionIsolationError を投げます。参加するときは新しいトランザクションを始めないので、SET TRANSACTION を送る時点がありません。SAVEPOINT も外側のトランザクションの途中に設ける位置なので、内側の範囲だけを別の分離レベルにはできません。MySQL でも、SET TRANSACTION はトランザクションの途中では実行できません。

## 楽観的ロック（optimistic）

第20章「同じ行を同時に更新すると起きること」 では、2つのスレッドが同じ残高を読み、後から書いた値が先に書いた値を上書きしました。 楽観的ロックはこの上書きを保存のときに見つける方法です。 行にバージョン番号（更新のたびに増える番号）を持たせ、読んだ時点の番号と DB の番号が同じときだけ UPDATE すれば、読んだ後でほかの更新があったことが分かります。

ActiveRecord の lock_version は、このバージョン番号の列で、UPDATE のたびに1増えます。 編集を禁止するのではなく、更新が重なったときに例外で知らせるので、読み直しや入力のやり直しをどうするかはアプリケーションの側で決めます。

楽観的ロック（optimistic locking）は、更新が衝突することはまれだと考え、衝突したときだけ検出する方法です。テーブルに lock_version という整数の列があると、ActiveRecord は自動で有効にします。

activerecord/lib/active_record/locking/optimistic.rb（92〜122行目、一部省略）

UPDATE の WHERE に読み込んだときの lock_version を入れ、値を1増やします。他の誰かが先に更新していれば WHERE に一致する行が無く、変更された行数が 0 になるので StaleObjectError を投げます。同じ記事を2つのオブジェクトに読み込んで、順に更新しました。

フォームを開いてから保存するまでの間に他の人が更新した場合を検出できます。フォームに lock_version を隠し項目（画面には表示せずに、フォームと一緒に送る値）として入れて送り返すと、画面を開いた時点の値で比べられます。StaleObjectError を rescue して、最新の内容を読み直すよう利用者に伝えるのが一般的です。

## 悲観的ロック（pessimistic）

第20章「Lock：S ロックと X ロック」 で見たとおり、UPDATE は変更する行にロックを掛け、同じ行を変更するほかのトランザクションを COMMIT まで待たせます。 悲観的ロックはこのロックを、UPDATE より前の読む時点で掛ける方法です。SELECT ... FOR UPDATE は、読んだ行に UPDATE と同じ種類のロックを掛ける SELECT です。

在庫を読み、残数を確かめてから減らす処理なら、読む時点でロックを掛けておけば、確かめてから減らすまでの間にほかのトランザクションが同じ行を変えられません。 ロックは COMMIT か ROLLBACK まで持ち続けるので、その間に外部のサービスの応答などを長く待つと、ほかの処理の待ち時間も延びます。 楽観的ロックが保存のときに重なりを見つけるのに対し、悲観的ロックは重なる操作を待たせて順番に進めます。

悲観的ロック（pessimistic locking）は、読む時点で行をロックし、他のトランザクションの更新を待たせる方法です。Article.lock.find(5) は SELECT ... FOR UPDATE を実行します。MySQL のマニュアルによると、FOR UPDATE はその行に UPDATE と同じロックを掛け、ロックはトランザクションの COMMIT かロールバックで解放されます。

lock と with_lock で送金の更新の消失を防ぐ例は 第20章「送金で更新の消失を防ぐ書き方」 で確かめました。ここでは with_lock の実装と、ロックを待たない指定を見ます。レコードを読み込んだ後でロックするには with_lock を使います。

activerecord/lib/active_record/locking/pessimistic.rb（97〜104行目）

with_lock はトランザクションを開始し、lock! で reload(lock: true)、つまり FOR UPDATE 付きで読み直してからブロックを実行します（同じファイルの 69〜88 行目）。読み直すので、ブロックの中では最新の値を使えます。保存していない変更があるレコードで lock! を呼ぶと例外になります。

lock には SQL の文字列も渡せます。MySQL 8.4 の FOR UPDATE NOWAIT はロックを待たずにすぐ失敗し、FOR UPDATE SKIP LOCKED はロックされている行を結果から除きます。T1 が id=6 をロックしている間に、T2 で試した結果は次のとおりです。

SKIP LOCKED は、複数のワーカー（処理待ちの仕事を取り出して実行するプロセスやスレッド）が処理待ちの行を重ならないように取り出す処理に使えます。

## ロックの範囲と索引（lock-index）

索引は、列の値から行をすばやく探すために DB が作るデータです（第19章「インデックスは列の値の順に並べた別のデータ」）。 articles の author_id には索引があり、title にはありません。 EXPLAIN（SQL をどう実行する予定かを MySQL に表示させる命令。第19章「MySQL の EXPLAIN と Relation#explain」）で、2つの条件を比べました。

EXPLAIN の結果から type・key・rows の列を抜き出したもの（MySQL 8.4.13）

type が ALL は、表のすべての行を順に読む（全件走査）という意味で、rows は読む予定の行の数の見積もりです。 title で探すと表の約1万行を読み、author_id で探すと索引を使って 475 行だけを読みます。 FOR UPDATE や UPDATE のロックは、このとき読んだ行に掛かります。BEGIN の後で FOR UPDATE を実行し、主キーの側でロックが掛かった行を data_locks（MySQL がロックの状態を表示する表。第20章「Lock：S ロックと X ロック」）で数えました。

lockcount.rb の実行結果（数えた後は ROLLBACK）

一致したのは1件でも、title で探すと表の 10,004 行すべてにロックが掛かりました。author_id で探すと、ロックが掛かったのは一致した 475 行でした。 索引 index_articles_on_author_id の側にも、読んだ範囲にロックが掛かります。

InnoDB の FOR UPDATE や UPDATE は、条件に一致した行だけでなく、検索の途中で走査した索引のレコードにロックを掛けます。適した索引が無く表全体を走査すると、表のすべての行がロックされます。T1 が FOR UPDATE を実行している間に、T2 が別の行を UPDATE して確かめました。

図 25-3 ロックの範囲と索引上の実行結果を図にしたもの。ロックの種類（レコードロック、ギャップロック、ネクストキーロック）の区別は省略している。

一致したのは1件なのに、索引が無いために全行がロックされ、無関係な行の UPDATE が待たされました。悲観的ロックや、条件付きの update_all・delete_all を使う問い合わせは、EXPLAIN で索引が使われることを確かめておきます（第19章「MySQL の EXPLAIN と Relation#explain」）。

## 接続プール（pool）

「データベースとの接続」の節で見たとおり、接続を作るには SQL を1つ送るより長い時間がかかります。 SQL のたびに接続を作って閉じる代わりに、作った接続を残しておき、スレッドに貸し出して使い回すのが接続プールです。 SQL の条件や結果を保存する Relation やキャッシュとは異なり、通信に使う接続そのものを管理します。

プロセス内で複数の要求を進めるスレッド（第39章「スレッドと同時に進む処理」）があっても、貸し出せる接続数には上限があります。 空きがなければ、そのスレッドは接続を借りられるまで待ちます。 DBへSQLを送った後の応答待ちや、行のロック待ちとは別の待ち時間です。スレッド数だけを増やしても、この上限は自動では増えません。

ActiveRecord の接続プール（connection pool）が貸し出せる本数は、データベースへの接続設定を書く config/database.yml で決めます。Rails 8.1 の新規アプリケーションには次の行があります。

config/database.yml（rails new -d mysql で生成）

max_connections は、1つのプールで開く接続の上限です。接続を借りるときに空きが無ければ checkout_timeout（既定 5 秒）まで待ち、それでも得られなければ ActiveRecord::ConnectionTimeoutError になります。使われていない接続は idle_timeout（既定 300 秒）を過ぎると閉じられます。デモでは max_connections=2&checkout_timeout=1 を DATABASE_URL に付け、3つのスレッドから同時に接続を借りて 2 秒の SELECT を実行しました。

pool.stat を読むと、開いた2本がどちらも使用中（busy: 2）で、空きは 0、待っているスレッドが1つ（waiting: 1）です。 待っていた T3 は開始から 1.10 秒の時点で例外になりました。最初の返却は 2.02 秒です。T3 は接続を借りられず、自分の SELECT を MySQL に送るところまで進めませんでした。

図 25-4 スレッドと接続プール上の実行結果を図にしたもの。

接続の借り方には2つあります。

activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb（357〜362行目、452〜471行目）

lease.connection には、実行中のスレッドやファイバーが借りた接続が入ります。with_connection の if lease.connection は、すでに借りている接続をそのままブロックに渡す経路です。 空なら else で新たに借り、通常はブロックを抜けるときに release_connection で返します。ensure に書いてあるので、ブロックで例外が起きても返却処理を通ります。

lease_connection は sticky を真にして、ブロックをまたいで使うために接続を保持します。通常のリクエストでトランザクションを終えていれば、借りたままの接続は第14章の Executor が終了処理で返します。 Rails 7.2 以降は ActiveRecord::Base.connection の代わりに、この2つのどちらかを使うよう案内されています。

次の図は、1つのスレッドが接続を持っている区間を、借り方ごとに緑の帯で示したものです。上から、まだ接続を借りていないときの with_connection、lease_connection、すでに接続を借りているときの with_connection の順に並べています。帯の右端が接続を返す時点で、3段目の帯はブロックを抜けた後も続きます。

借り方ごとの接続を持つ区間上の引用と本文をもとにした模式図。緑の帯は接続を持っている区間、帯の上の線は with_connection のブロックの範囲を表す。prevent_permanent_checkout を指定したときの sticky の扱いは省略した。

プールの上限を決めるには、同じプロセスで同時に何本の接続が必要になるかを考えます。たとえば Puma の3スレッドが同じ DB を同時に使うなら、上限2本では上の T3 のように待つスレッドが出ます。 ワーカーを増やすとワーカーごとにプールができます。各プールの上限と、MySQL サーバー全体が受け付ける上限（デモでは 151）を合わせて見積もる例は第39章「ワーカー数・スレッド数・DB の接続数」にあります。

Rails 7.2 との違い

Rails 7.2.4 が生成する database.yml では、同じ設定を pool: と書きます。8.1 では pool が max_connections に改名され、min_connections・keepalive・max_age が追加されました。8.1 でも pool: は読まれます（hash_config.rb の max_connections が :pool を代わりに読む）。with_connection と lease_connection は 7.2 にもあります。

## まとめ（summary）

アプリケーションは MySQL に接続してから SQL を送ります。MySQL は接続ごとに専用のスレッドで処理し、接続を作るには SQL を1つ送るより長い時間がかかるので、Rails は接続を使い回します。

トランザクションは接続ごとの TransactionManager がスタックで管理し、BEGIN や SAVEPOINT は最初の SQL を送るときまで遅らせます。

requires_new なしの内側の transaction は外側に参加するだけで、内側の ActiveRecord::Rollback では何も取り消されません。

分離レベルを指定すると、Rails は BEGIN の前に SET TRANSACTION ISOLATION LEVEL を送ります。入れ子のトランザクションや、開いているトランザクションに参加するときには指定できません。

楽観的ロックは lock_version を WHERE に入れて衝突を StaleObjectError で検出し、悲観的ロックは FOR UPDATE で他のトランザクションを待たせます。with_lock は FOR UPDATE で読み直してからブロックを実行します。

ロックは走査した索引のレコードに掛かるので、索引が無いと無関係な行の更新まで待たされます。

接続プールに空きが無いスレッドは、SQL を送る前に checkout_timeout まで待ちます。各プロセスが同時に使う接続数と、MySQL 側の上限を合わせて見積もります。

BEGIN・COMMIT・ROLLBACK の動作、更新の消失、行のロックの待ち、分離レベルごとの読み取りの違い、ロック待ちのタイムアウトとデッドロックは、第20章で扱いました。

DBの列や索引を変更するときのロックとデプロイの順序は、第46章で扱います。
