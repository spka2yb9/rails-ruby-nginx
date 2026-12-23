import type { LessonInfo, Term } from './lesson'

const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const alb = 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/'

export const rolloutPart = '予約を受け付けながら本番環境を更新する'
export const rollout: LessonInfo[] = [
  {
    id: '54',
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
    review: ['21/3', '23/3', '24/3'],
    environment: 'Puma 7.2.0、Capistrano 3.20.0を想定したシミュレーションです。',
    checked: '2026年12月20日',
  },
  {
    id: '55',
    nav: 'Capistranoでのデプロイ',
    part: rolloutPart,
    title: 'Capistranoで新しいバージョンに切り替える',
    intro:
      '3台のサーバーに新しいバージョンをデプロイします。ログを1行ずつ読み、どのサーバーで何が変わったかを確認しましょう。',
    sections: ['デプロイのログ', 'CSSの置き場所', 'Pumaの再起動', 'Sidekiqの再起動', '古いリリース'],
    terms: [
      'Capistrano デプロイ 配備 フック after deploy:updated deploy:published roles ロール primary production.rb タスク SSH db:migrate bundle check',
      'assets:precompile プリコンパイル Propshaft linked_dirs 共有ディレクトリ シンボリックリンク public/assets 404 ダイジェスト assets:clean capistrano-rails キャッシュ',
      'pumactl phased-restart stats booted_workers old_workers REVISION X-Events-Release 完了 待つ 交代',
      'Sidekiq TSTP TERM KILL シグナル タイムアウト systemd 重複 二重送信 長いジョブ 分割 BRPOP キュー',
      'keep_releases deploy:cleanup readlink cwd deleted 406 MissingExactTemplate ディスク 容量 releases 作業ディレクトリ',
    ],
    sources: [
      ['Capistranoのデプロイの流れ', 'https://capistranorb.com/documentation/getting-started/flow/'],
      ['Capistranoのフック', 'https://capistranorb.com/documentation/getting-started/before-after/'],
      ['Capistranoの設定', 'https://capistranorb.com/documentation/getting-started/configuration/'],
      ['Pumaの再起動と適用条件', 'https://puma.io/docs/restart/'],
      ['Sidekiqのシグナル', 'https://github.com/sidekiq/sidekiq/wiki/Signals'],
      ['Sidekiqのデプロイ', 'https://github.com/sidekiq/sidekiq/wiki/Deployment'],
    ],
    review: ['23/2', '24/3', '43/1', '48/3', '54/1'],
    environment:
      'Capistrano 3.20.0、Puma 7.2.0、Sidekiq 7.3.10、Rails 8.1.2、Redis 8、Nginx 1.30.6で実行した記録です。1台のマシンの中に、ファイル、プロセス、ホスト名を分離した環境を3つ作り、app01、app02、job01の代わりにしています。SSH、GitHub、systemdは使わず、停止したSidekiqは記録用のスクリプトで起動し直しました。リリースの日時、コミットハッシュ、プロセスIDは教材用の値に置き換えています。app02は再起動の対象から外し、前のバージョンのまま動かしました。',
    checked: '2026年12月22日',
  },
  {
    id: '56',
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
      'メタデータロック lock_wait_timeout ALGORITHM INSTANT INPLACE COPY LOCK=NONE オンラインDDL ALTER TABLE インデックス 索引 外部キー CHECK Duplicate column',
    ],
    sources: [
      ['Railsのignored_columns', 'https://api.rubyonrails.org/classes/ActiveRecord/ModelSchema/ClassMethods.html#method-i-ignored_columns-3D'],
      ['Railsのin_batches', 'https://api.rubyonrails.org/classes/ActiveRecord/Batches.html#method-i-in_batches'],
      ['MySQLのメタデータロック', mysql + 'metadata-locking.html'],
      ['オンラインDDLで使えるアルゴリズム', mysql + 'innodb-online-ddl-operations.html'],
      ['オンラインDDLとメタデータロック', mysql + 'innodb-online-ddl-performance.html'],
      ['SQLの種類とロックする行', mysql + 'innodb-locks-set.html'],
    ],
    review: ['15/1', '24/2', '35/2', '36/2', '55/0'],
    environment:
      'Rails 8.1.2とMySQL 8.4で実行した記録です。バージョンとカラムの組み合わせは、バージョンごとにコネクションを分け、起動時に調べたカラムを保持したままテーブルを変更して試しました。6段階の図は、この結果を順番に並べたものです。2万件の予約はテスト用のデータで、ロックした行数はMySQLが返す概数を100の位で丸めました。コネクションIDは教材用の値に置き換えています。中止する条件の数字は一例です。',
    checked: '2026年12月22日',
  },
  {
    id: '57',
    nav: '複数台へのデプロイ',
    part: rolloutPart,
    title: '複数のサーバーに順番にデプロイする',
    intro:
      '3台のサーバーを1台ずつ新しいバージョンに更新します。残りのサーバーでリクエストを処理しきれるかを計算し、次の1台へ進む条件を数字で決めましょう。',
    sections: ['台数とキャパシティ', 'ローリングデプロイ', 'ヘルスチェック', 'コネクションドレイニング', '次へ進む条件'],
    terms: [
      'キャパシティ スループット 処理能力 レスポンスタイム 応答時間 失敗率 目標 冗長 台数 キュー 時間帯',
      'ローリングデプロイ ローリング更新 app03 upstream down 登録解除 転送先 502 CSS 404 新旧バージョン',
      'ヘルスチェック /up /ready rails/health 間隔 しきい値 max_fails fail_timeout フェイルオープン 503',
      'コネクションドレイニング ドレイン SIGTERM SIGKILL TimeoutStopSec 登録解除の遅延 deregistration delay UnknownJobClassError Sidekiq 順番',
      'カナリアリリース 段階的な公開 確率 件数 監視 中止条件 進む条件 比較',
    ],
    sources: [
      ['ALBのヘルスチェック', alb + 'target-group-health-checks.html'],
      ['ALBの登録解除の遅延', alb + 'edit-target-group-attributes.html'],
      ['Nginxのupstream', 'https://nginx.org/en/docs/http/ngx_http_upstream_module.html'],
      ['RailsのヘルスチェックのURL', 'https://api.rubyonrails.org/classes/Rails/HealthController.html'],
      ['Pumaのシグナル', 'https://puma.io/docs/signals/'],
      ['systemdの停止処理のタイムアウト', 'https://man7.org/linux/man-pages/man5/systemd-system.conf.5.html'],
      ['カナリアリリース', 'https://sre.google/workbook/canarying-releases/'],
    ],
    review: ['47/0', '49/3', '52/1', '55/2', '56/1'],
    environment:
      'Rails 8.1.2、Puma 7.2.0、Nginx 1.30.6、MySQL 8.4で実行した記録です。1台のマシンの中に、ファイルとプロセスを分離した環境を4つ作り、別々のIPアドレスを割り当てて、3台のサーバーとロードバランサーの代わりにしています。ロードバランサーはNginxで代用し、ALBは使っていません。DBの停止は、MySQLが新しい接続を拒否する設定にして再現しました。v7はCSSだけを変更したバージョンで、RubyとPumaは更新していません。「台数とキャパシティ」と「次へ進む条件」の図は計算によるシミュレーションで、処理できる件数、届くリクエスト数、失敗する割合は仮の値です。',
    checked: '2026年12月22日',
  },
  {
    id: '58',
    nav: '失敗とロールバック',
    part: rolloutPart,
    title: '失敗したデプロイをロールバックする',
    intro:
      'デプロイが失敗したタイミングを選び、4台のサーバー、DB、ジョブ、送信済みのメールに何が残るかを調べます。ロールバックするか修正版をデプロイするかを決め、参加者への連絡メールまで作りましょう。',
    sections: ['失敗したタイミング', '戻る範囲', '戻らないもの', 'ロールバックか修正か', '確認と連絡'],
    terms: [
      'デプロイの失敗 deploy:failed current ワーカー マイグレーション 途中 linked_files 設定ファイル Errno::ENOENT ログ',
      'deploy:rollback ROLLBACK_RELEASE cleanup_rollback releases 切り戻し ロールバック 1つ前 2回実行',
      'UnknownJobClassError リトライ 再試行 メール 取り消せない CSS manifest マニフェスト capistrano-rails deploy:reverted entry_code',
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
    review: ['24/3', '45/2', '55/2', '56/2', '57/3'],
    environment:
      'Capistrano 3.20.0、Puma 7.2.0、Sidekiq 7.3.10、Rails 8.1.2、MySQL 8.4、Redis 8で実行した記録です。1台のマシンの中に、ファイルとプロセスを分離した環境を4つ作り、app01、app02、app03、job01の代わりにしています。失敗の原因として、集計のトランザクション、足りない設定ファイル、締め切りの計算の誤りの3つを用意しました。メールの配信サービスは、Redisに内容を保存するだけのプログラムです。リトライの時刻は早めました。ROLLBACK_RELEASEの動作はCapistranoのソースコードで確認しています。連絡メールは架空の事例です。',
    checked: '2026年12月22日',
  },
]
export const rolloutTerms: Term[] = [
  ['TSTP', 'Sidekiqに、実行中のジョブを続けたまま、新しいジョブの取得だけを止めさせるシグナルです。', '55/3'],
  ['keep_releases', 'Capistranoがデプロイの最後に残す、リリースの数です。', '55/4'],
  [
    'expand and contract',
    'カラムの追加、既存データのバックフィル、読み込むカラムの切り替え、古いカラムの削除などを、別々のデプロイに分けて進める方法です。',
    '56/2',
  ],
  ['バックフィル', '追加したカラムに、既存の行の値を後から入れる作業です。', '56/3'],
  [
    'メタデータロック',
    'トランザクションが使っているテーブルの定義を、ほかのコネクションが変更できないようにするMySQLの仕組みです。',
    '56/4',
  ],
  ['オンラインDDL', '読み書きを受け付けながら、テーブルの定義を変更することです。', '56/4'],
  ['ローリングデプロイ', '受付を続けながら、サーバーを1台ずつ新しいバージョンに入れ替える進め方です。', '57/1'],
  [
    'ヘルスチェック',
    'ロードバランサーが各サーバーに確認用のリクエストを送り、転送先にするかどうかを判定する仕組みです。',
    '57/2',
  ],
  ['コネクションドレイニング', '新しいリクエストを送るのをやめ、処理中のリクエストが終わるのを待つことです。', '57/3'],
  [
    'カナリアリリース',
    '一部のサーバーやユーザーだけに新しいバージョンを使わせ、問題がなければ対象を広げる進め方です。',
    '57/4',
  ],
]
