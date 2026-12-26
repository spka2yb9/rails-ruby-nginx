import type { LessonInfo, Term } from './lesson'

const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const alb = 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/'

export const rolloutPart = '受付を止めずに本番環境を更新する'
export const rollout: LessonInfo[] = [
  {
    id: '68',
    nav: 'デプロイと再起動',
    part: rolloutPart,
    title: 'Pumaの再起動方法を選ぶ',
    intro:
      '予約を受け付けたままアプリを更新します。ステージング環境で手順を試し、Pumaの再起動中にも募集ページを開けるかを確認しましょう。',
    sections: ['デプロイの手順', '再起動方法の違い', '障害時のロールバック'],
    terms: [
      'Capistrano current deploy ステージング Nginx コマンド systemctl journalctl curl 端末 サーバー',
      'Puma hot restart phased-restart SIGUSR1 SIGUSR2 refork preload_app! prune_bundler gem 事前読み込み systemd ソケット PID ワーカー',
      '起動失敗 エラー 502 rollback ロールバック ログ 監視 旧版 復旧',
    ],
    sources: [
      ['Pumaの再起動と適用条件', 'https://puma.io/docs/restart/'],
      ['Pumaとsystemdの連携', 'https://puma.io/docs/deployment/systemd/'],
      ['Nginxの起動オプション', 'https://nginx.org/en/docs/switches.html'],
      ['Capistranoのデプロイの流れ', 'https://capistranorb.com/documentation/getting-started/flow/'],
      ['Capistranoのロールバック', 'https://capistranorb.com/documentation/getting-started/rollbacks/'],
    ],
    review: ['23/3', '25/3', '26/3'],
    environment: 'Puma 7.2.0、Capistrano 3.20.0を想定したシミュレーションです。',
  },
  {
    id: '69',
    nav: 'Capistranoでのデプロイ',
    part: rolloutPart,
    title: 'Capistranoで新しいバージョンに切り替える',
    intro:
      '3台のサーバーに新しいバージョンをデプロイします。ログを1行ずつ読み、どのサーバーで何が変わったかを確認しましょう。',
    sections: ['デプロイのログ', 'CSSの置き場所', 'Pumaの再起動', 'Sidekiqの再起動', '古いリリース', 'gemが用意するタスク', 'ソケットユニットとログ'],
    terms: [
      'Capistrano デプロイ 配備 フック after deploy:updated deploy:published roles ロール primary production.rb タスク SSH db:migrate bundle check',
      'assets:precompile プリコンパイル Propshaft linked_dirs 共有ディレクトリ シンボリックリンク public/assets 404 ダイジェスト assets:clean capistrano-rails キャッシュ',
      'pumactl phased-restart stats booted_workers old_workers REVISION X-Events-Release 完了 待つ 交代',
      'Sidekiq TSTP TERM KILL シグナル タイムアウト systemd 重複 二重送信 長いジョブ 分割 BRPOP キュー',
      'keep_releases deploy:cleanup readlink cwd deleted 406 MissingExactTemplate ディスク 容量 releases 作業ディレクトリ',
      'capistrano3-puma capistrano-puma capistrano-sidekiq capistrano-rails Capfile install_plugin puma:install puma:smart_restart puma:restart puma:reload puma_phased_restart phased restart dry-run run_locally WatchdogSec watchdog puma_systemd_watchdog_sec 502 puma.log service_unit_env_files sidekiq_roles',
      'ソケットユニット socket activation puma_enable_socket_service puma_bind puma_service_unit_props load_hooks systemctl --user enable-linger puma.log sidekiq.log ユニットファイル 502 504 capistrano-rvm capistrano-rbenv Rubyの更新 could not be found Failed to connect to bus XDG_RUNTIME_DIR 古いバージョン Gemfile.lock journalctl --user gemの更新 アップグレード',
    ],
    sources: [
      ['Capistranoのデプロイの流れ', 'https://capistranorb.com/documentation/getting-started/flow/'],
      ['Capistranoのフック', 'https://capistranorb.com/documentation/getting-started/before-after/'],
      ['Capistranoの設定', 'https://capistranorb.com/documentation/getting-started/configuration/'],
      ['Pumaの再起動と適用条件', 'https://puma.io/docs/restart/'],
      ['Sidekiqのシグナル', 'https://github.com/sidekiq/sidekiq/wiki/Signals'],
      ['Sidekiqのデプロイ', 'https://github.com/sidekiq/sidekiq/wiki/Deployment'],
      ['capistrano3-pumaの設定とタスク', 'https://github.com/seuros/capistrano-puma'],
      ['capistrano3-pumaのバージョンごとの変更', 'https://github.com/seuros/capistrano-puma/blob/master/CHANGELOG.md'],
      ['capistrano-sidekiqの設定とタスク', 'https://github.com/seuros/capistrano-sidekiq'],
      ['capistrano-sidekiqのバージョンごとの変更', 'https://github.com/seuros/capistrano-sidekiq/blob/master/CHANGELOG.md'],
      ['systemdのサービスの設定 WatchdogSec', 'https://man7.org/linux/man-pages/man5/systemd.service.5.html'],
      ['loginctl の enable-linger', 'https://man7.org/linux/man-pages/man1/loginctl.1.html'],
    ],
    review: ['25/2', '26/3', '55/1', '62/3', '68/1'],
    environment:
      'Capistrano 3.20.0、Puma 7.2.0、Sidekiq 7.3.10、Rails 8.1.2、Redis 8、Nginx 1.30.6で実行した記録です。1台のマシンの中に、ファイル、プロセス、ホスト名を分離した環境を3つ作り、app01、app02、job01の代わりにしています。SSH、GitHub、systemdは使わず、停止したSidekiqは記録用のスクリプトで起動し直しました。リリースの日時、コミットハッシュ、プロセスIDは教材用の値に置き換えています。app02は再起動の対象から外し、前のバージョンのまま動かしました。「gemが用意するタスク」と「ソケットユニットとログ」の節だけは、Ubuntu 24.04の仮想マシン1台にSSHで接続し、capistrano3-puma 8.1.0とcapistrano-sidekiq 3.2.0でデプロイした記録です。gemを更新する手順は、capistrano3-puma 5.2.0とcapistrano-sidekiq 2.3.1からの更新で確認しました。起動に時間がかかるアプリの代わりに、起動の途中で3秒待つようにしました。',
  },
  {
    id: '70',
    nav: '稼働中のテーブル変更',
    part: rolloutPart,
    title: '稼働中に予約テーブルを変更する',
    intro:
      '自由記述の note カラムを、選択肢を保存する loan_item カラムに置き換えます。前のバージョンが動いている間に、どの変更なら実行できるかを調べましょう。',
    sections: ['変更前の確認', 'バージョンとカラム', 'デプロイの分け方', '既存データのバックフィル', 'ロックと中止'],
    terms: [
      'バックアップ 復元 リストア CHECKSUM TABLE チェックサム mysqldump SHOW CREATE TABLE GROUP BY innodb_trx 長いトランザクション リハーサル',
      'ignored_columns 互換性 前方互換 後方互換 Unknown column NOT NULL INSERT partial_inserts rename_column MissingAttributeError 列 キャッシュ',
      'expand and contract 段階的な移行 両方に書く ダブルライト 二重書き込み ロールバック 切り戻し 手順書 条件 マイグレーション',
      'バックフィル in_batches update_all 分割更新 行ロック REPEATABLE READ 再開 補完 rake',
      'メタデータロック lock_wait_timeout Ctrl+C 固まる 止まる 中止 SHOW FULL PROCESSLIST Waiting for table metadata lock schema_table_lock_waits KILL rds_kill performance_schema ALGORITHM INSTANT INPLACE COPY LOCK=NONE オンラインDDL ALTER TABLE インデックス 索引 外部キー CHECK Duplicate column strong_migrations safety_assured 危険なマイグレーション インデックスの追加',
    ],
    sources: [
      ['Railsのignored_columns', 'https://api.rubyonrails.org/classes/ActiveRecord/ModelSchema/ClassMethods.html#method-i-ignored_columns-3D'],
      ['Railsのin_batches', 'https://api.rubyonrails.org/classes/ActiveRecord/Batches.html#method-i-in_batches'],
      ['MySQLのメタデータロック', mysql + 'metadata-locking.html'],
      ['メタデータロックを待たせているコネクション', mysql + 'sys-schema-table-lock-waits.html'],
      ['RDSでコネクションを切断する', 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/mysql-stored-proc-ending.html'],
      ['オンラインDDLで使えるアルゴリズム', mysql + 'innodb-online-ddl-operations.html'],
      ['オンラインDDLとメタデータロック', mysql + 'innodb-online-ddl-performance.html'],
      ['SQLの種類とロックする行', mysql + 'innodb-locks-set.html'],
      ['strong_migrationsが検出する変更', 'https://github.com/ankane/strong_migrations'],
    ],
    review: ['16/1', '26/2', '41/2', '42/3', '69/0'],
    environment:
      'Rails 8.1.2とMySQL 8.4で実行した記録です。バージョンとカラムの組み合わせは、バージョンごとにコネクションを分け、起動時に調べたカラムを保持したままテーブルを変更して試しました。6段階の図は、この結果を順番に並べたものです。2万件の予約はテスト用のデータで、ロックした行数はMySQLが返す概数を100の位で丸めました。コネクションIDは教材用の値に置き換えています。止まったマイグレーションは、別のプロセスで実行し、Ctrl+Cと同じシグナルを送って試しました。RDSとAuroraの操作は、公式の資料だけで確認しています。中止する条件の数字は一例です。',
  },
  {
    id: '71',
    nav: '複数台へのデプロイ',
    part: rolloutPart,
    title: '複数のサーバーに順番にデプロイする',
    intro:
      '3台のサーバーを1台ずつ新しいバージョンに更新します。残りのサーバーでリクエストを処理しきれるかを計算し、次の1台へ進む条件を数字で決めましょう。',
    sections: ['台数とキャパシティ', 'ローリングデプロイ', 'ヘルスチェック', 'コネクションドレイニング', '次へ進む条件'],
    terms: [
      'キャパシティ スループット 処理能力 レスポンスタイム 応答時間 失敗率 目標 冗長 台数 キュー 時間帯',
      'ローリングデプロイ ローリング更新 ブルーグリーンデプロイ blue green deployment app03 upstream down 登録解除 転送先 502 CSS 404 新旧バージョン セッション 保存先 スティッキーセッション sticky session secret_key_base CookieStore ログアウトされる S3 session_store.rb activerecord-session_store active_record_store cache_store',
      'ヘルスチェック /up /ready rails/health 間隔 しきい値 max_fails fail_timeout フェイルオープン 503',
      'コネクションドレイニング ドレイン SIGTERM SIGKILL TimeoutStopSec worker_shutdown_timeout 登録解除の遅延 deregistration delay UnknownJobClassError Sidekiq 順番',
      'カナリアリリース 段階的な公開 確率 件数 監視 中止条件 進む条件 比較',
    ],
    sources: [
      ['ALBのヘルスチェック', alb + 'target-group-health-checks.html'],
      ['ALBの登録解除の遅延', alb + 'edit-target-group-attributes.html'],
      ['ALBのスティッキーセッション', alb + 'edit-target-group-attributes.html#sticky-sessions'],
      ['Nginxのupstream', 'https://nginx.org/en/docs/http/ngx_http_upstream_module.html'],
      ['RailsのヘルスチェックのURL', 'https://api.rubyonrails.org/classes/Rails/HealthController.html'],
      ['Pumaのシグナル', 'https://puma.io/docs/signals/'],
      ['Pumaの worker_shutdown_timeout', 'https://puma.io/puma/Puma/DSL.html'],
      ['systemdの停止処理のタイムアウト', 'https://man7.org/linux/man-pages/man5/systemd-system.conf.5.html'],
      ['ブルーグリーンデプロイ', 'https://martinfowler.com/bliki/BlueGreenDeployment.html'],
      ['カナリアリリース', 'https://sre.google/workbook/canarying-releases/'],
    ],
    review: ['61/0', '63/3', '66/1', '69/2', '70/1'],
    environment:
      'Rails 8.1.2、Puma 7.2.0、Nginx 1.30.6、MySQL 8.4で実行した記録です。1台のマシンの中に、ファイルとプロセスを分離した環境を4つ作り、別々のIPアドレスを割り当てて、3台のサーバーとロードバランサーの代わりにしています。ロードバランサーはNginxで代用し、ALBは使っていません。DBの停止は、MySQLが新しい接続を拒否する設定にして再現しました。v7はCSSだけを変更したバージョンで、Pumaは更新していません。「台数とキャパシティ」と「次へ進む条件」の図は計算によるシミュレーションで、処理できる件数、届くリクエスト数、失敗する割合は仮の値です。',
  },
  {
    id: '72',
    nav: '失敗とロールバック',
    part: rolloutPart,
    title: '失敗したデプロイをロールバックする',
    intro:
      'デプロイが失敗したタイミングを選び、4台のサーバー、DB、ジョブ、送信済みのメールに何が残るかを調べます。ロールバックするか修正版をデプロイするかを決め、参加者への連絡メールまで作りましょう。',
    sections: ['失敗したタイミング', '戻る範囲', '戻らないもの', 'ロールバックか修正か', '確認と連絡'],
    terms: [
      'デプロイの失敗 deploy:failed current ワーカー マイグレーション 途中 linked_files 設定ファイル Errno::ENOENT ログ cap aborted! SSHKit::Runner::ExecuteError Exception while executing as exit status Tasks: TOP DEPLOY FAILED log/capistrano.log Capistranoの出力 エラーの読み方',
      'deploy:rollback ROLLBACK_RELEASE cleanup_rollback releases 切り戻し ロールバック 1つ前 2回実行',
      'UnknownJobClassError リトライ 再試行 メール 取り消せない CSS manifest マニフェスト capistrano-rails deploy:reverted entry_code 戻しても直らない 一部の人だけ キャッシュ',
      '再デプロイ 再配備 修正版 ロールフォワード 判断 影響範囲 互換性 db:rollback 受付停止',
      '復旧 確認 連絡メール 連絡文 訂正 お知らせ 主催者 記録 手順書 問い合わせ',
    ],
    sources: [
      ['Capistranoのロールバック', 'https://capistranorb.com/documentation/getting-started/rollbacks/'],
      ['Capistranoのデプロイとロールバックの流れ', 'https://capistranorb.com/documentation/getting-started/flow/'],
      ['Capistranoの設定（linked_files）', 'https://capistranorb.com/documentation/getting-started/configuration/'],
      ['capistrano-railsのアセットのロールバック', 'https://github.com/capistrano/rails/blob/v1.7.0/lib/capistrano/tasks/assets.rake'],
      ['Sidekiqのリトライ', 'https://github.com/sidekiq/sidekiq/wiki/Error-Handling'],
      ['Pumaの再起動と適用条件', 'https://puma.io/docs/restart/'],
    ],
    review: ['26/3', '57/2', '69/2', '70/2', '71/3'],
    environment:
      'Capistrano 3.20.0、Puma 7.2.0、Sidekiq 7.3.10、Rails 8.1.2、MySQL 8.4、Redis 8で実行した記録です。1台のマシンの中に、ファイルとプロセスを分離した環境を4つ作り、app01、app02、app03、job01の代わりにしています。失敗の原因として、集計のトランザクション、足りない設定ファイル、締め切りの計算の誤りの3つを用意しました。メールの配信サービスは、Redisに内容を保存するだけのプログラムです。リトライの時刻は早めました。ROLLBACK_RELEASEの動作はCapistranoのソースコードで確認しています。連絡メールは架空の事例です。',
  },
]
export const rolloutTerms: Term[] = [
  ['TSTP', 'Sidekiqに、実行中のジョブを続けたまま、新しいジョブの取得だけを止めさせるシグナルです。', '69/3'],
  ['keep_releases', 'Capistranoがデプロイの最後に残す、リリースの数です。', '69/4'],
  [
    'expand and contract',
    'カラムの追加、既存データのバックフィル、読み込むカラムの切り替え、古いカラムの削除などを、別々のデプロイに分けて進める方法です。',
    '70/2',
  ],
  ['バックフィル', '追加したカラムに、既存の行の値を後から入れる作業です。', '70/3'],
  [
    'メタデータロック',
    'トランザクションが使っているテーブルの定義を、ほかのコネクションが変更できないようにするMySQLの仕組みです。',
    '70/4',
  ],
  ['オンラインDDL', '読み書きを受け付けながら、テーブルの定義を変更することです。', '70/4'],
  ['ローリングデプロイ', '受付を続けながら、サーバーを1台ずつ新しいバージョンに入れ替える進め方です。', '71/1'],
  ['スティッキーセッション', '同じブラウザのリクエストを、ロードバランサーが同じサーバーに転送し続ける設定です。', '71/1'],
  ['ブルーグリーンデプロイ', '新しいバージョンのサーバーを一式用意し、確認した後で転送先をまとめて切り替える進め方です。', '71/1'],
  [
    'ヘルスチェック',
    'ロードバランサーが各サーバーに確認用のリクエストを送り、転送先にするかどうかを判定する仕組みです。',
    '71/2',
  ],
  ['コネクションドレイニング', '新しいリクエストを送るのをやめ、処理中のリクエストが終わるのを待つことです。', '71/3'],
  [
    'カナリアリリース',
    '一部のサーバーやユーザーだけに新しいバージョンを使わせ、問題がなければ対象を広げる進め方です。',
    '71/4',
  ],
]
