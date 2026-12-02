# トランザクションと同時実行

口座から代金を引いた直後に処理が止まったら、送金はどうなるでしょうか。2人が同じ口座を同時に更新する例を1操作ずつ進め、どの変更が残り、どちらの処理が待つかを観察します。

- 送金の2つの更新をまとめ、失敗したときに両方を取り消せる理由を説明できる

- 2つの処理が同じ残高を読んで更新を失う順番と、ロックで防ぐ方法を説明できる

- ほかの処理の変更が見える時点と、互いにロックを待って先に進めなくなる条件を見分けられる

## 複数の更新をまとめる理由（why-transaction）

銀行の送金を例にします。第17章のサンプル DB の accounts テーブルは口座を表し、列は id（口座の番号）・user_id（口座を持つ利用者の id）・balance（残高）です。balance には「0 以上」という CHECK 制約が付いていて、残高が 0 未満になる変更は DB がエラーにします。口座1から口座2へ 1000 を送るには、次の2つの UPDATE を実行します。

口座1から口座2へ 1000 を送る

1つ目の UPDATE の後、2つ目を送る前にアプリケーションでエラーが起きたとします。MySQL は特に指定しなければ、SQL の文を1つ実行するたびにその変更を確定します。この動作を自動コミット（autocommit）と呼び、新しい接続では有効です。接続は Rails のアプリケーションや mysql コマンドが MySQL に SQL を送り、結果を受け取る通信の経路です。1つ目の UPDATE はすでに確定しているので、口座1は 9000 に減り、口座2は 10000 のままで、送った 1000 はどの口座にもありません。

Rails で from.update!(…) と to.update!(…) を、transaction のブロックで囲まずに続けて書いた場合も同じです。2つの update! の間で例外が起きると、1つ目の UPDATE だけが確定して残ります。

複数の変更を1つのまとまりとして扱う仕組みがトランザクション（transaction）です。BEGIN（START TRANSACTION と同じ）で始めると、その後の変更は COMMIT を送るまで確定しません。COMMIT はまとまりの中の変更をすべて確定し、ROLLBACK はすべて取り消します。2つの UPDATE を BEGIN と COMMIT の間に置けば、途中で失敗しても ROLLBACK で両方を取り消せます。Rails では transaction do … end のブロックが BEGIN と COMMIT・ROLLBACK を送ります（「Transaction」の節）。

この章の実験では MySQL 8.4.13 にサンプル DB と同じ構造のテーブルを作りました。口座1・2の残高は 10000、口座3は 8000 です。

実験に使ったテーブル（MySQL 8.4.13）

mysql コマンドで、2つの UPDATE の後に ROLLBACK を送りました。

BEGIN から ROLLBACK まで（mysql コマンド。表の枠線と実行時間は省略）

トランザクションの中の SELECT には自分の UPDATE の結果（9000 と 11000）が見え、ROLLBACK の後は2つとも取り消されて 10000 に戻りました。図 20-1 はトランザクションを使わない場合と、ROLLBACK・COMMIT で終える場合の結果を並べたものです。1000 がどこにも無い状態が残るのは、左の列だけです。

図 20-1 送金とトランザクション上の実行結果と、自動コミットの動作をまとめた図。

COMMIT する前の変更は、ほかの接続からは見えません。口座1だけが減った途中の状態を、ほかの利用者が読むことはありません（「Isolation Level」の節）。

## 同じ行を同時に更新すると起きること（concurrent-updates）

Web アプリケーションは複数のリクエストを同時に処理します。同じ利用者がボタンを2回押したときや、リクエストとジョブが同じ行を更新するときには、同じ行を扱う処理が重なります。Rails を動かす Puma は、複数のプロセス（実行中のプログラム）と、各プロセスの中の複数のスレッド（1つのプログラムの中で並行して進む処理の流れ）でリクエストを処理します（第39章「Puma が受け持つこと」）。Sidekiq のジョブも別のプロセスで動きます。

スレッドはそれぞれ別の接続で MySQL とやり取りし、トランザクションは接続ごとにあります（第25章「データベースとの接続」）。あるスレッドが BEGIN を送っても、別の接続を使うほかのスレッドの SQL はそのトランザクションに入りません。1つの接続で MySQL とやり取りしている間の状態をセッション（session）と呼び、この章では同時に動く2つのセッションを A・B と呼びます。

同じ口座から 1000 ずつ送金するリクエストが2つ、ほぼ同時に届いた場合を、Active Record（Rails 8.1.4.1、mysql2 0.5.7、Ruby 4.0.9）の2つのスレッドで再現しました。次の lib.rb は各実験で共通に使う準備で、thread は名前を付けたスレッドで接続を1つ借りてブロックを実行する補助メソッドです。

lib.rb（この章の実験で共通に使う準備。ログの整形と、残高を戻す処理は省略）

thread メソッドの中の各行は次のように働きます。

Thread.new do … end はブロックを新しいスレッドで実行します。呼び出した側はブロックの終わりを待たずに次の行へ進むので、thread("A") { … } と thread("B") { … } を続けて書くと、2つのブロックが同時に進みます。

Thread.current[:name] = name は実行中のスレッドに名前を覚えさせます。ログの各行に A・B を表示するために使います。

sleep delay は始める時刻をずらします。thread("B", 0.1) と書くと、B は A より 0.1 秒遅れて始まります。

with_connection は Active Record が持つ接続を1つ借りてブロックを実行し、終わると返します。A と B は別の接続を借りるので、別のセッションになります。Puma の2つのスレッドが別々のリクエストを処理している状態と同じです。

送金の処理は口座を2つ読み、Ruby で計算した残高を update! で保存します。全体をトランザクションで囲み、sleep 0.3 でその間のほかの処理を表しました。最後の [a, b].each(&:join) は2つのスレッドが終わるまで待ちます。

lost.rb

実行結果（口座1・2は 10000 から始めた）

ログの各行は左から、実験を始めてからの経過秒、スレッドの名前、Rails のログです。Rails のログは「モデル名と操作（SQL にかかった時間）SQL」の形で、SQL が終わった時点で出ます。

A も B も、相手が保存する前に口座1の残高 10000 を読みました。update! は Ruby で計算した 9000 をそのまま書くので、B は A の書き込みを同じ 9000 で上書きしました（図 20-2）。2回の送金はどちらも成功したのに、口座1は 8000 ではなく 9000 です。同じ行を読んで書き戻す処理が重なり、先の更新が失われる現象を更新の消失（lost update）と呼びます。

図 20-2 同時の送金で更新が消える上の実行結果を、口座1について図にしたもの。

トランザクションはほかのセッションが同じ行を読むことを止めないので、囲んでも防げませんでした。MySQL の通常の SELECT は読んだ行にロックを掛けません。防ぐには、ほかのセッションを待たせるロックを使うか、DB にある現在の値から計算する UPDATE を書きます。Rails での書き方は lock・with_lock・条件付きの update_all で、「送金で更新の消失を防ぐ書き方」の節で3つを比べます。この章では Transaction、Lock、Isolation Level、MVCC、Deadlock の順に、SQL の層での動きをシミュレーターで確かめてから、MySQL と Active Record で実際に送られる SQL を見ます。

## シミュレーターの画面と操作（simulator）

2つのセッションの動きは各節の実行欄で試せます。実行欄は教材「RailsエンジニアのためのSQL/データベース」の Transaction Simulator を組み込んだもので、MySQL の InnoDB を参考にした簡略なモデルです。InnoDB は MySQL が既定で使うストレージエンジン（テーブルの行を保存し、読み書きする部分）で、トランザクションとロックも InnoDB が処理します。シミュレーターは第17章〜第19章の SQL Editor のサンプル DB とは別に、accounts の2行（id が 1 と 2、残高はどちらも 10,000）だけを持ちます。実行欄ごとに独立していて、ページを再読み込みすると初期化されます。

