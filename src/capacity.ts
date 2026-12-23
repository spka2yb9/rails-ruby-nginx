export const capacityPart = '定員を超えないようにする'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const rails = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const capacity = [
  {
    id: '31',
    nav: '空席数の数え方',
    part: capacityPart,
    title: '空席数の数え方を決める',
    intro:
      '定員3人のイベントが募集ページでは満席になっているのに、名簿には2人しか載っていません。予約のステータスを変えながらSQLで集計し、名簿と残席数が一致する条件を見つけましょう。',
    sections: ['テーブルの結合と集計', 'キャンセルの除外', 'JOINによる行の重複', 'Railsでの集計', '満席の判定'],
    terms: [
      'JOIN LEFT JOIN 結合 表をつなぐ GROUP BY COUNT NULL 集計 残席数 空席数 定員 空席 満席 SQL',
      'キャンセル 取り消し cancelled confirmed status ステータス WHERE ON 条件 名簿 一致 残席 pending',
      '正規化 DISTINCT 重複 履歴 booking_changes SUM 合計 二重に数える JOINで行が増える',
      'left_joins merge group count fetch N+1 N+1問題 N+1クエリ counter_cache カウンターキャッシュ has_many class_name 関連付け スコープ SQL 本数',
      'full? remaining max 409 定員変更 超過 RSpec 在庫 数量 == >=',
    ],
    sources: [
      ['MySQLのJOINとLEFT JOIN', mysql + 'join.html'],
      ['COUNTとCOUNT(DISTINCT)', mysql + 'aggregate-functions.html'],
      ['Railsでテーブルを結合する', rails + 'active_record_querying.html#joining-tables'],
      ['Railsのcountとgroupで集計する', api + 'ActiveRecord/Calculations.html#method-i-count'],
      ['関連付けに条件を指定する', rails + 'association_basics.html'],
      ['counter_cacheの使い方', rails + 'association_basics.html#counter-cache'],
    ],
    environment:
      '最初の3つの節では、ブラウザの中のSQLiteでSQLを実行します。ボタンで選べるSQLはMySQL 8.4.13でも実行し、同じ結果になることを確認しました。後の2つの節は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。SQLはバッククォートを省き、プレースホルダーに値を入れて表示しています。',
  },
  {
    id: '32',
    nav: '二重予約を防ぐ',
    part: capacityPart,
    title: '同じ人の二重予約を防ぐ',
    intro:
      '「名簿に青木さんが2回載っています」と主催者から連絡がありました。同じ人が続けて申し込んでも予約は1件だけにし、キャンセルした後は申し込み直せるようにします。',
    sections: ['重複の判定', 'インデックスとユニーク制約', '同時リクエスト', '再申し込みとの両立', '重複データの修正'],
    terms: [
      '二度押し 連打 二重送信 二重送信防止トークン 会員ID 依頼番号 会員番号 予約番号 同姓同名 再送 重複',
      'インデックス index 複合インデックス ユニークインデックス ユニーク制約 索引 一意索引 一意制約 UNIQUE EXPLAIN 読んだ行数 先頭の列',
      'uniqueness validates scope conditions RecordNotUnique 1062 Duplicate entry rescue create_or_find_by 競合 同時 422',
      '再申し込み キャンセル 生成カラム generated column 生成列 virtual NULL CASE WHEN 部分インデックス 部分索引 confirmed_account_id',
      'HAVING 重複の検出 データの修正 add_index マイグレーション 失敗 Duplicate column name RSpec 本番',
    ],
    sources: [
      ['uniquenessバリデーションの役割と限界', rails + 'active_record_validations.html#uniqueness'],
      ['MySQLがインデックスを使う場合', mysql + 'mysql-indexes.html'],
      ['複合インデックス', mysql + 'multiple-column-indexes.html'],
      ['ユニークインデックスとNULL', mysql + 'create-index.html'],
      ['生成カラムに張るインデックス', mysql + 'create-table-secondary-indexes.html'],
      ['重複した行を追加するときのロック', mysql + 'innodb-locks-set.html'],
      ['create_or_find_by', api + 'ActiveRecord/Relation.html#method-i-create_or_find_by'],
      ['途中で失敗したマイグレーション', rails + 'active_record_migrations.html#transactions'],
      ['PostgreSQLの部分インデックス', 'https://www.postgresql.org/docs/current/indexes-partial.html'],
      ['SQLiteの部分インデックス', 'https://sqlite.org/partialindex.html'],
    ],
    environment: 'ユニークにするカラムを選ぶ実習と、重複データを修正する実習では、ブラウザ内のSQLiteを使います。カラムの32通りの組み合わせはMySQL 8.4.13でも試し、同じ結果になることを確認しました。インデックスと同時リクエストは、MySQL 8.4.13とRails 8.1.2で実行した記録です。リクエストの順番は、テストの中で固定しています。',
  },
  {
    id: '33',
    nav: 'トランザクション',
    part: capacityPart,
    title: '関連する更新を1つのトランザクションにまとめる',
    intro:
      '名簿から森さんが消えているのに、変更履歴には何も記録されていませんでした。処理を途中で中断したときに残る行を調べ、どこまでを1つのトランザクションにまとめるかを決めます。',
    sections: ['処理の中断で残るデータ', 'コミットとロールバック', 'トランザクションの範囲', 'メール送信のタイミング'],
    terms: [
      'トランザクション BEGIN COMMIT コミット 確定 途中で止まる 中断 履歴がない update! create! 理由 整合性 コネクション',
      'ROLLBACK ロールバック 取り消し rescue 例外 ActiveRecord::Rollback create save 戻り値 reload PostgreSQL SQLite',
      'イベントの中止 催しの中止 ネスト 入れ子 requires_new SAVEPOINT セーブポイント 一括 バッチ 範囲 大量',
      'after_commit after_update_commit after_save after_rollback コールバック メール 送信 通知 外部サービス RSpec',
    ],
    sources: [
      ['Railsのトランザクション', api + 'ActiveRecord/Transactions/ClassMethods.html'],
      ['トランザクションのコールバック', rails + 'active_record_callbacks.html#transaction-callbacks'],
      ['MySQLのCOMMITとROLLBACK', mysql + 'commit.html'],
      ['MySQLのセーブポイント', mysql + 'savepoint.html'],
      ['InnoDBのエラーとロールバックの範囲', mysql + 'innodb-error-handling.html'],
      ['暗黙的にコミットするSQL', mysql + 'implicit-commit.html'],
      ['SQLiteのトランザクション', 'https://sqlite.org/lang_transaction.html'],
      ['PostgreSQLのトランザクション', 'https://www.postgresql.org/docs/current/tutorial-transactions.html'],
    ],
    environment:
      'SQLを1つずつ実行する実習では、ブラウザの中のSQLiteを使います。同じ順番のSQLをMySQL 8.4.13でも試し、残る行が違ったのは、BEGINを2回続けて実行した場合だけでした。ほかはRails 8.1.2とMySQL 8.4.13で実行した記録です。「ここで中断した場合に残る行」は、SQLを1つ実行するたびに処理を強制終了し、データベースを読み直して調べました。',
  },
  {
    id: '34',
    nav: '最後の1席',
    part: capacityPart,
    title: '最後の1席に2人が同時に申し込む',
    intro:
      '定員2人のイベントに青木さんが予約済みで、残りは1席です。伊藤さんと森さんが空席を確認する順番を変え、結果の違いを確認しましょう。',
    sections: ['定員を超える理由', '行ロックの仕組み', 'MySQLの実行記録'],
    terms: [
      '競合 同時更新 二重 予約 再送 トランザクション 接続 コネクション',
      '悲観ロック 悲観的ロック 排他 lock FOR UPDATE 分離レベル REPEATABLE READ 待ち',
      '実測 InnoDB RSpec COMMIT SELECT',
    ],
    sources: [
      ['InnoDBのロック読み取り', mysql + 'innodb-locking-reads.html'],
      ['InnoDBの一貫性読み取り', mysql + 'innodb-consistent-read.html'],
      ['Active Recordの悲観的ロック', api + 'ActiveRecord/Locking/Pessimistic.html'],
    ],
    environment:
      '空席を確認する順番を変える画面は、シミュレーションです。「MySQLの実行記録」は、Ruby 3.4.8、Rails 8.1.2、MySQL 8.4.13、RSpec Core 3.13.6で実行した記録です。',
  },
  {
    id: '35',
    nav: '競合を防ぐ方法',
    part: capacityPart,
    title: '競合を防ぐ方法を選ぶ',
    intro:
      '本人と主催者が同じ予約を同時にキャンセルし、変更履歴が2件になりました。実行されたSQLを順番に並べ、どの処理が待ち、待った後に何を読み直しているかを調べます。最後に、場面ごとに競合を防ぐ方法を選びます。',
    sections: ['キャンセルの競合', '編集内容の上書き', '分離レベル', 'MVCCとundoログ', '方法の選び方'],
    terms: [
      '競合 同時 update_all 条件付き更新 条件付きのUPDATE with_lock 悲観的ロック 悲観ロック FOR UPDATE 取り消し 履歴が2件 残高',
      '楽観的ロック 楽観ロック lock_version StaleObjectError 409 上書き 編集 ロストアップデート',
      '分離レベル REPEATABLE READ READ COMMITTED READ UNCOMMITTED SERIALIZABLE スナップショット 古い件数 PostgreSQL',
      'MVCC undoログ DB_TRX_ID 長いトランザクション 一貫性読み取り ロックを待たない 更新前の内容',
      'Mutex ユニーク制約 一意制約 RecordNotUnique 選び方 比較 複数プロセス RSpec Duo 時間の重なり',
    ],
    sources: [
      ['Active Recordの悲観的ロック', api + 'ActiveRecord/Locking/Pessimistic.html'],
      ['Active Recordの楽観的ロック', api + 'ActiveRecord/Locking/Optimistic.html'],
      ['update_allの動作', api + 'ActiveRecord/Relation.html#method-i-update_all'],
      ['InnoDBの分離レベル', mysql + 'innodb-transaction-isolation-levels.html'],
      ['InnoDBの一貫性読み取り', mysql + 'innodb-consistent-read.html'],
      ['InnoDBのロック読み取り', mysql + 'innodb-locking-reads.html'],
      ['InnoDBのMVCCとundoログ', mysql + 'innodb-multi-versioning.html'],
      ['PostgreSQLの分離レベル', 'https://www.postgresql.org/docs/current/transaction-iso.html'],
      ['RubyのMutex', 'https://docs.ruby-lang.org/en/3.4/Thread/Mutex.html'],
    ],
    environment:
      'キャンセルの競合と分離レベルの画面は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。2つのコネクションがSQLを発行する順番は、テストの中で固定しています。イベントの案内を編集する画面と、更新前の行を読み取る画面はシミュレーションです。編集は lock_version を送信する場合としない場合の2通り、更新前の行は12通りすべてをMySQLでも試し、同じ結果になることを確認しました。',
  },
  {
    id: '36',
    nav: 'デッドロックとロック待ち',
    part: capacityPart,
    title: 'デッドロックとロック待ちの原因を調べる',
    intro:
      '2人が同時に予約先のイベントを変更したところ、1人だけエラーになりました。2つのコネクションが保持しているロックと、待っている行を並べて原因を調べ、ロックする順番を修正します。リトライする場合に、どこから何回やり直すかも決めましょう。',
    sections: ['ロックする順番', '外部キーと共有ロック', 'ロック待ちの調査', 'リトライの範囲'],
    terms: [
      'デッドロック Deadlocked 1213 ロックの順序 順番 予約先の変更 振替 入れ替え 500 FOR UPDATE',
      '外部キー 共有ロック 排他ロック counter_cache INSERT FOR SHARE with_lock カウンターキャッシュ',
      'LockWaitTimeout 1205 時間切れ タイムアウト ロック待ち innodb_lock_wait_timeout sys.innodb_lock_waits PROCESSLIST Sleep KILL INNODB STATUS',
      '再試行 リトライ retry 回数 間隔 use_transactional_tests 別接続 コネクション スレッド RSpec メール 2通',
    ],
    sources: [
      ['InnoDBのデッドロック', mysql + 'innodb-deadlocks.html'],
      ['デッドロックを減らす方法', mysql + 'innodb-deadlocks-handling.html'],
      ['SQLごとに取得されるロック', mysql + 'innodb-locks-set.html'],
      ['共有ロックと排他ロック', mysql + 'innodb-locking.html#innodb-shared-exclusive-locks'],
      ['ロック待ちのタイムアウトの設定', mysql + 'innodb-parameters.html#sysvar_innodb_lock_wait_timeout'],
      ['InnoDBのエラーとロールバックの範囲', mysql + 'innodb-error-handling.html'],
      ['ロック待ちを調べるビュー', mysql + 'sys-innodb-lock-waits.html'],
      ['Railsのテストとトランザクション', rails + 'testing.html#transactions'],
    ],
    review: ['17/1', '25/2', '31/3', '33/1', '35/0'],
    environment:
      'Rails 8.1.2とMySQL 8.4.13で実行した記録です。2つのコネクションのSQLは、テストの中で交互に実行しています。リトライの実行記録では、別のコネクションを使い、指定した回数だけデッドロックを発生させました。ロック待ちのタイムアウトは、上限を1秒に短くして発生させました。コネクションIDは教材用です。SQLはバッククォートと、カラム名の前のテーブル名を省いて表示しています。',
    checked: '2026年12月22日',
  },
]
export const capacityTerms = [
  ['JOIN', '2つのテーブルを、指定した条件に合う行どうしで結合するSQLの構文です。', '31/0'],
  [
    'LEFT JOIN',
    '左側のテーブルの行を必ず残して、2つのテーブルを結合する構文です。対応する行がなければ、右側のテーブルのカラムは NULL になります。',
    '31/0',
  ],
  ['NULL', 'SQLで値がないことを表します。= で比較すると、NULL どうしでも一致しません。', '6/1'],
  [
    'GROUP BY',
    '指定したカラムの値が同じ行を1つのグループにまとめるSQLの構文です。イベントごとの人数を数えるときに使います。',
    '31/0',
  ],
  ['正規化', '1つの情報を1か所にだけ保存するように、テーブルを分割することです。', '31/2'],
  [
    'N+1クエリ',
    '一覧を取得するSQLに加えて、一覧の1件ごとにSQLを発行してしまう状態です。件数が増えるほどSQLも増えます。',
    '31/3',
  ],
  [
    'counter_cache',
    '関連するレコードの件数をカラムに保存し、作成と削除に合わせて増減するRailsの機能です。',
    '31/3',
  ],
  ['インデックス', '指定したカラムの値を並べ替えて保存し、元の行をすぐに探せるようにしたデータです。', '32/1'],
  [
    'ユニーク制約',
    '指定したカラムの値や、その組み合わせが重複する行を保存できないようにする制約です。ユニークインデックスで実現します。',
    '32/1',
  ],
  ['生成カラム', 'ほかのカラムの値から、式で計算されるカラムです。', '32/3'],
  ['部分インデックス', '条件に合う行だけを対象にするインデックスです。PostgreSQLやSQLiteで使えます。', '32/3'],
  ['コミット', 'トランザクションの変更を確定することです。SQLでは COMMIT を実行します。', '9/0'],
  ['ロールバック', 'まだコミットしていない変更を取り消すことです。SQLでは ROLLBACK を実行します。', '15/1'],
  [
    'セーブポイント',
    'トランザクションの途中に設定する位置です。その位置より後の変更だけをロールバックできます。',
    '33/2',
  ],
  [
    'after_commit',
    'トランザクションがコミットされた後に呼び出すメソッドを登録する、Railsのコールバックです。',
    '33/3',
  ],
  ['競合', '同じデータを使う処理が重なり、実行される順番によって結果が変わることです。', '35/0'],
  [
    '悲観的ロック',
    '先に行をロックし、ほかの処理を待たせてから更新する方法です。Railsでは with_lock や lock を使います。',
    '35/0',
  ],
  [
    '楽観的ロック',
    '先にロックせず、保存するときにほかの更新があったかを調べる方法です。Railsでは lock_version カラムを使います。',
    '35/1',
  ],
  [
    '分離レベル',
    '同時に進むほかのトランザクションの変更を、どこまで読み取るかを決める設定です。',
    '35/2',
  ],
  ['undoログ', 'MySQLが行を更新するときに記録する、更新前の内容に戻すための情報です。', '35/3'],
  ['MVCC', '1つの行について、複数の時点の内容を読み取れるようにする仕組みです。', '35/3'],
  [
    'デッドロック',
    '2つ以上の処理が互いに相手のロックの解放を待ち、どれも先に進めない状態です。',
    '36/0',
  ],
  [
    '共有ロック',
    '同じ行に対して複数の処理が同時に取得でき、更新だけを待たせるロックです。外部キーの確認でも取得されます。',
    '36/1',
  ],
  ['排他ロック', 'ほかの処理が同じ行の共有ロックや排他ロックを取得しようとすると、解放するまで待たせるロックです。', '36/1'],
]
