import type { LessonInfo, Term } from './lesson'

export const waitingPart = 'リクエストがどこで待つかを調べる'
const nginx = 'https://nginx.org/en/docs/'
const aws = 'https://docs.aws.amazon.com/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const waiting: LessonInfo[] = [
  {
    id: '47',
    nav: 'リクエストの経路',
    part: waitingPart,
    title: 'ブラウザからDBまでの経路を調べる',
    intro:
      '受付を始めた直後に、募集ページの表示が遅くなりました。アプリを2台のサーバーで動かす本番環境の構成をたどり、リクエストが通る経路と、それぞれの場所に残るログを確認します。',
    sections: [
      'リクエストの経路',
      'セキュリティグループ',
      'IAMと最小権限',
      'リクエストIDとログ',
      'curlでの計測',
    ],
    terms: [
      '本番環境 構成図 ロードバランサー ALB app01 app02 DNS TLS 振り分け 冗長化 ヘルスチェック AWS EC2 RDS ElastiCache',
      'セキュリティグループ パブリックサブネット プライベートサブネット VPC 3306 公開 非公開 Connection refused timed out タイムアウト ファイアウォール 踏み台サーバー',
      'IAM ポリシー ステートメント ロール 最小権限 S3 バケット AccessDenied Effect Action Resource Deny',
      'リクエストID X-Request-Id request_id X-Amzn-Trace-Id query_log_tags SQLのコメント ログ 相関 スロークエリログ',
      'curl -w time_connect time_appconnect time_starttransfer time_total TLSハンドシェイク レスポンスタイム 応答時間 遅い 計測 TTFB',
    ],
    sources: [
      [
        'ALBのヘルスチェック',
        aws + 'elasticloadbalancing/latest/application/target-group-health-checks.html',
      ],
      ['セキュリティグループ', aws + 'vpc/latest/userguide/vpc-security-groups.html'],
      ['サブネットの種類', aws + 'vpc/latest/userguide/configure-subnets.html#subnet-types'],
      ['接続がタイムアウトする原因', aws + 'AWSEC2/latest/UserGuide/TroubleshootingInstancesConnecting.html'],
      ['IAMポリシーが評価される順番', aws + 'IAM/latest/UserGuide/reference_policies_evaluation-logic.html'],
      [
        'IAMのベストプラクティス（最小権限）',
        aws + 'IAM/latest/UserGuide/best-practices.html#grant-least-privilege',
      ],
      ['ALBのアクセスログ', aws + 'elasticloadbalancing/latest/application/load-balancer-access-logs.html'],
      [
        'ALBがリクエストに付けるトレースID',
        aws + 'elasticloadbalancing/latest/application/load-balancer-request-tracing.html',
      ],
      ['Nginxのリクエストの識別子 $request_id', nginx + 'http/ngx_http_core_module.html#var_request_id'],
      ['RailsのリクエストID', api + 'ActionDispatch/RequestId.html'],
      ['SQLにコメントを付ける ActiveRecord::QueryLogs', api + 'ActiveRecord/QueryLogs.html'],
      ['curlの -w で表示できる項目', 'https://curl.se/docs/manpage.html#-w'],
    ],
    review: ['18/2', '20/2', '22/2', '22/3', '29/1', '44/2'],
    environment:
      'AWSの構成、セキュリティグループ、IAMの結果はシミュレーションです。ロードバランサーのアクセスログは、ALBの公式の項目から時刻などを省いたサンプルです。Nginx、Rails、MySQLのログは、Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2、MySQL 8.4で実行した記録で、リクエストIDを短い値に置き換えました。リクエストが重なるように、募集ページの処理を0.3秒待たせています。MySQLのスロークエリログは、記録する実行時間の基準を0秒にしました。curlの時間は、ローカルのマシンで3回測ったうちの最も短い1回です。離れた場所からの通信を再現するために、片道20ミリ秒の遅延を加えました。TCPの接続だけは、この遅延の影響を受けません。サイズの大きい名簿は、受信の速さを毎秒約1.2MBに制限して測りました。',
    checked: '2026年12月22日',
  },
  {
    id: '48',
    nav: 'リバースプロキシ',
    part: waitingPart,
    title: 'Nginxをリバースプロキシとして設定する',
    intro:
      '写真だけが404になる、APIのパスが変わる、完了画面が http:// で開く。Nginxの設定が原因の不具合を1つずつ再現し、どの設定が使われ、Railsに何が届くかを確認します。',
    sections: ['serverとlocation', 'upstreamとproxy_pass', '転送するヘッダー', 'チェックとリロード'],
    terms: [
      'location 正規表現 前方一致 ^~ = server_name default_server 優先順位 404 try_files',
      'リバースプロキシ upstream proxy_pass 末尾のスラッシュ 転送先 max_fails fail_timeout proxy_next_upstream upstream_status 再送',
      'X-Forwarded-For X-Forwarded-Proto Host real_ip set_real_ip_from remote_ip 偽装 ヘッダー http https リダイレクト',
      'nginx -t nginx -T nginx -s reload リロード 再読み込み 構文チェック 検査 ワーカー host not found in upstream 502',
    ],
    sources: [
      ['Nginxが server を選ぶ順番', nginx + 'http/request_processing.html'],
      ['Nginxが location を選ぶ順番', nginx + 'http/ngx_http_core_module.html#location'],
      ['proxy_pass とパスの置き換え', nginx + 'http/ngx_http_proxy_module.html#proxy_pass'],
      [
        '別の転送先に再送する条件 proxy_next_upstream',
        nginx + 'http/ngx_http_proxy_module.html#proxy_next_upstream',
      ],
      ['upstream の server の設定', nginx + 'http/ngx_http_upstream_module.html#server'],
      ['転送するヘッダーの設定 proxy_set_header', nginx + 'http/ngx_http_proxy_module.html#proxy_set_header'],
      ['接続元のIPアドレスを置き換える set_real_ip_from', nginx + 'http/ngx_http_realip_module.html'],
      [
        'ALBが付ける X-Forwarded ヘッダー',
        aws + 'elasticloadbalancing/latest/application/x-forwarded-headers.html',
      ],
      ['Railsが接続元を判定する RemoteIp', api + 'ActionDispatch/RemoteIp.html'],
      ['Nginxのリロードと停止', nginx + 'control.html'],
      ['nginx コマンドのオプション', nginx + 'switches.html'],
    ],
    review: ['3/1', '22/0', '22/1', '22/3', '39/2', '47/1'],
    environment:
      'Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2を動かした結果です。ロードバランサーの代わりに、同じヘッダーを付ける server の設定を、同じNginxに追加しました。選ばれた location が分かるように、レスポンスにヘッダーを追加しています。設定に書いた公開ファイルのディレクトリは本番環境のパスに、PIDと時刻は教材用の値に置き換えました。location の判定の説明は公式の仕様から組み立て、実行結果と一致することをテストで確認しています。',
    checked: '2026年12月22日',
  },
  {
    id: '49',
    nav: 'エラーの発生元',
    part: waitingPart,
    title: 'レスポンスの遅れとエラーの発生元を調べる',
    intro:
      '写真をダウンロードする人がいると募集ページまで遅くなり、名簿をアップロードすると413、申し込むと504が返りました。NginxとPumaの間で発生する遅れとエラーを再現し、どのログを見れば発生元が分かるかを調べます。',
    sections: ['バッファリング', 'サイズと時間の上限', '接続エラーとタイムアウト', '502と504の発生元'],
    terms: [
      'バッファリング proxy_buffering proxy_request_buffering X-Accel-Buffering 遅い回線 ダウンロード アップロード 一時ファイル',
      '413 Request Entity Too Large client_max_body_size アップロード タイムアウト proxy_read_timeout proxy_connect_timeout idle timeout 60秒',
      '504 502 499 Connection refused timed out upstream prematurely closed 二重予約 再送',
      '502 Bad Gateway 504 Gateway Timeout elb_status_code target_status_code upstream_status error.log 原因 切り分け',
    ],
    sources: [
      [
        'レスポンスのバッファリング proxy_buffering',
        nginx + 'http/ngx_http_proxy_module.html#proxy_buffering',
      ],
      [
        'アップロードのバッファリング proxy_request_buffering',
        nginx + 'http/ngx_http_proxy_module.html#proxy_request_buffering',
      ],
      [
        'リクエストの本文のサイズの上限 client_max_body_size',
        nginx + 'http/ngx_http_core_module.html#client_max_body_size',
      ],
      [
        'レスポンスを待つ時間の上限 proxy_read_timeout',
        nginx + 'http/ngx_http_proxy_module.html#proxy_read_timeout',
      ],
      [
        '接続を待つ時間の上限 proxy_connect_timeout',
        nginx + 'http/ngx_http_proxy_module.html#proxy_connect_timeout',
      ],
      [
        '転送先のステータスコード $upstream_status',
        nginx + 'http/ngx_http_upstream_module.html#var_upstream_status',
      ],
      [
        'ALBのidle timeout',
        aws +
          'elasticloadbalancing/latest/application/application-load-balancers.html#load-balancer-attributes',
      ],
      [
        'ALBが返す502と504の原因',
        aws + 'elasticloadbalancing/latest/application/load-balancer-troubleshooting.html#http-504-issues',
      ],
      ['502の意味（RFC 9110）', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-502-bad-gateway'],
      ['504の意味（RFC 9110）', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-504-gateway-timeout'],
    ],
    review: ['22/2', '22/3', '25/0', '33/1', '43/0', '47/3'],
    environment:
      'Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2、MySQL 8.4を動かし、1回だけ測定した結果です。Nginxのタイムアウトは1秒に短縮しました。Pumaは、「バッファリング」の節では1スレッドで、「接続エラーとタイムアウト」の節では2ワーカー、各5スレッドで動かしています。時間は環境によって変わるので、条件による差だけを見てください。「502と504の発生元」の節では、ロードバランサーのログとサンプル5を、ALBの公式の項目に合わせて作りました。NginxとRailsのログは「接続エラーとタイムアウト」の節と同じ実行記録で、リクエストIDを短い値に置き換えました。ログのURLに付いている wait、die、pay は、問題を再現するためのパラメータです。',
    checked: '2026年12月22日',
  },
  {
    id: '50',
    nav: 'Pumaの並行処理',
    part: waitingPart,
    title: 'Pumaがリクエストを並行処理する仕組みを読む',
    intro:
      'Railsの処理は0.3秒なのに、ユーザーは0.9秒待っていました。プロセスとスレッドの数、同時に送る件数、処理の内容を変えながら、リクエストがどこで待っているかを調べます。',
    sections: ['マスタープロセスとワーカー', 'スレッドとキュー', 'GVLとI/O待ち', '接続からレスポンスまで'],
    terms: [
      'Puma workers クラスタモード シングルモード マスタープロセス 親プロセス 子プロセス ワーカー booted PID kill CPU コア',
      'threads スレッド 待ち行列 キュー 同時 並行 待ち時間 スループット Little 本数',
      'GVL GIL Global VM Lock CPU I/O 入出力 mysql2 計算 並列',
      'Reactor queue_requests accept ソケット backlog キュー 待ち行列 urt Completed keep-alive 遅いクライアント',
    ],
    sources: [
      ['Pumaのアーキテクチャ', 'https://github.com/puma/puma/blob/v7.2.0/docs/architecture.md'],
      ['スレッドとワーカーの設定（Puma）', 'https://github.com/puma/puma/blob/v7.2.0/README.md'],
      [
        'Reactorを使うかの設定 queue_requests',
        'https://puma.io/puma/Puma/DSL.html#queue_requests-instance_method',
      ],
      ['Rubyの Thread クラス', 'https://docs.ruby-lang.org/en/3.4/Thread.html'],
      [
        '本番環境のパフォーマンスチューニング（Railsガイド）',
        'https://guides.rubyonrails.org/v8.1/tuning_performance_for_deployment.html',
      ],
    ],
    review: ['20/0', '21/2', '43/0', '47/4', '49/0', '49/2'],
    environment:
      'Puma 7.2.0とRuby 3.4.8で、待つだけの処理と計算を続ける処理を実行する小さなアプリを動かした結果です。Railsは使っていません。CPUのコアが4つあるローカルのマシンで測定しました。「GVLとI/O待ち」の節は3回測ったうちの最も短い1回、ほかの節は1回の測定です。リクエストがどのプロセスに振り分けられるかは毎回変わるので、条件による差と並び方だけを見てください。PIDは短い値に置き換えました。',
    checked: '2026年12月22日',
  },
  {
    id: '51',
    nav: '起動方法とメモリ',
    part: waitingPart,
    title: 'Pumaの起動方法とメモリ使用量を比較する',
    intro:
      'マスタープロセスがアプリを読み込んでからforkする場合と、ワーカーがそれぞれ読み込む場合を比較します。読み込む回数、メモリ使用量、接続とスレッド、ユーザーごとの値がどう変わるかを、実際のPumaで調べます。',
    sections: ['forkとプリロード', 'メモリの共有とGC', '接続の引き継ぎ', 'スレッド間の共有とExecutor'],
    terms: [
      'fork preload_app! eager_load eager loading プリロード 事前読み込み マスタープロセス 親プロセス 起動 複製 on_worker_boot 初回だけ遅い',
      'メモリ メモリー メモリ使用量 RSS PSS smaps_rollup コピーオンライト CoW GC ガベージコレクション メモリ不足 OOM',
      'before_fork before_worker_boot before_worker_shutdown フック 接続 ソケット スレッド 警告 Detected Thread',
      'スレッドセーフ クラス変数 Thread.current CurrentAttributes Current Executor wrap 別の人の名前',
    ],
    sources: [
      ['forkシステムコール', 'https://man7.org/linux/man-pages/man2/fork.2.html'],
      ['smaps_rollup の項目', 'https://docs.kernel.org/filesystems/proc.html'],
      [
        'Pumaのフック before_worker_boot',
        'https://puma.io/puma/Puma/DSL.html#before_worker_boot-instance_method',
      ],
      ['プリロードの設定 preload_app!', 'https://puma.io/puma/Puma/DSL.html#preload_app!-instance_method'],
      ['RubyのGC', 'https://docs.ruby-lang.org/en/3.4/GC.html'],
      ['CurrentAttributes', api + 'ActiveSupport/CurrentAttributes.html'],
      [
        'スレッドとExecutor（Railsガイド）',
        'https://guides.rubyonrails.org/v8.1/threading_and_code_execution.html#executor',
      ],
      [
        'fork後にコネクションを作り直す処理（Rails）',
        'https://github.com/rails/rails/blob/v8.1.2/activerecord/lib/active_record/connection_adapters/pool_config.rb',
      ],
    ],
    review: ['28/2', '28/3', '43/0', '50/0', '50/1', '50/2'],
    environment:
      'Puma 7.2.0、Rails 8.1.2、Ruby 3.4.8で、クラスを1つと住所の一覧を持つ小さなアプリを動かした結果です。メモリ使用量は1回の測定で、マスタープロセスと2つのワーカーの値を1MB単位に丸めました。在庫サーバーは、届いた順にレスポンスを返す小さなプログラムです。別の品のレスポンスを受け取る件数は毎回変わります。Active RecordのDBコネクションとRedisのコネクションがforkの後に作り直されることは、それぞれのソースコードで確認しました。',
    checked: '2026年12月22日',
  },
  {
    id: '52',
    nav: 'コネクション待ち',
    part: waitingPart,
    title: 'DBコネクション待ちの原因を調べる',
    intro:
      'Pumaのスレッドは足りているのに、申し込みが遅くなり、500エラーも発生しました。コネクションを占有する時間と上限を変えながら、コネクションの不足、遅いSQL、ロック待ちをログの数値から見分けます。',
    sections: [
      'コネクションプール',
      '上限とタイムアウト',
      '遅いSQLとの見分け方',
      'Webとジョブのコネクション数',
    ],
    terms: [
      'コネクションプール 接続プール DB接続 connection pool max_connections pool database.yml with_connection lease_connection トランザクション 外部API',
      'ConnectionTimeoutError could not obtain a connection from the pool checkout_timeout タイムアウト pool.stat busy idle waiting 返却 返し忘れ リーク RAILS_MAX_THREADS',
      'Completed ActiveRecord ミリ秒 遅いSQL LOCK WAIT innodb_trx SHOW FULL PROCESSLIST 原因 切り分け',
      'Too many connections ConnectionNotEstablished 上限 Sidekiq concurrency 台数 Max_used_connections RDS',
    ],
    sources: [
      ['コネクションプール（Rails API）', api + 'ActiveRecord/ConnectionAdapters/ConnectionPool.html'],
      [
        'lease_connection と with_connection',
        api + 'ActiveRecord/ConnectionHandling.html#method-i-with_connection',
      ],
      [
        'コネクションプールの設定（Railsガイド）',
        'https://guides.rubyonrails.org/v8.1/configuring.html#database-pooling',
      ],
      [
        'pool から max_connections への変更（Rails 8.1の変更点）',
        'https://github.com/rails/rails/blob/v8.1.2/activerecord/CHANGELOG.md',
      ],
      ['MySQLのコネクションの上限', 'https://dev.mysql.com/doc/refman/8.4/en/too-many-connections.html'],
      [
        'ロック待ちのトランザクションを調べる innodb_trx（MySQL）',
        'https://dev.mysql.com/doc/refman/8.4/en/information-schema-innodb-trx-table.html',
      ],
      [
        'RDSのコネクションの上限',
        aws + 'AmazonRDS/latest/UserGuide/CHAP_Limits.html#RDS_Limits.MaxConnections',
      ],
      ['Sidekiqの concurrency の設定', 'https://github.com/sidekiq/sidekiq/wiki/Advanced-Options'],
    ],
    review: ['30/4', '36/2', '43/0', '50/1', '51/3'],
    environment:
      'Puma 7.2.0、Rails 8.1.2、MySQL 8.4、Ruby 3.4.8で、予約を保存する小さなアプリを動かした結果です。時間は1回の測定で、ミリ秒に丸めました。会員サービスのレスポンスを待つ代わりに0.6秒止め、時間のかかる集計の代わりに SLEEP を使いました。コネクションの数の見積もりは、計算だけのシミュレーションです。',
    checked: '2026年12月22日',
  },
  {
    id: '53',
    nav: 'Pumaの状態確認',
    part: waitingPart,
    title: 'pumactlでPumaの状態を確認する',
    intro:
      'プロセスは動いているのに、画面が開かないことがあります。ps、ss、pumactl、curlの結果を照らし合わせ、リクエストがPumaのどこで止まっているかを調べます。',
    sections: [
      '起動オプションとstateファイル',
      'コントロールサーバー',
      'ワーカーごとの空き',
      '応答しない原因',
    ],
    terms: [
      'ps 起動オプション 起動引数 ExecStart tag state_path state_permission puma.state stateファイル 状態ファイル 権限 トークン 600',
      'pumactl status stats コントロールサーバー コントロールURL activate_control_app control_url wrong auth token not available via pid only jq',
      'backlog pool_capacity busy_threads max_threads last_checkin worker_check_interval 空き 待ち件数',
      '応答しない タイムアウト 時間切れ curl 28 curl 7 Recv-Q LISTEN booted ワーカーが起動しない worker_timeout systemctl is-active',
    ],
    sources: [
      [
        'コントロールサーバーの設定 activate_control_app',
        'https://puma.io/puma/Puma/DSL.html#activate_control_app-instance_method',
      ],
      [
        'stateファイルの権限 state_permission',
        'https://puma.io/puma/Puma/DSL.html#state_permission-instance_method',
      ],
      [
        'ワーカーのタイムアウト worker_timeout',
        'https://puma.io/puma/Puma/DSL.html#worker_timeout-instance_method',
      ],
      ['stats の項目（Puma）', 'https://github.com/puma/puma/blob/v7.2.0/docs/stats.md'],
      ['pumactl のソースコード', 'https://github.com/puma/puma/blob/v7.2.0/lib/puma/control_cli.rb'],
      ['ss コマンド', 'https://man7.org/linux/man-pages/man8/ss.8.html'],
      ['listenシステムコールとaccept待ちのキュー', 'https://man7.org/linux/man-pages/man2/listen.2.html'],
      ['systemctl コマンド', 'https://man7.org/linux/man-pages/man1/systemctl.1.html'],
      ['curl の終了ステータス', 'https://curl.se/docs/manpage.html#EXIT'],
    ],
    review: ['20/1', '21/1', '49/2', '50/1', '52/2'],
    environment:
      'Puma 7.2.0、Ruby 3.4.8で、文字列を返すだけの小さなアプリを動かした結果です。ターミナルの出力は、ユーザー名、日付、PIDを教材用の値に置き換え、トークンを非表示にしました。集計用のユーザー report の結果は、そのユーザーに許可された権限だけをファイルに残し、管理者の特権を外したプロセスで再現しました。systemctl の出力だけは教材用に作成しました。リクエストがどのワーカーに振り分けられるかは毎回変わります。「ワーカーごとの空き」の節の結果は、本文で説明する振り分けになった回の記録です。「応答しない原因」の節のサンプル2は、設定に preload_app! false を追加して起動しました。',
    checked: '2026年12月22日',
  },
]
export const waitingTerms: Term[] = [
  [
    'ロードバランサー',
    'ブラウザなどからのリクエストを受け付け、複数のサーバーに振り分ける仕組みです。',
    '47/0',
  ],
  ['セキュリティグループ', 'AWSで、サーバーへの接続を許可する接続元とポートを指定する機能です。', '47/1'],
  ['IAM', 'AWSで、誰がどの対象にどの操作を実行できるかを管理するサービスです。', '47/2'],
  ['最小権限', '業務に必要な操作と対象だけを許可する考え方です。', '47/2'],
  ['location', 'Nginxで、パスごとに処理を指定する設定です。', '48/0'],
  ['バッファリング', '送る側と受け取る側の速さが違うときに、データを一時的にためておくことです。', '49/0'],
  [
    '502と504',
    'リクエストを転送するプロキシが返すステータスコードです。502は接続の失敗や不正なレスポンス、504はタイムアウトを表します。',
    '49/3',
  ],
  ['ワーカー', 'Pumaのマスタープロセスが作り、ユーザーのリクエストを処理する子プロセスです。', '50/0'],
  [
    'スレッド',
    '1つのプロセスの中でコードを実行する単位です。同じプロセスのスレッドはメモリを共有します。',
    '50/1',
  ],
  ['GVL', 'Rubyのコードを同時に実行できるスレッドを、1つのプロセスにつき1つに制限する仕組みです。', '50/2'],
  ['fork', '実行中のプロセスを複製して、子プロセスを作るOSの機能です。', '51/0'],
  [
    'コピーオンライト',
    'forkした後もメモリを共有しておき、書き込みがあった部分だけをコピーする仕組みです。',
    '51/1',
  ],
  [
    'GC',
    '使われなくなったオブジェクトを自動で見つけ、そのメモリを再利用できるようにする仕組みです。',
    '51/1',
  ],
  [
    'Executor',
    'リクエストやジョブの処理をラップし、その前後に決まったコードを実行するRailsの仕組みです。',
    '51/3',
  ],
  [
    'コネクションプール',
    '作ったDBコネクションを保持しておき、必要なスレッドに貸し出す仕組みです。プロセスごとに1つあります。',
    '52/0',
  ],
  ['pumactl', '稼働中のPumaの状態を取得し、停止や再起動を指示するコマンドです。', '53/0'],
  ['backlog', 'Pumaのワーカーが受け付けた後、スレッドの空きを待っているリクエストの数です。', '53/2'],
]