実行欄は上から次の部分でできています。

再現シナリオ：「シナリオ」で手順を選び、「初期化して開始」の後に「次のステップ」を押すと1操作ずつ進みます。状態の欄には「2 / 4 完了 · 次: Tx A — UPDATE …」のように進み具合が出ます。実行欄はその節のシナリオを選んだ状態で表示されます。開始するとシミュレーターは初期化されますが、選んでおいた分離レベルは残ります。

Transaction A・B：セッションごとに、Isolation Level（BEGIN の前に選ぶ）、BEGIN・COMMIT・ROLLBACK のボタン、1文だけ書ける「セッションSQL」と「SQL実行」（Ctrl + Enter でも実行できる）があります。「SELECT」「S LOCK」「X LOCK」のボタンは、入力欄に SELECT balance FROM accounts WHERE id = 1; と、その末尾に FOR SHARE・FOR UPDATE を付けた文を入れます。その下に状態（IDLE・ACTIVE・WAITING・COMMITTED・ROLLED BACK）、トランザクションの番号（A#1 など）、Snapshot、保持している Lock、直前の結果、未コミットの変更が出ます。

Lock Table：Resource（accounts:1 は id が 1 の行）、Type（S LOCK・X LOCK）、Owner、State（HELD は持っている、WAITING は待っている）の一覧です。

Wait-for Graph：待ちの関係を矢印で示します。「B waits for A」は、B が A のロックの解放を待っていることを表します。

MVCC · 確定Versionと読み取り結果：行ごとの確定した Version と、未確定の値です。「← Tx A の直近SELECT」は、A が最後の SELECT で読んだものを示します。

操作ログ：実行した操作と結果の記録です。

S LOCK・X LOCK と Lock Table・Wait-for Graph は「Lock」の節、Snapshot は「Isolation Level」の節、Version は「MVCC」の節で、シナリオを進めながら説明します。

セッションSQL に書けるのは、BEGIN・COMMIT・ROLLBACK、id を等号で指定した SELECT（列は balance・id・*。FOR UPDATE・FOR SHARE・LOCK IN SHARE MODE を付けられる）、balance に数値を代入するか加減算する UPDATE です。それ以外の文はエラーになります。「Simulator初期化（2行とも10,000へ）」で初期の状態に戻ります。

シミュレーターは gap ロック・next-key ロック（行と行の間の隙間に掛けるロック）、Phantom、範囲の検索、古いバージョンの回収、ロック待ちのタイムアウト、データの永続化を再現しません。SERIALIZABLE は行単位の S ロックだけを使う限られたモデルです。デッドロックは検出して表示しますが、取り消すトランザクションは利用者が ROLLBACK のボタンで選びます（MySQL は自動で選びます）。これらの違いは各節で MySQL と Rails での実測と比べます。gap ロックと Phantom は「Isolation Level」の節、古いバージョンの回収は「MVCC」の節、ロック待ちのタイムアウトは「Deadlock」の節で扱います。

SQL Editor の BEGIN

第17章〜第19章の SQL Editor でも BEGIN・COMMIT・ROLLBACK を実行できますが、SQLite の1つの接続で動くので、2つのトランザクションを同時には動かせません。複数の文をまとめて実行して途中でエラーになっても、それより前の文は自動では取り消されません。

## Transaction：まとめて確定し、まとめて取り消す（transaction）

SQL の構文と考え方

トランザクションは複数の変更をひとまとまりにし、全体を確定（COMMIT）するか全体を取り消す（ROLLBACK）かのどちらかにします。

トランザクションが守る性質は、頭文字を取って ACID と呼ばれます。Atomicity（原子性）はまとまりの中の変更がすべて確定するかすべて取り消されること、Consistency（一貫性）は CHECK 制約などの決まりを満たした状態を保つこと、Isolation（分離性）は同時に動くトランザクションが互いの途中の状態をどこまで見るかを分離レベルで決めること、Durability（永続性）は COMMIT した変更がサーバーの停止などで失われないことです。分離レベルは「Isolation Level」の節で扱い、この節では Atomicity を確かめます。

シミュレーターで試す

シミュレーターで試す：Transaction

「送金 · まとめて確定」のシナリオで「初期化して開始」を押し、「次のステップ」を4回押します。A が BEGIN し、口座1を 1000 減らし、口座2を 1000 増やして COMMIT します。

3回目の後（COMMIT の前）、A の欄に「未コミット: accounts:1 → 9000 / accounts:2 → 11000」と出ます。MVCC の欄では各行の「Version 0 · balance = 10000」の上に「未確定 · A#1」の値が出て、Lock Table には accounts:1 と accounts:2 の X LOCK（Tx A・HELD）が出ます。Version は確定した値に付く番号で、初期値が Version 0 です。X LOCK は行を変更したトランザクションが COMMIT か ROLLBACK まで持つロックで、次の節で説明します。

4回目の COMMIT で両方の行に Version 1（created by A#1）が増え、Lock Table は空になります。2つの変更が1回の COMMIT で確定しました。

続けて、次の操作も試します。

もう一度開始して3回進め、A の ROLLBACK を押します。新しい Version は作られず、ロックも消え、残高は 10000 のままです。

COMMIT の前に B で BEGIN、「SELECT」、「SQL実行」の順に押します。B は待たずに「SELECT accounts:1 → 10000 · Version 0」を読み、A の未確定の変更は見えません。

COMMIT の前に A のセッションSQL で UPDATE accounts SET balance = balance - 20000 WHERE id = 1; を実行します。残高が 0 未満になるので「UPDATE失敗」になりますが、A は ACTIVE のままで、前の2つの UPDATE も残ります。

なぜそうなるか

引き落としだけが成功すると口座の合計が合わなくなるので、Atomicity によって2つの UPDATE を両方確定するか、両方取り消すかにします。ROLLBACK が取り消すのは、そのトランザクションの未確定の変更だけです。ほかのトランザクションがすでに COMMIT した変更は取り消さず、最初の UPDATE だけを残すこともしません（途中までを取り消すには SAVEPOINT を使います。第25章「入れ子のトランザクション」）。

文がエラーになったときは、その文だけが取り消され、トランザクションは続きます。CHECK 制約で確かめました。

CHECK 制約の違反（mysql コマンド。表の枠線と実行時間は省略）

2つ目の UPDATE はエラー 3819 になりましたが、1つ目（口座2の 30000）は残っています。ここで COMMIT すると、口座2だけが増えた状態が確定します。エラーの後はアプリケーションが ROLLBACK を送ります（MySQL のマニュアルも、重複キーのエラーなどで取り消されるのはその文だけだと説明しています）。シミュレーターで「UPDATE失敗」の後も A が ACTIVE のままだったのは、この動作に合わせたものです。Durability はシミュレーターでは再現せず、データはブラウザーのメモリーにあるので再読み込みで消えます。

Active Record ではこう書く

Active Record では transaction のブロックで範囲を決めます。ApplicationRecord.transaction と Account.transaction は同じトランザクションを使います。トランザクションはモデルごとではなく、DB の接続ごとにあるためです。1件の save や destroy は Rails がトランザクションで囲みますが、2つのレコードの更新を1つにまとめるには、自分で transaction のブロックを書きます。lib.rb の Account で、口座1・2を 10000 に戻してから実行しました。

成功した場合と、途中で例外が起きた場合（ログの時刻は省略）

