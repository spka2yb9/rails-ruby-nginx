import type { LessonInfo, Term } from './lesson'

const sre = 'https://sre.google/'
const pagerduty = 'https://docs.pagerduty.com/ops-guides/incident-response-guide/'
const alb = 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/'
const man = 'https://man7.org/linux/man-pages/'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const rds = 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/'
const ppc = 'https://www.ppc.go.jp/personalinfo/legal/'

export const incidentPart = '障害に対応し、ユーザーに状況を伝える'
export const incident: LessonInfo[] = [
  {
    id: '65',
    nav: '障害対応の開始',
    part: incidentPart,
    title: '障害対応を始める',
    intro:
      '流星群の観測会の受付が始まった直後に、エラーの問い合わせが届きます。届いた記録から事実と推測を分け、影響を受けた人数を調べましょう。担当を分けてサーバーを転送先から外し、参加者への最初のお知らせを作ります。',
    sections: ['事実と推測', '影響と重大度', '役割とエスカレーション', '暫定対応', '最初のお知らせ'],
    terms: [
      'インシデント 障害 問い合わせ アラート オンコール 当番 事実 推測 未確認 時系列 タイムライン ログ',
      '影響範囲 影響人数 重大度 severity SEV1 SEV2 アクセスログ ALB zcat awk sort uniq 集計 500',
      'インシデントコマンダー IC 指揮 調査 連絡 分担 エスカレーション 応援 引き継ぎ 記録',
      '暫定対応 応急処置 恒久対応 転送先から外す deregister-targets 受付停止 paused 切り離し',
      'お知らせ 連絡文 連絡メール 告知 ステータスページ テンプレート 主催者 次の連絡 原因調査中',
    ],
    sources: [
      ['Googleの障害対応（役割と引き継ぎ）', sre + 'sre-book/managing-incidents/'],
      ['Googleの障害対応（暫定対応と連絡）', sre + 'workbook/incident-response/'],
      ['PagerDutyの重大度の例', pagerduty + 'severity-levels'],
      ['PagerDutyの社外への連絡の手引き', pagerduty + 'external-comms'],
      ['ALBのアクセスログ', alb + 'load-balancer-access-logs.html'],
      ['ALBの転送先を外す設定と待ち時間', alb + 'edit-target-group-attributes.html'],
      ['転送先を外すAWS CLIのコマンド', 'https://docs.aws.amazon.com/cli/latest/reference/elbv2/deregister-targets.html'],
    ],
    review: ['57/3', '58/4', '59/1', '59/3', '64/2'],
    environment:
      '問い合わせ、会話、件数は架空の事例です。300件の予約の画面表示は、3台のサーバーに同じ確率で転送され、500を受け取った人の一部が再読み込みすると仮定して計算しました。ロードバランサーのログは同じ計算から作成したもので、集計のコマンドはこのログに対して実際に実行しています。分担ごとの時刻は、作業と質問にかかる時間を仮定したシミュレーションです。AWSのコマンドは実行していません。重大度の段階とエスカレーションの条件は、このチームが決めた例です。',
    checked: '2026年12月22日',
  },
  {
    id: '66',
    nav: 'サーバーの切り分け',
    part: incidentPart,
    title: 'サーバーの異常を切り分ける',
    intro:
      '転送先から外したapp02にログインし、完了画面だけが500になる原因を調べます。ログを残しながら空き容量を増やす方法を比べ、同じ500でも原因が違う例や、変更したはずの内容が表示されない例も調べましょう。最後に、ログの保存を自動化する前に決めておく条件を考えます。',
    sections: ['容量とログの確認', 'ログの保全と復旧', '同じ500の切り分け', '古いレスポンス', '自動化と停止条件'],
    terms: [
      'top free df du ss journalctl CPU メモリ ディスク容量 使用率 No space left on device ENOSPC inode Logger FileStore ログが書き込まれない',
      'rm truncate cp cmp lsof +L1 deleted 削除したのに容量が空かない copytruncate logrotate デバッグログ ログレベル debug info RAILS_LOG_LEVEL',
      'EACCES EMFILE Too many open files ファイルディスクリプタ ulimit LimitNOFILE 1024 名前解決 getent curl 6 7 60 ECONNREFUSED 証明書 有効期限 openssl',
      '古いページ 反映されない current シンボリックリンク ワーカー phased restart 環境変数 EnvironmentFile X-Cache-Status HIT キャッシュ',
      'シェルスクリプト bash set -euo pipefail 終了ステータス 自動化 停止条件 中止 バックアップ 手順書',
    ],
    sources: [
      ['Railsガイドのログレベル', 'https://guides.rubyonrails.org/debugging_rails_applications.html#log-levels'],
      ['Railsガイドの FileStore', 'https://guides.rubyonrails.org/caching_with_rails.html#activesupport-cache-filestore'],
      ['Ruby の Logger の書き込み処理（1.7.0）', 'https://github.com/ruby/logger/blob/v1.7.0/lib/logger/log_device.rb'],
      ['df のマニュアル', man + 'man1/df.1.html'],
      ['ファイルを削除したときの動作（unlink）', man + 'man2/unlink.2.html'],
      ['lsof のマニュアル', man + 'man8/lsof.8.html'],
      ['logrotate のマニュアル', man + 'man8/logrotate.8.html'],
      ['開いているファイルの一覧（/proc/PID/fd）', man + 'man5/proc_pid_fd.5.html'],
      ['systemd のリソース上限の初期値', man + 'man5/systemd-system.conf.5.html'],
      ['systemd の EnvironmentFile', man + 'man5/systemd.exec.5.html'],
      ['curl の終了ステータス', 'https://everything.curl.dev/cmdline/exitcode.html'],
      ['Nginxの $upstream_cache_status', 'https://nginx.org/en/docs/http/ngx_http_upstream_module.html#var_upstream_cache_status'],
    ],
    review: ['18/2', '21/1', '53/3', '60/2', '65/3'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0、Nginx 1.30.6、MySQL 8.4で実行しました。ディスクの容量不足は、/srv を16MBのtmpfsにした使い捨ての環境で再現しています。そのため、対応の後の使用率は本文のapp02とは違います。地図サービスは、ローカルで動かした架空のサーバーです。app01とapp02のターミナル、7月10日の時刻、ログの大きさは架空の事例です。',
    checked: '2026年12月22日',
  },
  {
    id: '67',
    nav: 'DBの復元と照合',
    part: incidentPart,
    title: 'DBを復元して予約を照合する',
    intro:
      '担当者が誤ったSQLを実行し、流星群の観測会の予約300件がすべてキャンセル済みになりました。ダンプとバイナリログを使い、誤ったSQLの直前の状態を別のサーバーに復元します。本番の予約と照合し、誤って変わった予約だけを戻してから、受付を再開できるかを判断しましょう。',
    sections: ['RPOとRTO', 'レプリケーション', 'ポイントインタイムリカバリ', '予約の照合', '受付の再開'],
    terms: [
      'RPO RTO 目標復旧時点 目標復旧時間 バックアップ 復旧 ダンプ mysqldump 誤操作 UPDATE WHERE セミコロン 自動コミット ROLLBACK',
      'レプリケーション レプリカ プライマリ ソース スレーブ マスター バイナリログ リレーログ フェイルオーバー 切り替え super_read_only read_only SOURCE_DELAY 遅延レプリカ マルチAZ スプリットブレイン',
      'ポイントインタイムリカバリ PITR 時点復元 --source-data SHOW BINLOG EVENTS CHANGE REPLICATION SOURCE TO START REPLICA UNTIL SHOW REPLICA STATUS mysqlbinlog --stop-position LatestRestorableTime',
      '照合 突き合わせ 差分 LEFT JOIN <=> GROUP_CONCAT booking_changes 変更履歴 corrected 件数の確認 補正',
      '受付再開 定員超過 paused 残席数 再開の条件 復旧時間の内訳 Sidekiqの停止',
    ],
    sources: [
      ['MySQLの自動コミットとロールバック', mysql + 'commit.html'],
      ['MySQLのレプリケーション', mysql + 'replication.html'],
      ['MySQLのバイナリログ', mysql + 'binary-log.html'],
      ['レプリカへの適用を遅らせる設定', mysql + 'replication-delayed.html'],
      ['故障したときに書き込み先を切り替える手順', mysql + 'replication-solutions-switch.html'],
      ['読み取り専用にする設定（super_read_only）', mysql + 'server-system-variables.html#sysvar_super_read_only'],
      ['mysqldump のオプション', mysql + 'mysqldump.html'],
      ['バイナリログの位置を指定した復元', mysql + 'point-in-time-recovery-positions.html'],
      ['START REPLICA の UNTIL', mysql + 'start-replica.html'],
      [
        'RPOとRTOの決め方（AWS）',
        'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_objective_defined_recovery.html',
      ],
      ['RDSで日時を指定して復元する', rds + 'USER_PIT.html'],
      ['RDSのマルチAZ配置のフェイルオーバー', rds + 'Concepts.MultiAZ.Failover.html'],
    ],
    review: ['24/2', '33/1', '58/2', '65/1', '66/1'],
    environment:
      'MySQL 8.4.13を3台起動してdb01、db02、restore01とし、Rails 8.1.2で予約を保存しました。レプリケーション、復元、照合、予約を戻す処理は、この3台で実際に実行した結果です。SQLを読みやすくするため、binlog_rows_query_log_events をONにしています。mysqlbinlog、遅延レプリカ、RDSは実行していません。RPOとRTO、復旧の作業時間、7月10日の時刻と、受付を止める時刻を変えたときの人数は、仮定した値です。',
    checked: '2026年12月22日',
  },
  {
    id: '68',
    nav: '通知と決済の補正',
    part: incidentPart,
    title: '通知と決済の不整合を修正する',
    intro:
      '予約は元に戻りましたが、Sidekiqを停止している間に、送信していない通知と返金待ちの決済が残りました。外部サービスの記録と照合し、もう一度実行してよいものと、記録を直すものに分けましょう。補正した内容を記録に残し、影響を受けた人に、予約と支払いの状態を伝えます。',
    sections: ['記録の分類', '外部サービスとの照合', '再実行の範囲', '補正の記録', '参加者への説明'],
    terms: [
      '滞留 失敗 重複 結果不明 pending unknown failed refund_pending outbound_messages payments GROUP BY 件数 集計 Sidekiqの停止',
      '照合 突き合わせ Reconciliation provider_id 冪等キー Webhook SyncPaymentJob RefundPaymentsJob 食い違い 返金漏れ 誤返金',
      '再送 再実行 リトライ 冪等キーの保存期間 24時間 二重送信 二重請求 送信履歴 DispatchMessagesJob 問い合わせ',
      '補正 corrections 監査 理由 根拠 操作者 確認者 レビュー polymorphic ポリモーフィック関連付け comparison inquire apply 再開 RecordNotUnique ユニークインデックス InquirePaymentsJob 例外',
      '説明 お詫び メール 文面 影響を受けた人 返金 宛先 連絡文 問い合わせ先',
    ],
    sources: [
      ['冪等キーの保存期間の例（Stripe）', 'https://docs.stripe.com/api/idempotent_requests'],
      ['Webhookの再送の仕様（Standard Webhooks）', 'https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md'],
      ['Railsガイドのポリモーフィック関連付け', 'https://guides.rubyonrails.org/association_basics.html#polymorphic-associations'],
      ['Railsガイドの comparison バリデーション', 'https://guides.rubyonrails.org/active_record_validations.html#comparison'],
      ['Active Recordの行ロック（with_lock）', 'https://api.rubyonrails.org/classes/ActiveRecord/Locking/Pessimistic.html'],
      ['Sidekiqのジョブを冪等にする理由', 'https://github.com/sidekiq/sidekiq/wiki/Best-Practices'],
      ['PagerDutyの社外への連絡の手引き', pagerduty + 'external-comms'],
    ],
    review: ['44/3', '45/1', '45/3', '46/4', '67/3'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0、MySQL 8.4.13で実行しました。第44〜46章のコードを使い、7月10日の申し込み、通知、決済を、時刻を変えながら順番に実行した記録です。予約のテーブルには、第32章のユニークインデックスも追加しています。メール配信サービスとミナト決済は、ローカルで動かした架空のサーバーです。HTTPのタイムアウトは1秒で、結果不明の通知と決済は、途中で接続を切って作りました。ジョブはSidekiqを使わず、その場で実行しています。再送と再開の結果は、方法ごとに16時10分の記録に戻してから実行しました。参加者へのメールは架空の事例です。',
    checked: '2026年12月23日',
  },
  {
    id: '69',
    nav: '情報漏えいの疑い',
    part: incidentPart,
    title: '情報漏えいの疑いに対応する',
    intro:
      '案内サイトのAPIトークンが、公開リポジトリに入っていたと連絡がありました。調査に使う記録を残しながらトークンとアカウントを止め、権限の範囲とアクセスログを照合しましょう。確認したことと分からないことを分けて、専門の担当者に引き継ぎます。',
    sections: ['停止と証拠保全', 'ローテーションと失効', '権限とアクセスログ', '確認した影響と疑い', '再開の条件'],
    terms: [
      '情報漏えい 情報漏洩 流出 公開リポジトリ APIトークン 認証情報 停止 証拠保全 sha256sum ハッシュ値 ログイン記録',
      'ローテーション 再発行 失効 無効化 パスワード変更 Cookie セッション ログアウト secret_key_base 秘密鍵 キー交換',
      '権限の範囲 アクセスログ 閲覧記録 IPアドレス 送信元 照合 名簿 不正アクセス 影響範囲 監査',
      '個人情報保護委員会 個人情報保護法 速報 確報 報告期限 通知 法務 引き継ぎ 影響人数 変更履歴 二次被害',
      '再開 許可リスト allowed_addresses remote_ip 403 監査ログ roster_views アカウントの共有',
    ],
    sources: [
      ['個人情報保護委員会の漏えい等の対応', ppc + 'leakAction/'],
      ['個人情報保護法ガイドライン（通則編）', ppc + 'guidelines_tsusoku/'],
      ['2026年に公布された個人情報保護法の改正', ppc + 'r8kaiseihogohou/'],
      ['IPAの情報漏えい発生時の対応ポイント集', 'https://www.ipa.go.jp/security/guide/ps6vr70000007pkg-att/rouei_taiou.pdf'],
      ['NISTのインシデント対応の指針（SP 800-61 Rev. 3）', 'https://csrc.nist.gov/pubs/sp/800/61/r3/final'],
      [
        'リポジトリに入れた認証情報への対応（GitHub）',
        'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository',
      ],
      ['Railsガイドのセッションと secret_key_base', 'https://guides.rubyonrails.org/security.html#session-storage'],
      ['ALBのアクセスログ', alb + 'load-balancer-access-logs.html'],
      ['sha256sum のオプション', man + 'man1/sha256sum.1.html'],
    ],
    review: ['12/2', '13/1', '16/0', '39/1', '65/1'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、MySQL 8.4.13で実行しました。第39章までのコードに、7月8日から14日までのリクエストを、時刻を変えながら順番に送った記録です。対応の順番、認証情報の変更、再開の条件の結果は、同じ状態に戻してから1つずつ実行しました。secret_key_base の変更は、アプリを再起動せず、リクエストの処理に使う値を入れ替えて試しています。ロードバランサーのログは、Railsが返したステータスコードをもとに教材用に作成し、関係のないリクエストも加えました。集計とハッシュ値のコマンドは、このログに対して実際に実行しています。IPアドレスは、文書に使うために予約された範囲から選びました。運営会社とのやり取りと担当者の判断は架空の事例です。',
    checked: '2026年12月23日',
  },
  {
    id: '70',
    nav: '再発防止策の決定',
    part: incidentPart,
    title: '再発防止策を決める',
    intro:
      '3つのインシデントの記録を持ち寄り、気づくまでの時間と、直すまでの時間を分けて比べます。個人を責めずに原因を書き、7月10日の障害に改善策を加えると何が短くなるかを調べましょう。使用率のアラートと、障害を再現するテストも追加し、改善策ごとに担当者、期限、効果を確認する方法を決めます。',
    sections: ['TTDとTTR', 'ポストモーテム', '改善策の比較', 'アラートとコードの修正', '担当と効果の確認'],
    terms: [
      'TTD TTR MTTD MTTR 検知 復旧 平均復旧時間 所要時間 対応の記録 比較',
      'ポストモーテム 振り返り 事後検証 blameless 個人を責めない 原因 根本原因 経緯 うまくいったこと 運がよかったこと',
      '改善策 再発防止 再生 手順書 ランブック 訓練 遅延レプリカ --safe-updates トランザクション ROLLBACK 件数の確認 ERROR 1175',
      '使用率 アラート しきい値 ディスク CloudWatch disk_used_percent 再現テスト 回帰テスト allow and_raise atomic_write Rails.error.handle エラーレポーター InquirePaymentsJob',
      '担当者 期限 完了条件 効果の確認 障害訓練 確率 平均 見送り',
    ],
    sources: [
      [
        '検知と復旧の時間の定義（Google Cloud）',
        'https://cloud.google.com/blog/products/gcp/know-thy-enemy-how-to-prioritize-and-communicate-risks-cre-life-lessons',
      ],
      ['個人を責めないポストモーテム（Google）', sre + 'sre-book/postmortem-culture/'],
      ['ポストモーテムの例（Google）', sre + 'sre-book/example-postmortem/'],
      ['ポストモーテムの良い例と悪い例（Google）', sre + 'workbook/postmortem-culture/'],
      ['復旧時間の平均を使うときの問題（Google）', sre + 'resources/practices-and-processes/incident-metrics-in-sre/'],
      ['mysql コマンドの --safe-updates', mysql + 'mysql-tips.html#safe-updates'],
      [
        'CloudWatchエージェントのメトリクス',
        'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/metrics-collected-by-CloudWatch-agent.html',
      ],
      ['CloudWatchのアラームの条件', 'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarm-evaluation.html'],
      [
        'CloudWatchで値が届かないときの扱い',
        'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/alarms-and-missing-data.html',
      ],
      ['RSpecで例外を発生させる書き方', 'https://rspec.info/features/3-13/rspec-mocks/configuring-responses/raising-an-error/'],
      ['Railsのエラーレポーター', 'https://guides.rubyonrails.org/error_reporting.html'],
    ],
    review: ['41/1', '59/3', '65/2', '66/4', '68/3'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4.13で実行しました。誤ったSQLは、7月10日と同じ321件の予約を保存した使い捨てのMySQLで、方法ごとに最初の状態に戻して試しています。トランザクションを使う方法では、構文エラーの後の ROLLBACK まで実行するために、mysql コマンドに --force を付けました。テストは第66章と第68章のアプリのコードを読み込み、容量不足、地図サービスの停止、ミナト決済のレスポンスを、メソッドの動作を差し替えて再現しました。CloudWatchのアラートと、外部のエラー監視サービスへの送信は設定していません。改善策を加えた後の作業時間、/srv の使用率の変化、障害が起きない割合は、画面に書いた仮定から計算した値です。インシデントの時刻、担当者の判断、改善策の期限は架空の事例です。',
    checked: '2026年12月23日',
  },
]
export const incidentTerms: Term[] = [
  [
    'インシデント',
    'サービスをふだんどおりに提供できなくなった、またはそのおそれがある出来事です。原因が分かる前から、影響を止める操作と連絡を進めます。',
    '65/0',
  ],
  ['重大度', '影響の大きさを段階で表したものです。SEV1、SEV2のように書き、連絡する相手やお知らせの間隔を決めるために使います。', '65/1'],
  [
    'インシデントコマンダー',
    '障害対応の指揮を担当する人です。届いた事実をまとめ、重大度を判断し、行う操作と担当者を決めます。',
    '65/2',
  ],
  ['エスカレーション', '担当者だけでは解決できないときに、別の担当者や責任者に対応を求めることです。', '65/2'],
  ['暫定対応', '原因を取り除く前に、影響を止めたり減らしたりするために行う操作です。', '65/3'],
  [
    'inode',
    'ファイルごとに、所有者、権限、大きさなどの情報を保存するデータです。空き容量があっても、inodeを使い切ると新しいファイルを作れません。',
    '66/0',
  ],
  ['ログレベル', 'どの種類のログまで出力するかを決める設定です。debug にすると、実行したSQLも記録されます。', '66/1'],
  [
    'ファイルディスクリプタ',
    'プロセスが開いているファイルやソケットを区別する番号です。1つのプロセスが同時に使える数には上限があります。',
    '66/2',
  ],
  ['RPO', '障害で失われてもよい変更の量を、時間の長さで表した目標です。RPOが5分なら、失われてもよいのは直前の5分間に保存した変更までです。', '67/0'],
  ['RTO', 'サービスが止まってから再開するまでの時間の目標です。復元だけでなく、判断や確認にかかる時間も含みます。', '67/0'],
  [
    'レプリケーション',
    'あるデータベースサーバーの変更を別のサーバーにも適用し、同じデータを保つ仕組みです。書き込む側をプライマリ、変更を受け取る側をレプリカと呼びます。',
    '67/1',
  ],
  ['バイナリログ', 'MySQLが、コミットされた変更を順番に記録するファイルです。レプリケーションと、選んだ時点への復元に使います。', '67/1'],
  ['フェイルオーバー', 'サーバーが故障したときに、予備のサーバーへ処理を切り替えることです。', '67/1'],
  [
    'ポイントインタイムリカバリ（PITR）',
    'バックアップを読み込んだ後、その後の変更の記録を途中まで適用し、選んだ時点の状態に復元することです。',
    '67/2',
  ],
  ['補正', '障害や誤操作で間違った記録を、正しい値に直すことです。変更前後の値、理由、根拠、補正した人を一緒に記録します。', '68/3'],
  [
    'ポリモーフィック関連付け',
    '1つの関連付けで、複数のモデルのどれかを参照する仕組みです。参照先のモデルの名前とIDを、2つのカラムに保存します。',
    '68/3',
  ],
  [
    '証拠保全',
    '後の調査や法的な手続きに備えて、内容が変わっていないと説明できる形でログなどの記録を保存することです。ハッシュ値、保存した時刻、担当者を一緒に記録します。',
    '69/0',
  ],
  [
    'ローテーション',
    'トークンやパスワードなどの認証情報を、新しい値に入れ替えることです。漏れた疑いがあるときは、前の値をすぐに使えなくします。',
    '69/1',
  ],
  ['TTD', '影響が始まってから、対応できる人が気づくまでの時間です。監視する項目やアラートを追加すると短くなります。', '70/0'],
  ['TTR', '対応できる人が気づいてから、影響が終わるまでの時間です。手順書を用意し、訓練しておくと短くなります。気づくまでの時間も含めて数える資料があります。', '70/0'],
  [
    'ポストモーテム',
    'インシデントの影響、経緯、原因、再発防止策をまとめた文書です。個人を責めずに、手順やコードを直すために書きます。',
    '70/1',
  ],
]