ブロックが最後まで進むと COMMIT が、例外が起きると ROLLBACK が送られ、例外はそのままブロックの外へ伝わりました。BEGIN が最初の UPDATE の直前に送られているのは、Rails が BEGIN を最初の SQL まで遅らせるためで、中身の無い Account.transaction { } は SQL を送りません（第25章「トランザクションの開始と終了」）。

例外を外へ伝えずに取り消すには ActiveRecord::Rollback を投げます。ROLLBACK が送られ、transaction は nil を返しました。

Rails 8.1 では、CHECK 制約の違反（MySQL のエラー 3819）は ActiveRecord::CheckViolation になります。mysql コマンドで試した2つの UPDATE を、ブロックの中で実行しました。

MySQL だけなら1つ目の UPDATE が残る場面ですが、例外がブロックの外へ出るときに Rails が ROLLBACK を送るので、2つとも取り消されました。

注意点

取り消されるのは DB の変更だけです。例外の例でも、Ruby のオブジェクトの from.balance は 9000 のままでした。DB の値は reload で読み直します。

メールの送信、外部の API の呼び出し、Redis へのジョブの投入は ROLLBACK で取り消せないので、COMMIT の後で行います（第28章「トランザクションと投入の時刻」、第49章「一緒に確定する範囲を決める」）。

ブロックの中で ActiveRecord::StatementInvalid（CheckViolation などの親のクラス）を rescue して処理を続けないようにします。MySQL ではエラーの後もトランザクションが続くので、COMMIT まで進むと途中までの変更が確定します。次のコードでは、2つ目の update_all の CheckViolation をブロックの中の rescue で止めています。例外がブロックの外へ出ないので、Rails はブロックの終わりで COMMIT を送ります。mysql コマンドの実験で見たとおり MySQL には1つ目の UPDATE が残っているので、口座2だけが増えた状態が確定します。DB のエラーは transaction のブロックの外で rescue します。

書いてはいけない例：ブロックの中で DB のエラーを rescue して続ける

次の図は、ブロックの中で例外が起きたかどうかと、起きた例外をどこで捕まえたかによって、Rails が送る SQL と DB に残る変更がどう分かれるかをまとめたものです。左の列の問いを上から順にたどり、「はい」「いいえ」の矢印で右の列の結果に進みます。

ブロックの終わり方と送られる SQLこの節の実行結果をもとにした図。紫の箱は例外がブロックの外へ出て ROLLBACK が送られる所を表す。

Rails 7.2 との違い

ActiveRecord::CheckViolation は Rails 8.1.0 で追加された例外のクラスです。Rails 7.2 では CHECK 制約の違反は ActiveRecord::StatementInvalid として投げられます。

## Lock：S ロックと X ロック（lock）

SQL の構文と考え方

「同じ行を同時に更新すると起きること」の節では、A が口座1を読んでから書くまでの間に B も同じ行を読めたので、更新が消えました。A が読んだ時点で B を待たせれば、B は A の COMMIT の後の残高を読みます。この「待たせる」ために使うのがロックで、Rails では Account.lock.find(1) や account.with_lock と書きます。この節では、先に SQL でロックの種類と待ち方を確かめます。

ロック（lock）は同じデータへの競合する操作を順番に進める仕組みです。InnoDB は行の単位でロックを掛け、行のロックには2種類あります。

S ロック（共有ロック）（shared lock）：行を読むためのロックで、ほかのトランザクションも同じ行の S ロックを同時に持てます。

X ロック（排他ロック）（exclusive lock）：行を更新・削除するためのロックで、持っている間、ほかのトランザクションは同じ行の S ロックも X ロックも得られません。

両立しないロックを要求した側は、ロックが手放されるまで待ちます。これをロック待ち（lock wait）と呼びます。ロックは COMMIT か ROLLBACK まで持ち続けます。

FOR SHARE・FOR UPDATE を付けた SELECT をロック読み取り（locking read）と呼び、BEGIN で始めたトランザクションの中で使います。自動コミットのままでは文が終わるとトランザクションも終わり、ロックはすぐに手放されます。図 20-3 は、A の持つロック（左の列）と B が要求するロック（上の行）の組み合わせごとに、B が待つかどうかをまとめたものです。

図 20-3 S ロックと X ロックの両立MySQL 8.4 のマニュアル（InnoDB Locking・Locking Reads）をもとにまとめた図。

シミュレーターで試す

シミュレーターで試す：Lock

「Lock Wait · 解放で再開」のシナリオで「初期化して開始」を押し、「次のステップ」を進めます。

2ステップ目で A が口座1を 5000 に UPDATE し、Lock Table に accounts:1 の X LOCK（Tx A・HELD）が出ます。

4ステップ目で B が同じ行を UPDATE すると、B は WAITING になります。Lock Table に X LOCK（Tx B・WAITING）が増え、Wait-for Graph に「B waits for A」の矢印が、B の欄に「waiting for: accounts:1」「held / queued by: Tx A」が出ます。

5ステップ目の A の COMMIT で、操作ログに「Lock解放を検知 → 待機していたSQLを自動再開」と出て B の UPDATE が進み、A が確定した 5000 から 1000 を引いて「5000 → 4000」になります。6ステップ目の B の COMMIT で Version 2 · balance = 4000 ができます。

次に「Shared Lock · 共存と競合」を選んで開始し、7ステップを進めます。

3・4ステップ目で A と B が同じ行を FOR SHARE で読み、accounts:1 の S LOCK が2つ（Tx A・Tx B、どちらも HELD）並びます。

5ステップ目で A が UPDATE すると、X ロックが B の S ロックと両立しないので A が WAITING になり、「A waits for B」の矢印が出ます。

6ステップ目の B の COMMIT で A の UPDATE が再開し、A のロックは X LOCK に変わります。7ステップ目の A の COMMIT で Version 1 · balance = 5000 ができます。

最後に「Simulator初期化」を押し、A で BEGIN、「X LOCK」、「SQL実行」の順に押します（SELECT … FOR UPDATE）。B で BEGIN、「SELECT」、「SQL実行」と押すと、B は待たずに 10000 を読みます。B で「S LOCK」「SQL実行」と押すと WAITING になります。

なぜそうなるか

S ロック同士は両立するので、別々のトランザクションが同じ行を同時に FOR SHARE で読めます。X ロックは S とも X とも両立しないので、後から要求した側が待ちます。待っている文はエラーにならず、ロックが手放されると続きから実行されます。B の UPDATE が A の確定した 5000 から計算したのは、UPDATE が最新の確定済みの行を対象にするためです（「MVCC」の節）。

通常の SELECT は X ロックのある行でも待たずに確定済みのバージョンを読みます（一貫性読み取り。「MVCC」の節）。分離レベルが SERIALIZABLE のときだけは、トランザクションの中の通常の SELECT も S ロックを取るので待ちます。

Active Record ではこう書く

lock を付けた検索は SELECT … FOR UPDATE を送ります。「同じ行を同時に更新すると起きること」の節の送金を Account.lock.find で読むように変えて実行し、途中で、ロックの状態を表す performance_schema.data_locks を3つ目の接続から読みました。

locked.rb（lib.rb を読み込んで実行）

実行結果（口座1・2は 10000 から始めた。data_locks の接続の番号はスレッドの名前に置き換えた）

data_locks の各行は左から、ロックを持つ（または待つ）セッション、テーブル、索引、対象（TABLE は表、RECORD は行）、種類、状態（GRANTED は持っている、WAITING は待っている）、行の主キーの値です。索引はインデックスのことで（第19章「インデックスは列の値の順に並べた別のデータ」）、PRIMARY は主キーのインデックスです。InnoDB の行のロックはインデックスのレコードに掛かるので、どのインデックスの上のロックかが表示されます。A は口座1・2の X ロックを持ち、B は口座1の X ロックを待っていて、シミュレーターの Lock Table の HELD・WAITING と同じ状態です。X,REC_NOT_GAP は行の前の隙間を含まない、行だけの X ロックです。TABLE の IX は行に X ロックを掛ける前に表に掛けるインテンションロック（intention lock）で、シミュレーターには出てきません。

B の SELECT … FOR UPDATE は「Account Load (249.9ms)」で、A の COMMIT まで約 0.25 秒待ちました。B は A の COMMIT 後の値を読んだので、最後の残高は 8000 と 12000 で、更新の消失は起きていません。Rails のログは SQL が終わった時点で出るので、B が 0.10 秒ごろに送った FOR UPDATE の行は、待ちが終わった 0.35 秒に出ています。時刻の順に並べ直すと次のようになります。

時刻 | A | B | 口座1の確定した残高 |

0.03s | 口座1・2を FOR UPDATE で読む（10000）。2行の X ロックを持つ | | 10000 |

0.10s | sleep 0.3 の途中 | 口座1の FOR UPDATE を送る。A の X ロックと両立しないので待つ | 10000 |

0.34s | 口座1に 9000、口座2に 11000 を書く | 待っている | 10000（9000 は未確定） |

0.35s | COMMIT。ロックを手放す | FOR UPDATE の結果が返る。読んだ残高は 9000 | 9000 |

0.66s | | 9000 から 1000 を引いた 8000 を書く | 9000（8000 は未確定） |

0.67s | | COMMIT | 8000 |

ロックなしの実行（図 20-2）では B は 0.10 秒に 10000 を読みましたが、ここでは同じ読み取りが A の COMMIT の後まで待たされています。lock を付けても、検索が transaction のブロックの外にあると A は読んだ直後にロックを手放すので、B を待たせられません（この節の注意点）。

S ロックで読むには、lock("FOR SHARE") のように句を文字列で渡します。シミュレーターの「Shared Lock」と同じ手順で実行しました。

share.rb（data_locks を表示する部分は省略）

実行結果

A と B は同じ行の S ロック（S,REC_NOT_GAP）を同時に持ち、A の UPDATE の X ロックは B の COMMIT まで約 0.38 秒待ちました。TABLE の IS は行に S ロックを掛ける前に表に掛けるインテンションロックです。A は FOR SHARE の後に UPDATE も送ったので、IS と IX の両方を持っています。

注意点

ロック読み取りはトランザクションの中で使います。トランザクションの外の Account.lock.find(1) は、文が終わるとロックも手放すので、ほかのセッションを待たせません。

ロックを持つ時間が長いほど待つ処理が増えるので、トランザクションの中で外部の API の応答を待たないようにします（第49章「一緒に確定する範囲を決める」）。

ロックは検索で走査した索引のレコードに掛かり、適した索引が無いと条件に合わない行までロックされます（第19章「インデックスは列の値の順に並べた別のデータ」、第25章「ロックの範囲と索引」）。

この節の lock のように、読む時点でロックを取ってほかの処理を待たせる方法を、Rails のドキュメントは悲観的ロック（pessimistic locking）と呼びます。lock_version で衝突を見つける楽観的ロックは別の仕組みです。テーブルに lock_version という整数の列を持たせ、UPDATE の WHERE に読んだときの lock_version を入れます。ほかの処理が先に保存して値が変わっていると UPDATE は 0 行になり、Rails は ActiveRecord::StaleObjectError を投げます。読む時点ではロックを取らないので、読んでから保存するまでの間にほかの処理を待たせません（第25章「楽観的ロック」）。FOR UPDATE NOWAIT と SKIP LOCKED は第25章「悲観的ロック」で扱います。

## 送金で更新の消失を防ぐ書き方（lost-update-fix）

送金で更新の消失を防ぐ Active Record の書き方は3つあります。どれも口座1・2が 10000 の状態から、A と B が同時に口座1から 1000 ずつ送って確かめました。

1. lock で読んでから計算する

前の節の transfer_locked です。読む時点で X ロックを取るので、B は A の COMMIT を待ってから、その後の値で計算します。最後の残高は 8000 と 12000 でした。

2. with_lock で読み直す

読み込み済みのレコードをロックするには with_lock を使います。with_lock はトランザクションを始め、lock! でレコードを SELECT … FOR UPDATE で読み直してからブロックを実行します。

with_lock.rb

実行結果

B は with_lock の前に 10000 を読んでいましたが、with_lock が読み直したので、ロック後の残高は A の COMMIT 後の 9000 になり、最後は 8000 でした。lock! は、保存していない変更があるレコードでは例外になります。

3. 条件付きの UPDATE で DB の値から計算する

UPDATE accounts SET balance = balance - 1000 のように、DB の現在の値から計算させる方法です。update_all は変更した行の数を返すので、WHERE に「残高が足りる」という条件を入れ、0 行なら残高不足の例外にします。update_all(["balance = balance - ?", amount]) のように配列で渡すと、where("balance >= ?", amount) と同じく ? の位置に amount の値が入ります。

atomic.rb

実行結果

B の1つ目の UPDATE は A の X ロックを待ち（296.5ms）、A の COMMIT 後の 9000 から 1000 を引きました。UPDATE は最新の確定済みの行で WHERE を評価するので、残高が足りるかどうかも COMMIT 後の値で判断されます。続けて 5000 ずつ送ると、B の UPDATE は 0 行になり、InsufficientBalance で ROLLBACK しました。口座1は 8000 から始まり、A の COMMIT 後は 3000 です。B の UPDATE は A のロックを待った後、3000 に対して balance >= '5000' を評価したので、条件に合う行がありませんでした。

5000 ずつ送った場合（口座1は 8000 から始まる）

ログの '1000' は、MySQL のアダプターが ? に入れた数値を文字列にしてから引用したものです（cast_bound_value）。実測でも残高は正しく減りました。

3つの書き方と楽観的ロックを比べます。

書き方 | 送る SQL | 向いている場合 | 注意すること |

lock・lock!・with_lock | SELECT … FOR UPDATE の後に UPDATE | 読んだ値で判断する処理を1つの UPDATE に書けないとき | ロックを持つ時間を短くし、複数の行は同じ順でロックする |

条件付きの update_all | UPDATE … SET balance = balance - ? WHERE … AND balance >= ? | 計算と条件を1つの UPDATE に書けるとき | 検証とコールバックを通らない（第24章「検証とコールバックを通らないメソッド」）。メモリー上のオブジェクトは古い値のまま |

楽観的ロック（lock_version） | UPDATE … WHERE id = ? AND lock_version = ? | 衝突がまれで、画面を開いてから保存するまでが長いとき | 衝突すると StaleObjectError になるので、やり直し方を決める（第25章「楽観的ロック」） |

CHECK 制約（balance >= 0）があれば、どの経路の更新でも負の残高は保存されません。在庫を減らす処理での条件付きの UPDATE は第49章「一緒に確定する範囲を決める」で扱います。

## Isolation Level：ほかのトランザクションの変更の見え方（isolation）

SQL の構文と考え方

分離レベル（isolation level）は、同時に動くほかのトランザクションの変更が、自分の読み取りにどう見えるかを決める設定です。InnoDB は READ UNCOMMITTED・READ COMMITTED・REPEATABLE READ・SERIALIZABLE に対応し、既定は REPEATABLE READ です。Rails の transaction のブロックは、指定しなければ DB の既定のレベルで動きます。ここまでの節の実験は、すべて REPEATABLE READ で実行したものです。

SESSION も GLOBAL も付けない SET TRANSACTION は次の1つのトランザクションだけを対象にし、トランザクションの途中では実行できません。レベルの違いは次の3つの現象で説明されます。

Dirty Read（dirty read）：B がまだ COMMIT していない変更（残高 5000）を A が読むことです。B が ROLLBACK すると、A は一度も確定しなかった値を読んだことになります。

Non-repeatable Read（non-repeatable read）：A が同じ行を2回読む間に B が更新して COMMIT し、10000 が 5000 に変わることです。

Phantom（phantom）：A が「残高が 9000 以上の口座」のような条件で2回読む間に、B が条件に合う行を INSERT して COMMIT し、行が増えることです。

InnoDB の通常の SELECT（ロック読み取りでない SELECT）で起きるかどうかは次のとおりです。「実測」はこの節の後半で確かめたものです。

分離レベル | Dirty Read | Non-repeatable Read | Phantom |

READ UNCOMMITTED | 起きる（実測） | 起きる | 起きる |

READ COMMITTED | 起きない | 起きる（実測） | 起きる（実測） |

REPEATABLE READ（既定） | 起きない | 起きない（実測） | 起きない（実測）。ロック読み取りは最新の行を読む |

SERIALIZABLE | 起きない | 起きない | 起きない。通常の SELECT もロック読み取りになる |

シミュレーターで試す

シミュレーターで試す：Isolation Level

「Isolation / MVCC · 読み直し比較」のシナリオです。A の Isolation Level を選んでから開始し、最後まで進めます。A が口座1を読み、B が 5000 に UPDATE して COMMIT した後、A がもう一度読みます。READ COMMITTED と REPEATABLE READ で繰り返し、A の最後の結果を比べます。最後のステップの後も A のトランザクションは続いているので、繰り返すときは A の COMMIT を押してから Isolation Level を選び直し、「初期化して開始」を押します。

結果の表示に出る Snapshot（スナップショット）は、トランザクションが通常の SELECT で読む対象にしている、ある時点で確定していた内容です。「Version ≤ 0」は Version 0 までの値が見え、それより後に確定した Version 1 は見えないことを表します。

READ COMMITTED：2回目は「SELECT accounts:1 → 5000 · Version 1 / 文ごとの最新の確定版」です。

REPEATABLE READ：2回目も「SELECT accounts:1 → 10000 · Version 0 / 最初の一貫性読み取り時のSnapshot」で、A の Snapshot は「Version ≤ 0」です。

SERIALIZABLE：手順が9ステップになります。A の SELECT が S ロックを取るので、4ステップ目の B の UPDATE が WAITING になり、6ステップ目の A の COMMIT で再開します。最後に A が新しいトランザクションで読むと 5000 です。

READ UNCOMMITTED：このシナリオでは B の COMMIT の後に読むので 5000 です。未確定の値を読む様子は A を READ UNCOMMITTED のまま「Dirty Read · 未確定値とROLLBACK」で確かめます。B の UPDATE の直後の A の SELECT は「SELECT accounts:1 → 5000 · Version pending / Dirty Read · 他Txの未コミット更新」で、B の ROLLBACK の後は 10000 に戻ります。

図 20-4 は4つのレベルの結果をまとめたものです。左が操作の順序、右が A の2回目の値です。

図 20-4 分離レベルによる読み直しの違いシミュレーターと、後に示す MySQL 8.4.13 での実測の結果をまとめた図。

なぜそうなるか

READ COMMITTED は SELECT の文ごとに新しいスナップショット（snapshot）（その時点で確定している内容）を作るので、ほかのトランザクションが COMMIT した後には結果が変わります。REPEATABLE READ は最初の読み取りで作ったスナップショットを終わりまで使います。どちらも BEGIN の時点の値を読むわけではありません。

SERIALIZABLE では、InnoDB がトランザクションの中の通常の SELECT を SELECT … FOR SHARE に変えます。読んだ行に S ロックが付くので、B の UPDATE は A が終わるまで待ちます。READ UNCOMMITTED の SELECT は、未確定の値を読むことがあります。

Active Record ではこう書く

transaction(isolation: :read_committed) のように指定でき、値は :read_uncommitted・:read_committed・:repeatable_read・:serializable です。mysql2・trilogy・postgresql のアダプターが対応しています。シミュレーターと同じ手順を、A のレベルを変えて実行しました。

isolation.rb

def read1 = … は本体が1つの式だけのメソッドを1行で定義する Ruby の書き方で、read1 は口座1を検索して残高を返します。transaction(**options) は options のハッシュをキーワード引数として渡します。level が nil のときは空のハッシュなので、引数なしの Account.transaction と同じです。A は 0.4 秒空けて2回読み、その間に B が口座1を 5000 に変えて COMMIT します。

実行結果（毎回、口座1を 10000 に戻してから実行。COMMIT 後の SELECT などのログは一部を省略）

レベルを指定すると、Rails は BEGIN の前に SET TRANSACTION ISOLATION LEVEL を送ります。2回目の値は REPEATABLE READ で 10000、READ COMMITTED で 5000 で、シミュレーターと同じでした。SERIALIZABLE では B の UPDATE が約 0.3 秒待ち、A の COMMIT の直後に終わりました（A の COMMIT 後の値が 10000 なのは、B がまだ終わっていなかったためです）。READ UNCOMMITTED では、A が B の ROLLBACK 前の 5000 を読みました。

READ UNCOMMITTED（B は UPDATE の 0.25 秒後に ActiveRecord::Rollback で取り消す）

Phantom はシミュレーターでは再現しないので、MySQL で確かめました。口座1・2が 10000、口座3が 8000 なので、「残高が 9000 以上」の件数は最初は 2 です。A が2回数える間に、B が残高 9500 の口座を INSERT して COMMIT します。

phantom.rb（1つ目の実行。2つ目以降は A の分離レベルと読み方を変えた）

実行結果（ログは一部を省略）

READ COMMITTED では2回目が 3 になり、Phantom が起きました。REPEATABLE READ の通常の SELECT は 2 のままで、同じトランザクションの FOR SHARE は最新の内容を読んで 3 でした。

最初から FOR SHARE で数えると、B の INSERT は A の COMMIT まで約 0.3 秒待ちました。data_locks で REC_NOT_GAP の付かない S は、行とその前の隙間をまとめてロックするnext-key ロック（next-key lock）で、supremum pseudo-record は最後の行より後ろの隙間を表す仮の行です。balance に索引が無いので A は全行と隙間をロックし、B が行を入れる前に隙間に掛ける X,INSERT_INTENTION が待たされています。InnoDB はこの next-key ロックで Phantom を防ぎます。

次の図は最初から FOR SHARE で数えたときの data_locks を、PRIMARY 索引のレコードと隙間の並びに置き直したものです。上の段が A の持つロック、中の段が索引のレコードと隙間、下の段が待っている B の INSERT です。

next-key ロックと隙間上の実行結果の data_locks を図にしたもの。破線の箱は隙間と仮の行を表す。TABLE の IS・IX は省略している。

分離レベルは新しく始めるトランザクションにだけ指定できます。開いているトランザクションに参加するときに指定すると例外になります。

注意点

既定の REPEATABLE READ では、transaction のブロックの中で一度読んだ行を通常の検索で読み直しても、その間にほかの処理が COMMIT した変更は見えません（上の実測の「2回目 → 10000」）。ブロックの中で「ほかのリクエストやジョブが更新したはずの値が古い」という調査では、最初の検索がどの時点で実行されたかを確かめます。

既定の分離レベルは DB の設定で決まり、MySQL では SELECT @@transaction_isolation で確かめます。すべての接続で変えるには、database.yml の variables に transaction_isolation: "READ-COMMITTED" を書きます（実測で @@SESSION.transaction_isolation が READ-COMMITTED になりました）。読み取りの結果とロックの範囲が変わるので、アプリケーション全体で確かめてから変えます。

リクエストやジョブの中ではクエリキャッシュ（同じ SELECT の結果を Rails が覚えておく仕組み）が有効で、同じ Account.find(1) の2回目は SQL を送らずに1回目の結果を返します（第22章「クエリキャッシュ」）。ActiveRecord::Base.cache の中で試すと、2回目は「CACHE Account Load」になり、lock を付けた SELECT は毎回 SQL を送りました。

シミュレーターは Phantom・範囲の検索・gap ロックを再現せず、SERIALIZABLE は行単位の S ロックだけの限られたモデルです。

Rails 7.2 との違い

Rails 8.1.0 で、ブロックの中で始まるトランザクションの分離レベルを変える ActiveRecord.with_transaction_isolation_level(:read_committed) { … } と、指定された分離レベルを返す current_transaction.isolation が追加されました。Rails 7.2 ではトランザクションごとに isolation: を指定します。

## MVCC：行のバージョンとスナップショット（mvcc）

SQL の構文と考え方

前の節の REPEATABLE READ の A は、行の値が 5000 に変わった後でも 10000 を読みました。InnoDB は行を変更するとき、変更前の行を作り直すための情報を undo ログに残すためです。行に複数のバージョンがあるように扱い、トランザクションごとに読めるバージョンを選ぶ方法を MVCC（Multi-Version Concurrency Control） と呼びます。

ロックを取らない通常の SELECT はスナップショットを読みます。これを一貫性読み取り（consistent read）と呼び、表にロックを掛けないので、ほかのトランザクションは同時に同じ行を変更できます。REPEATABLE READ のスナップショットは、BEGIN の時点ではなく最初の一貫性読み取りの時点で作られます。BEGIN と同時に作るには START TRANSACTION WITH CONSISTENT SNAPSHOT で始めます。

ロック読み取り（FOR SHARE・FOR UPDATE）と UPDATE・DELETE は、最新の確定済みの行を対象にします。自分の変更は確定する前でも自分の SELECT から見えます。トランザクションの中のすべての SQL が、同じスナップショットを見るわけではありません。

シミュレーターで試す

シミュレーターで試す：MVCC

Isolation Level の節と同じ「読み直し比較」のシナリオです。A を REPEATABLE READ のまま開始し、6ステップ進めます。MVCC の欄の accounts.id = 1 には「Version 0 · balance = 10000」と、その上に「Version 1 · balance = 5000」（created by B#2）が並び、Version 0 に「← Tx A の直近SELECT」が付きます。続けて次の順に操作します。

B で BEGIN、「SELECT」、「SQL実行」と押します。新しく始めた B は Version 1 の 5000 を読み、同じ行の別のバージョンを A と B が読んでいる状態になります。

A で「S LOCK」「SQL実行」と押すと「5000 · Version 1 / Locking Read · 最新の確定版」になり、A の印も Version 1 に移ります。

A で「SELECT」「SQL実行」と押すと、また「10000 · Version 0」です。Snapshot は「Version ≤ 0」のままです。

A のセッションSQL で UPDATE accounts SET balance = balance - 1000 WHERE id = 1; を実行すると「5000 → 4000（未コミット / X LOCK）」で、最新の 5000 から引いています。

A で「SELECT」「SQL実行」と押すと「4000 · Version pending / 自分の未コミット更新」です。B で「SQL実行」を押しても、B は 5000 のままです。

A の COMMIT で「Version 2 · balance = 4000」（created by A#1）ができます。

スナップショットが作られる時点も確かめます。「Simulator初期化」を押して A と B で BEGIN し、B で UPDATE accounts SET balance = 5000 WHERE id = 1; を実行して COMMIT します。その後に A で「SELECT」「SQL実行」と押すと、A は 5000（Version 1）を読み、Snapshot は「Version ≤ 1」になります。スナップショットが A の最初の SELECT のときに作られたためです。

なぜそうなるか

A のスナップショットは最初の SELECT の時点（Version 0 まで）で作られたので、その後に B が COMMIT した Version 1 は A の通常の SELECT からは見えず、後から始めた B は Version 1 を読みます。トランザクションごとに違うバージョンを読めるので、通常の SELECT は更新を待たず、更新も通常の SELECT を待ちません。

ロック読み取りと UPDATE は最新の確定済みのバージョンを対象にするので、A の UPDATE は 5000 から 1000 を引き、B の確定した変更を上書きしませんでした。自分の UPDATE の結果は REPEATABLE READ でも自分から見えるので、スナップショットで読む値と自分の変更を分けて考えます。

Active Record ではこう書く

Active Record の通常の検索は一貫性読み取り、lock を付けた検索はロック読み取りです。シミュレーターと同じ手順を MySQL で実行しました。

mvcc.rb

実行結果（口座1は 10000 から始めた）

FOR SHARE で 5000 を読んだ直後でも、通常の SELECT は 10000 を返しました。UPDATE は最新の 5000 から 1000 を引き、その後の通常の SELECT は自分の変更の 4000 を返しました。図 20-5 は口座1のバージョンと、A の3種類の読み取りがどれを対象にしたかを表したものです。

図 20-5 行のバージョンとスナップショット上の実行結果をもとにした模式図。InnoDB の read view と undo ログの実際の構造は省略している。

スナップショットが作られる時点も確かめました。Rails の transaction は BEGIN を最初の SQL の直前まで遅らせるので、A のスレッドが借りた接続 c に BEGIN を直接送りました。c.execute("…") は渡した SQL の文字列をそのまま MySQL に送るメソッドです。モデルを通さないので、ログの行には「Account Load」のような名前が付きません。

A は BEGIN（または START TRANSACTION WITH CONSISTENT SNAPSHOT）の 0.3 秒後に最初の SELECT を送る。B は 0.1 秒に口座1を 5000 にして確定する

BEGIN で始めると、BEGIN の後に B が確定した 5000 が A の最初の SELECT で見え、START TRANSACTION WITH CONSISTENT SNAPSHOT で始めると 10000 でした。Rails の transaction のブロックでは、スナップショットはブロックの中の最初の通常の SELECT の時点で作られます。

注意点

REPEATABLE READ で読んだ値から計算して書き戻すと、ほかのトランザクションが確定した変更を上書きします。読んだ値で判断して更新するときは、lock で読むか条件付きの UPDATE を使います（「送金で更新の消失を防ぐ書き方」の節）。

長いトランザクションがあると、InnoDB はその読み取りに要る古いバージョンを消せません。MySQL のマニュアルは一貫性読み取りだけのトランザクションも定期的に COMMIT するよう勧めています。COMMIT しないと undo ログを消せず、ロールバックセグメント（undo ログを入れる領域）が大きくなりすぎることがあります。トランザクションの範囲は必要な処理だけに絞ります。

シミュレーターの Version は COMMIT ごとに1増える学習用の番号で、InnoDB の read view（InnoDB が内部で持つスナップショットのデータ）と undo ログを簡略化したものです。MVCC の欄の印は直近の SELECT の履歴で、分離レベルを変えたり、ほかのトランザクションが COMMIT したりしただけでは動きません。古いバージョンを消す処理（purge）も再現しません。

## Deadlock：待ちの循環と再試行（deadlock）

SQL の構文と考え方

2つのトランザクションが互いに相手のロックを待つと、どちらも進めなくなります。これをデッドロック（deadlock）と呼びます。A が口座1→2、B が口座2→1の順に更新すると起きます。

「待っている側 → ロックを持っている側」の矢印で待ちの関係を表した図を Wait-for Graph と呼びます。A→B と B→A がそろって矢印が循環すればデッドロックで、トランザクションが2つでも起きます。長く待っていても循環が無ければロック待ちで、待ち時間の長さではデッドロックかどうかを区別できません。

InnoDB はデッドロックを自動で検出し（innodb_deadlock_detect。既定で有効）、一方を犠牲（victim）に選んでロールバックします。選ぶのは小さいトランザクションで、大きさは INSERT・UPDATE・DELETE した行の数で決めます。犠牲になった側はエラー 1213（Deadlock found when trying to get lock; try restarting transaction）を受け取り、トランザクション全体が取り消されます。

デッドロックでないロック待ちは、innodb_lock_wait_timeout（既定 50 秒）を超えるとエラー 1205（Lock wait timeout exceeded; try restarting transaction）になり、取り消されるのは待っていた文だけです。全体を取り消すには、サーバーを --innodb-rollback-on-timeout で起動します。

シミュレーターで試す

シミュレーターで試す：Deadlock

「Deadlock · 待機の循環」のシナリオで開始し、6ステップ目まで進めます。

5ステップ目で、口座1をロックした A が口座2を UPDATE しようとして WAITING になります。Wait-for Graph に「A waits for B」が出て、「Lock Waitが発生しています。循環がなければ、この状態だけではDeadlockではありません。」と表示されます。

6ステップ目で、口座2をロックした B が口座1を UPDATE しようとして WAITING になり、「B waits for A」が加わって「DEADLOCK DETECTED · A → B → A」と表示されます。Lock Table には HELD と WAITING の X LOCK が2つずつ並びます。

B の ROLLBACK を押すと、B の未確定の変更とロックが手放され、A の UPDATE が自動で再開します。A の COMMIT で、両方の行に「Version 1 · balance = 9000」ができます。

次に「同じ順番でロックを取る」を選び、「初期化して開始」を押します。A と B はどちらも口座1、口座2の順に更新します。4ステップ目では B が口座1のロックを待ち、矢印は B から A へ向かいます。6ステップ目で A がコミットすると、待っていた B の更新が自動で再開します。最後まで進めると両方のトランザクションが確定します。順番をそろえてもロック待ちは残りますが、A と B の間に待ちの循環は生じません。

なぜそうなるか

A は口座1、B は口座2のロックを持ったまま相手の行を要求したので、待ちが循環し、どちらかがロックを手放すまで進めません。シミュレーターは観察のために犠牲を選ばず、利用者が ROLLBACK で選びますが、InnoDB は検出した時点で自動で一方をロールバックします。

対策は3つあります。複数の行を毎回同じ順序（例えば id の小さい順）でロックすること、トランザクションを短くしてロックを持つ時間を減らすこと、デッドロックで失敗したらトランザクション全体をやり直すことです。MySQL のマニュアルもやり直せるようにしておくこと、トランザクションを小さく短くすること、同じ順序で操作することを勧めています。

Active Record ではこう書く

口座1→2 と口座2→1 の送金を、2つのスレッドで同時に実行しました。

deadlock.rb

実行結果（口座1・2は 10000 から始めた）

ログは SQL が終わった順に出るので、A の2つ目の UPDATE（72.8ms）は、送った時刻より後の 0.41 秒に出ています。送った時刻の順に並べると次のようになります。

時刻 | A（口座1 → 口座2） | B（口座2 → 口座1） |

0.04s | 口座1を UPDATE。口座1の X ロックを持つ | |

0.11s | sleep 0.3 の途中 | 口座2を UPDATE。口座2の X ロックを持つ |

0.34s ごろ | 口座2の UPDATE を送る。B の X ロックを待つ | sleep 0.3 の途中 |

0.41s | 待っている | 口座1の UPDATE を送る。A の X ロックを待つことになり、待ちが循環する |

0.41〜0.42s | B のロックが手放され、口座2の UPDATE が終わる | InnoDB が B をロールバックする。UPDATE はエラー 1213 で返る |

0.42〜0.43s | COMMIT | Rails が ROLLBACK を送り、Deadlocked がブロックの外へ出る |

B の2つ目の UPDATE でデッドロックになり、Rails は MySQL のエラー 1213 を ActiveRecord::Deadlocked に変換しました。B のブロックからは例外が出て ROLLBACK が送られ、A はロックを得て COMMIT したので、残高は A の送金だけが反映された 9000 と 11000 です。直後に SHOW ENGINE INNODB STATUS を実行すると、LATEST DETECTED DEADLOCK の欄に、2つのトランザクションが持つロックと待つロック、ロールバックしたトランザクションが出ていました。

SHOW ENGINE INNODB STATUS の LATEST DETECTED DEADLOCK（抜粋。行の内容の16進表示は「主キーが 1 の行」のように書き換えた）

(1) が A、(2) が B で、どちらも undo log entries が 1（変更した行が1行）でした。InnoDB は (2) をロールバックしました。すべてのデッドロックを MySQL のエラーログに残すには innodb_print_all_deadlocks を有効にします。

この出力は、トランザクションごとに次の3か所を読みます。

TRANSACTION の下の SQL：待たされていた文です。(1) は口座2の UPDATE、(2) は口座1の UPDATE です。

HOLDS THE LOCK(S)：そのトランザクションが持っているロックです。「lock_mode X locks rec but not gap」は data_locks の X,REC_NOT_GAP と同じで、行だけの X ロックを表します。

WAITING FOR THIS LOCK TO BE GRANTED：待っているロックです。(1) が待つ行（主キー 2）を (2) が持ち、(2) が待つ行（主キー 1）を (1) が持っているので、待ちが循環しています。

本番の環境で ActiveRecord::Deadlocked が記録されたときは、この欄の2つの SQL がアプリケーションのどの処理から送られたかを探し、それぞれの処理が行をロックする順序を比べます。順序が逆になっている組が見つかれば、後で示すように順序をそろえます。

デッドロックでトランザクション全体が取り消されることを、SQL を直接送って確かめました。犠牲になった B は ROLLBACK を送る前に、最初に変更した口座2を読みます。

接続に SQL を直接送った場合（c.execute。B は例外を捕まえた後で口座2を読む）

B の最初の UPDATE（10000 → 9500）は、ROLLBACK を送る前に取り消されていました。ロック待ちのタイムアウトでは結果が違います。B の innodb_lock_wait_timeout を 2 秒にし、A が口座1を FOR UPDATE でロックしたまま 3 秒待つ間に確かめました。

ロック待ちのタイムアウト（接続に SQL を直接送った場合。A のログは一部を省略）

タイムアウトで取り消されたのは待っていた UPDATE だけで、口座2の 9500 は残り、トランザクションも続いていました。Rails の transaction のブロックでは、どちらの場合も例外がブロックの外へ出るときに ROLLBACK を送るので、ブロックの中の変更はすべて取り消されます。

同じタイムアウトを transaction のブロックの中で起こした場合

Active Record の例外と MySQL のエラーの対応は次のとおりです。

MySQL のエラー | Active Record の例外 | 親のクラス | MySQL が取り消す範囲 |

1213 ER_LOCK_DEADLOCK | ActiveRecord::Deadlocked | TransactionRollbackError（その親は StatementInvalid） | トランザクション全体 |

1205 ER_LOCK_WAIT_TIMEOUT | ActiveRecord::LockWaitTimeout | StatementInvalid | 待っていた文だけ（既定） |

3819 ER_CHECK_CONSTRAINT_VIOLATED | ActiveRecord::CheckViolation | StatementInvalid | エラーになった文だけ |

ロック待ちの上限は database.yml の variables で設定でき、接続するときに SET @@SESSION.innodb_lock_wait_timeout = 5 のような SQL が送られます。

config/database.yml（抜粋）

再試行の書き方

デッドロックで失敗したら、トランザクション全体を最初からやり直します。回数に上限を付け、少し間を空けます。

retry.rb（transfer は上の deadlock.rb と同じ）

yield は渡されたブロック（ここでは transfer の呼び出し）を実行します。rescue の中の retry は begin の行から実行し直す Ruby の構文です。raise if tries >= attempts は3回目も失敗したら同じ例外を呼び出し元へ投げ直します。sleep(rand(0.05..0.1) * tries) は 0.05〜0.1 秒の乱数に失敗の回数を掛けた時間だけ待ちます。待つ時間をばらつかせるのは、同時に失敗した処理が同じ時刻にやり直して、また衝突することを減らすためです。transfer の中の Account.transaction が一番外側のトランザクションなので、やり直しのたびに BEGIN から始まります。

実行結果

B は1回目に失敗し、約 0.1 秒後のやり直しで成功しました。残高は、2つの送金がどちらも反映された 9500 と 10500 です。

やり直すのは一番外側のトランザクションです。外側の中で内側だけをやり直すとどうなるかを確かめました。口座4（残高 0）を加え、B は外側のトランザクションで口座4に 100 を入れた後、内側で送金を再試行します。A には先に口座3を2回更新させ、InnoDB が B を犠牲に選ぶようにしました。

nested_retry.rb（A は口座3を2回更新してから transfer(1, 2, 1000) と同じ順で更新する）

実行結果（A のログは一部を省略）

MySQL は B のトランザクション全体を取り消したので、口座4への 100 も消えています。それでも内側の再試行は続き、やり直した2つの UPDATE はトランザクションの外で1文ずつ確定しました（再試行の後の information_schema.innodb_trx に、B の接続のトランザクションはありませんでした。innodb_trx は実行中のトランザクションの一覧を返す表です）。外側のブロックは例外を出さずに COMMIT まで進みましたが、口座4は 0 のままです。Rails の API ドキュメントも TransactionRollbackError（Deadlocked の親のクラス）を入れ子のブロックの中で rescue しないよう求め、一番外側のブロックの外でなら rescue できるとしています。

次の図は、nested_retry.rb の B が送った SQL を左の列に時刻の順で並べ、そのときに Rails と MySQL がそれぞれトランザクションをどう扱っていたかを中と右の列に示したものです。Rails の枠は COMMIT の行まで続きますが、MySQL の「トランザクションの中」の枠はデッドロックの行で終わります。

内側で再試行したときの Rails と MySQL の状態上の実行結果と innodb_trx の確認をもとにした図。SQL は「UPDATE 口座2 −500」のように簡略に書き、A の SQL は省略している。破線の枠は MySQL の側でトランザクションが無い区間を表す。

ログでは、B のやり直しの UPDATE（0.52s）の前に BEGIN がありません。内側の Account.transaction は外側のトランザクションに参加するだけで、外側のブロックはまだ終わっていないので、Rails は BEGIN を送り直しません。一方、MySQL の側ではデッドロックの時点でトランザクションが終わっています。そのため、やり直しの UPDATE は自動コミットで1文ずつ確定しました。再試行は次のように外側の transaction のブロック全体を囲む位置に置きます。こう書くと、やり直しのたびに口座4の UPDATE から実行されます。

再試行を一番外側のトランザクションの外に置く

続けて、ロックを取る順序をそろえる書き方を試しました。送金元か送金先かにかかわらず、id の小さい口座から lock で読みます。次のコードの [from_id, to_id].sort は2つの id を小さい順に並べ、map がその順に1件ずつ SELECT … FOR UPDATE を送ります。index_by(&:id) は読んだレコードを id をキーにしたハッシュにまとめる Active Support のメソッドで、locked[from_id] で送金元のレコードを取り出せます。B の transfer_ordered(2, 1, 500) でも、ロックの順は口座1、口座2です。

ordered.rb

実行結果

B は口座1の FOR UPDATE で A の COMMIT まで待ちましたが（260.7ms）、デッドロックにはならず、2つの送金がどちらも反映されました。図 20-6 は逆の順と同じ順でロックした場合の待ちの関係を比べたもので、矢印の向きはシミュレーターの Wait-for Graph と同じです。

図 20-6 待ちの循環とロックの順序上の2つの実行結果をもとにした図。

注意点

再試行するブロックは、何度実行しても結果が同じになるように（冪等に）書きます。ブロックの中でメールを送ったりジョブを投入したりするとやり直すたびに繰り返されるので、DB の外の処理は COMMIT の後に行います（第28章「再試行や停止に備える冪等性」）。

FOR SHARE で読んでから同じ行を UPDATE する処理が2つ同時に動くと、互いの S ロックを待ってデッドロックになります。A と B が口座1を lock("FOR SHARE") で読んでそれぞれ update_all した実験では、B が ActiveRecord::Deadlocked になりました。後で更新する行は最初から lock（FOR UPDATE）で読みます。

索引の無い条件のロック読み取りや UPDATE は多くの行をロックし、デッドロックも起きやすくなります。MySQL のマニュアルも走査する索引のレコードが減るように索引を付けることを勧めています。

Rails のテストは既定で各テストをトランザクションで囲むので、テストの中の transaction は外側に参加します。再試行をテストするときは、そのテストだけトランザクションで囲む設定を外します（第31章「トランザクションによる巻き戻し」）。

シミュレーターはロック待ちのタイムアウトを再現しません。

## まとめ（summary）

この章で確かめた SQL と MySQL の動作は、Active Record の次の書き方と例外に対応します。

SQL・MySQL の動作 | Active Record での書き方 | 扱った節 |

BEGIN … COMMIT | Account.transaction do … end。ブロックが最後まで進むと COMMIT を送る | Transaction |

ROLLBACK | ブロックの外へ例外が出ると送られる。例外を外へ伝えずに取り消すときは raise ActiveRecord::Rollback | Transaction |

SELECT … FOR UPDATE（X ロック） | Account.lock.find(id)、読み込み済みのレコードには account.lock! と account.with_lock { … } | Lock、送金で更新の消失を防ぐ書き方 |

SELECT … FOR SHARE（S ロック） | Account.lock("FOR SHARE").find(id) | Lock |

UPDATE … SET balance = balance - ? WHERE … AND balance >= ? | where(…).update_all([…])。戻り値は変更した行の数 | 送金で更新の消失を防ぐ書き方 |

SET TRANSACTION ISOLATION LEVEL … | transaction(isolation: :read_committed) | Isolation Level |

エラー 1213（デッドロック） | ActiveRecord::Deadlocked。一番外側の transaction のブロックごと再試行する | Deadlock |

エラー 1205（ロック待ちのタイムアウト） | ActiveRecord::LockWaitTimeout | Deadlock |

MySQL は既定で文ごとに確定します。複数の変更は BEGIN から COMMIT までのトランザクションにまとめ、失敗したら ROLLBACK で全体を取り消します。

トランザクションの中でエラーになった文は、その文だけが取り消されます。Rails の transaction のブロックは、例外が外へ出るときに ROLLBACK を送ります。

読んだ値を Ruby で計算して書き戻すと、同時の更新で更新の消失が起きます。トランザクションだけでは防げないので、lock・with_lock で読むか、条件付きの update_all で DB の値から計算します。

S ロック同士は両立し、X ロックは S とも X とも両立しません。ロックは COMMIT か ROLLBACK まで持ち続けます。

InnoDB の既定は REPEATABLE READ で、通常の SELECT は最初の読み取りのスナップショットを読みます。ロック読み取りと UPDATE は最新の確定済みの行を対象にします。

デッドロックでは InnoDB が一方をロールバックし、Rails では ActiveRecord::Deadlocked になります。ロックの順序をそろえ、一番外側のトランザクション全体を再試行します。

transaction の入れ子と SAVEPOINT、楽観的ロック、ロックの範囲と索引、接続プールは第25章で扱います。
