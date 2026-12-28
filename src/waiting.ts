import type { LessonInfo, Term } from './lesson'

export const waitingPart = 'リクエストがどこで待つかを調べる'
const nginx = 'https://nginx.org/en/docs/'
const aws = 'https://docs.aws.amazon.com/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const waiting: LessonInfo[] = [
  {
    id: '61',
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
      '本番環境 構成図 ロードバランサー ALB app01 app02 DNS TLS 振り分け 冗長化 ヘルスチェック AWS EC2 RDS ElastiCache Route 53 エイリアスレコード',
      'セキュリティグループ パブリックサブネット プライベートサブネット VPC NATゲートウェイ 3306 公開 非公開 Connection refused timed out タイムアウト ファイアウォール 踏み台サーバー',
      'IAM ポリシー ステートメント ロール 最小権限 S3 バケット AccessDenied Effect Action Resource Deny',
      'リクエストID X-Request-Id request_id X-Amzn-Trace-Id query_log_tags SQLのコメント ログ 相関 スロークエリログ',
      'curl -w time_connect time_appconnect time_starttransfer time_total TLSハンドシェイク レスポンスタイム 応答時間 遅い 計測 TTFB',
    ],
    sources: [
      [
        'ALBのヘルスチェック',
        aws + 'elasticloadbalancing/latest/application/target-group-health-checks.html',
      ],
      [
        'Route 53のエイリアスレコード',
        aws + 'Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html',
      ],
      ['ACMによる証明書の自動更新', aws + 'acm/latest/userguide/managed-renewal.html'],
      ['セキュリティグループ', aws + 'vpc/latest/userguide/vpc-security-groups.html'],
      ['サブネットの種類', aws + 'vpc/latest/userguide/configure-subnets.html#subnet-types'],
      ['NATゲートウェイ', aws + 'vpc/latest/userguide/vpc-nat-gateway.html'],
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
    review: ['20/2', '22/2', '24/2', '24/3', '31/1', '56/2'],
    environment:
      'AWSの構成、セキュリティグループ、IAMの結果はシミュレーションです。ロードバランサーのアクセスログは、ALBの公式の項目から時刻などを省いたサンプルです。Nginx、Rails、MySQLのログは、Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2、MySQL 8.4で実行した記録で、リクエストIDを短い値に置き換えました。リクエストが重なるように、募集ページの処理を0.3秒待たせています。MySQLのスロークエリログは、記録する実行時間の基準を0秒にしました。curlの時間は、ローカルのマシンで3回測ったうちの最も短い1回です。離れた場所からの通信を再現するために、片道20ミリ秒の遅延を加えました。TCPの接続だけは、この遅延の影響を受けません。サイズの大きい名簿は、受信の速さを毎秒約1.2MBに制限して測りました。',
  },
  {
    id: '62',
    nav: 'リバースプロキシ',
    part: waitingPart,
    title: 'Nginxをリバースプロキシとして設定する',
    intro:
      '写真だけが404になる、APIのパスが変わる、完了画面が http:// で開く。Nginxの設定が原因の不具合を1つずつ再現し、どの設定が使われ、Railsに何が届くかを確認します。',
    sections: ['serverとlocation', 'upstreamとproxy_pass', '転送するヘッダー', 'チェックとリロード'],
    terms: [
      'location 正規表現 前方一致 ^~ = server_name default_server 優先順位 404 try_files ヘルスチェック /up',
      'リバースプロキシ upstream proxy_pass 末尾のスラッシュ 転送先 max_fails fail_timeout proxy_next_upstream upstream_status 再送 no live upstreams while connecting to upstream connect() failed (111: Connection refused) 502 全台停止',
      'X-Forwarded-For X-Forwarded-Proto Host real_ip set_real_ip_from remote_ip 偽装 ヘッダー http https リダイレクト force_ssl assume_ssl ssl_options 301 リダイレクトが繰り返し行われました config.hosts host_authorization 403 ERR_TOO_MANY_REDIRECTS リダイレクトの繰り返し Blocked hosts',
      'nginx -t nginx -T nginx -s reload リロード 再読み込み 構文チェック 検査 ワーカー host not found in upstream 502',
    ],
    sources: [
      ['Nginxが server を選ぶ順番', nginx + 'http/request_processing.html'],
      ['Nginxが location を選ぶ順番', nginx + 'http/ngx_http_core_module.html#location'],
      ['ファイルを順番に探す try_files', nginx + 'http/ngx_http_core_module.html#try_files'],
      ['proxy_pass とパスの置き換え', nginx + 'http/ngx_http_proxy_module.html#proxy_pass'],
      [
        '別の転送先に再送する条件 proxy_next_upstream',
        nginx + 'http/ngx_http_proxy_module.html#proxy_next_upstream',
      ],
      ['upstream の server の設定', nginx + 'http/ngx_http_upstream_module.html#server'],
      [
        'ALBのヘルスチェックに入る Host ヘッダー',
        aws + 'elasticloadbalancing/latest/application/load-balancer-troubleshooting.html',
      ],
      ['転送するヘッダーの設定 proxy_set_header', nginx + 'http/ngx_http_proxy_module.html#proxy_set_header'],
      ['接続元のIPアドレスを置き換える set_real_ip_from', nginx + 'http/ngx_http_realip_module.html'],
      [
        'ALBが付ける X-Forwarded ヘッダー',
        aws + 'elasticloadbalancing/latest/application/x-forwarded-headers.html',
      ],
      ['Railsが接続元を判定する RemoteIp', api + 'ActionDispatch/RemoteIp.html'],
      ['HTTPSへのリダイレクト ActionDispatch::SSL', api + 'ActionDispatch/SSL.html'],
      ['Nginxのリロードと停止', nginx + 'control.html'],
      ['nginx コマンドのオプション', nginx + 'switches.html'],
    ],
    review: ['3/1', '24/0', '24/1', '24/3', '49/2', '61/1'],
    environment:
      'Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2を動かした結果です。ロードバランサーの代わりに、同じヘッダーを付ける server の設定を、同じNginxに追加しました。選ばれた location が分かるように、レスポンスにヘッダーを追加しています。設定に書いた公開ファイルのディレクトリは本番環境のパスに、PIDと時刻は教材用の値に置き換えました。location の判定の説明は公式の仕様から組み立て、実行結果と一致することをテストで確認しています。',
  },
  {
    id: '63',
    nav: 'エラーの発生元',
    part: waitingPart,
    title: 'レスポンスの遅れとエラーの発生元を調べる',
    intro:
      '写真をダウンロードする人がいると募集ページまで遅くなり、名簿をアップロードすると413、申し込むと504が返りました。NginxとPumaの間で発生する遅れとエラーを再現し、どのログを見れば発生元が分かるかを調べます。',
    sections: [
      'バッファリング',
      'サイズと時間の上限',
      '接続エラーとタイムアウト',
      '502と504の発生元',
      '接続の再利用と上限',
    ],
    terms: [
      'バッファリング proxy_buffering proxy_request_buffering X-Accel-Buffering 遅い回線 ダウンロード アップロード 一時ファイル X-Accel-Redirect internal ファイルの送信 会員だけのファイル 期限付きURL',
      '413 Request Entity Too Large client_max_body_size 403 Forbidden AWS WAF マネージドルール AWSManagedRulesCommonRuleSet SizeRestrictions_BODY CrossSiteScripting_BODY actions_executed 誤検知 アップロード タイムアウト proxy_read_timeout proxy_connect_timeout idle timeout 60秒 direct_upload ダイレクトアップロード S3 CORS client intended to send too large body',
      '504 502 499 Connection refused timed out upstream prematurely closed 二重予約 再送 Broken pipe EPIPE',
      '502 Bad Gateway 504 Gateway Timeout elb_status_code target_status_code upstream_status error.log 原因 切り分け UNIXドメインソケット Unixソケット ソケットファイル puma.sock unix: bind No such file or directory Connection refused Permission denied Resource temporarily unavailable ss -lx',
      'keep-alive キープアライブ keepalive_timeout persistent_timeout idle timeout ときどき 502 worker_connections are not enough worker_rlimit_nofile LimitNOFILE Too many open files ファイルディスクリプター 接続数 HTTP/2 http2 TIME_WAIT EADDRNOTAVAIL Cannot assign requested address エフェメラルポート ip_local_port_range ポート番号 枯渇 ss -s',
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
      ['外部からのリクエストに404を返す internal と X-Accel-Redirect', nginx + 'http/ngx_http_core_module.html#internal'],
      [
        'ブラウザからストレージへの直接アップロード（Active Storage）',
        'https://guides.rubyonrails.org/active_storage_overview.html#direct-uploads',
      ],
      [
        'リクエストの本文のサイズの上限 client_max_body_size',
        nginx + 'http/ngx_http_core_module.html#client_max_body_size',
      ],
      ['AWS WAFのSizeRestrictions_BODY', aws + 'waf/latest/developerguide/aws-managed-rule-groups-baseline.html'],
      ['AWS WAFのラベルとCount', aws + 'waf/latest/developerguide/waf-labels.html'],
      ['AWS WAFのサンプル', aws + 'waf/latest/developerguide/web-acl-testing-view-sample.html'],
      ['WAFが遮断したリクエストの記録（ALBのアクセスログ）', aws + 'elasticloadbalancing/latest/application/load-balancer-access-logs.html'],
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
      [
        '使っていない接続を閉じるまでの時間 keepalive_timeout',
        nginx + 'http/ngx_http_core_module.html#keepalive_timeout',
      ],
      ['転送先に書けるアドレスとソケットのファイル', nginx + 'http/ngx_http_upstream_module.html#server'],
      ['Pumaが待ち受ける場所の指定 bind', 'https://puma.io/puma/Puma/DSL.html#bind-instance_method'],
      ['UNIXドメインソケット', 'https://man7.org/linux/man-pages/man7/unix.7.html'],
      ['転送先との接続の再利用 keepalive', nginx + 'http/ngx_http_upstream_module.html#keepalive'],
      [
        'ALBのidle timeoutと、サーバー側のタイムアウトの関係',
        aws +
          'elasticloadbalancing/latest/application/edit-load-balancer-attributes.html#connection-idle-timeout',
      ],
      [
        'Pumaのpersistent_timeout',
        'https://puma.io/puma/Puma/DSL.html#persistent_timeout-instance_method',
      ],
      ['接続の数の上限 worker_connections', nginx + 'ngx_core_module.html#worker_connections'],
      ['開けるファイルの数の上限 worker_rlimit_nofile', nginx + 'ngx_core_module.html#worker_rlimit_nofile'],
      ['接続元に使うポート番号の範囲 ip_local_port_range', 'https://docs.kernel.org/networking/ip-sysctl.html'],
      ['NginxのHTTP/2の設定', nginx + 'http/ngx_http_v2_module.html'],
      [
        'ALBからサーバーへの転送に使うHTTPのバージョン',
        aws +
          'elasticloadbalancing/latest/application/load-balancer-target-groups.html#target-group-protocol-version',
      ],
      ['502の意味（RFC 9110）', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-502-bad-gateway'],
      ['504の意味（RFC 9110）', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-504-gateway-timeout'],
    ],
    review: ['24/2', '24/3', '27/0', '39/1', '55/0', '61/3'],
    environment:
      'Nginx 1.30.6、Puma 7.2.0、Rails 8.1.2、MySQL 8.4を動かし、1回だけ測定した結果です。Nginxのタイムアウトは1秒に短縮しました。Pumaは、「バッファリング」の節では1スレッドで、「接続エラーとタイムアウト」の節では2ワーカー、各5スレッドで動かしています。時間は環境によって変わるので、条件による差だけを見てください。「502と504の発生元」の節では、ロードバランサーのログとサンプル5を、ALBの公式の項目に合わせて作りました。NginxとRailsのログは「接続エラーとタイムアウト」の節と同じ実行記録で、リクエストIDを短い値に置き換えました。ログのURLに付いている wait、die、pay は、問題を再現するためのパラメータです。ソケットのファイルに接続できないときのエラーログは、2ワーカー、各5スレッドのPumaで1行ずつ記録しました。接続の数の上限に達した行だけは、Puma 6.6.1の1スレッドで、上限を1,024から2に減らして記録しています。「接続の再利用と上限」の節では、同じ接続でリクエストを2件送るRubyのプログラムを、ロードバランサーの代わりに使いました。送る0.05秒前に接続が開いているかを確認し、指定した間隔の0.05秒後に送っています。ALBは動かしていません。このプログラムがレスポンスを受け取れなかった場合にALBが502を返すことは、ALBの公式の資料で確認しました。接続の数はNginxのワーカー1つで測定しました。ポート番号の数は、使える範囲を101個に減らしたコンテナで試しました。',
  },
  {
    id: '64',
    nav: 'Pumaの並行処理',
    part: waitingPart,
    title: 'Pumaがリクエストを並行処理する仕組みを読む',
    intro:
      'Railsの処理は0.3秒なのに、ユーザーは0.9秒待っていました。プロセスとスレッドの数、同時に送る件数、処理の内容を変えながら、リクエストがどこで待っているかを調べます。',
    sections: ['マスタープロセスとワーカー', 'スレッドとキュー', 'GVLとI/O待ち', '接続からレスポンスまで'],
    terms: [
      'Puma workers クラスターモード クラスタモード シングルモード マスタープロセス 親プロセス 子プロセス ワーカー booted PID kill CPU コア WEB_CONCURRENCY ワーカーの数',
      'threads スレッド 待ち行列 キュー 同時 並行 待ち時間 スループット Little 本数',
      'GVL GIL Global VM Lock CPU I/O 入出力 mysql2 計算 並列 Fiber ファイバー Ractor Falcon IsolationError',
      'Reactor queue_requests accept ソケット backlog キュー 待ち行列 urt Completed keep-alive 遅いクライアント X-Request-Start $msec キューで待った時間',
    ],
    sources: [
      ['Pumaのアーキテクチャ', 'https://github.com/puma/puma/blob/v7.2.0/docs/architecture.md'],
      ['スレッドとワーカーの設定（Puma）', 'https://github.com/puma/puma/blob/v7.2.0/README.md'],
      [
        'Reactorを使うかの設定 queue_requests',
        'https://puma.io/puma/Puma/DSL.html#queue_requests-instance_method',
      ],
      ['Nginxの変数 $msec', nginx + 'http/ngx_http_core_module.html#var_msec'],
      [
        '待った時間を監視サービスに送るヘッダー（New Relic）',
        'https://docs.newrelic.com/docs/apm/applications-menu/features/configure-request-queue-reporting/',
      ],
      ['Rubyの Thread クラス', 'https://docs.ruby-lang.org/en/3.4/Thread.html'],
      ['Rubyの Fiber クラス', 'https://docs.ruby-lang.org/en/3.4/Fiber.html'],
      ['Ruby 4.0の Ractor クラス', 'https://docs.ruby-lang.org/en/4.0/Ractor.html'],
      ['Ruby 4.1.0の公開（Ractorの変更）', 'https://www.ruby-lang.org/en/news/2026/12/25/ruby-4-1-0-released/'],
      ['Falcon', 'https://github.com/socketry/falcon'],
      [
        '本番環境のパフォーマンスチューニング（Railsガイド）',
        'https://guides.rubyonrails.org/v8.1/tuning_performance_for_deployment.html',
      ],
      [
        'Pumaのスレッド数のデフォルトの変更（Rails 7.2のリリースノート）',
        'https://guides.rubyonrails.org/v7.2/7_2_release_notes.html#set-a-new-default-for-the-puma-thread-count',
      ],
    ],
    review: ['22/0', '23/2', '55/0', '61/4', '63/0', '63/2'],
    environment:
      'Puma 7.2.0とRuby 3.4.8で、待つだけの処理と計算を続ける処理を実行する小さなアプリを動かした結果です。Railsは使っていません。CPUのコアが4つあるローカルのマシンで測定しました。「GVLとI/O待ち」の節は3回測ったうちの最も短い1回、ほかの節は1回の測定です。リクエストがどのプロセスに振り分けられるかは毎回変わるので、条件による差と並び方だけを見てください。PIDは短い値に置き換えました。Ractorの例外は、Ruby 3.4.8とActive Support 8.1.2で確認しました。Fiberを使うサーバーは動かしていません。',
  },
  {
    id: '65',
    nav: '起動方法とメモリ',
    part: waitingPart,
    title: 'Pumaの起動方法とメモリ使用量を比較する',
    intro:
      'マスタープロセスがアプリを読み込んでからforkする場合と、ワーカーがそれぞれ読み込む場合を比較します。読み込む回数、メモリ使用量、接続とスレッド、ユーザーごとの値がどう変わるかを、実際のPumaで調べます。最後に、メモリが足りなくなったサーバーで起きることも確認しましょう。',
    sections: ['forkとプリロード', 'メモリの共有とGC', '接続の引き継ぎ', 'スレッド間の共有とExecutor', 'メモリ不足とOOM Killer'],
    terms: [
      'fork preload_app! eager_load eager loading プリロード 事前読み込み マスタープロセス 親プロセス 起動 複製 on_worker_boot 初回だけ遅い',
      'メモリ メモリー メモリ使用量 RSS PSS smaps_rollup コピーオンライト CoW GC ガベージコレクション メモリ不足 OOM メモリリーク 断片化 jemalloc libjemalloc2 LD_PRELOAD MALLOC_ARENA_MAX glibc malloc heap_live_slots memory_profiler retained objects 残ったオブジェクト メモリが増え続ける クラスの変数 ヒープダンプ ObjectSpace.dump_all',
      'before_fork before_worker_boot before_worker_shutdown on_worker_shutdown フック 接続 ソケット スレッド 警告 Detected Thread',
      'スレッドセーフ クラス変数 Thread.current CurrentAttributes Current Executor wrap 別の人の名前',
      'OOM Killer Out of memory メモリ不足 強制終了 KILL SIGKILL journalctl -k anon-rss oom-kill OOMPolicy continue stop MemoryMax cgroup コンテナ スワップ puma_worker_killer ワーカーの数 CSV 突然落ちる Cannot allocate ENOMEM',
    ],
    sources: [
      ['forkシステムコール', 'https://man7.org/linux/man-pages/man2/fork.2.html'],
      ['smaps_rollup の項目', 'https://docs.kernel.org/filesystems/proc.html'],
      [
        'Pumaのフック before_worker_boot',
        'https://puma.io/puma/Puma/DSL.html#before_worker_boot-instance_method',
      ],
      ['フックの名前とプリロードの変更（Puma 7.0）', 'https://github.com/puma/puma/blob/v7.2.0/History.md'],
      ['プリロードの設定 preload_app!', 'https://puma.io/puma/Puma/DSL.html#preload_app!-instance_method'],
      ['RubyのGC', 'https://docs.ruby-lang.org/en/3.4/GC.html'],
      [
        'デプロイ環境のパフォーマンスの調整（Railsガイド）',
        'https://guides.rubyonrails.org/v8.1/tuning_performance_for_deployment.html',
      ],
      ['memory_profilerの使い方', 'https://github.com/SamSaffron/memory_profiler'],
      ['ObjectSpace.dump_all', 'https://docs.ruby-lang.org/en/3.4/ObjectSpace.html'],
      ['jemalloc', 'https://github.com/jemalloc/jemalloc'],
      ['OOM Killerがプロセスを選ぶ基準', 'https://man7.org/linux/man-pages/man5/proc_pid_oom_score.5.html'],
      ['OOMPolicy の指定', 'https://man7.org/linux/man-pages/man5/systemd.service.5.html'],
      ['MemoryMax の指定', 'https://man7.org/linux/man-pages/man5/systemd.resource-control.5.html'],
      ['puma_worker_killer', 'https://github.com/zombocom/puma_worker_killer'],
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
    review: ['30/2', '30/3', '55/0', '64/0', '64/1', '64/2'],
    environment:
      'Puma 7.2.0、Rails 8.1.2、Ruby 3.4.8で、クラスを1つと住所の一覧を持つ小さなアプリを動かした結果です。メモリ使用量は1回の測定で、マスタープロセスと2つのワーカーの値を1MB単位に丸めました。在庫サーバーは、届いた順にレスポンスを返す小さなプログラムです。別の品のレスポンスを受け取る件数は毎回変わります。Active RecordのDBコネクションとRedisのコネクションがforkの後に作り直されることは、それぞれのソースコードで確認しました。残ったオブジェクトは、検索の画面だけを持つ小さなアプリで、memory_profiler 1.1.0を使って数えました。メモリの割り当て方の比較は、Ubuntu 24.04のglibc 2.39とjemalloc 5.3.0で3回ずつ測定し、中央の値を使いました。メモリ不足の記録は、Ubuntu 24.04（メモリ2GB、CPU 2つ、スワップなし）の使い捨ての仮想マシンで、Nginx 1.24.0とPumaをsystemdで動かして取りました。リクエストも同じ仮想マシンの中から送っています。30万件の明細はその場で作った値で、1万件ごとに0.2秒待つ処理をデータベースの代わりにしました。強制終了までの時間と、表示に1秒を超えた回数は、記録したPCの混み具合でも変わります。',
  },
  {
    id: '66',
    nav: 'コネクション待ち',
    part: waitingPart,
    title: 'DBコネクション待ちの原因を調べる',
    intro:
      'Pumaのスレッドは足りているのに、申し込みが遅くなり、500エラーも発生しました。コネクションを占有する時間と上限を変えながら、コネクションの不足、遅いSQL、ロック待ちをログの数値から見分けます。MySQLに接続できないときに、ログの文から原因を調べる方法も扱います。',
    sections: [
      'コネクションプール',
      '上限とタイムアウト',
      '遅いSQLとの見分け方',
      'Webとジョブのコネクション数',
      'MySQLとの接続エラー',
    ],
    terms: [
      'コネクションプール 接続プール DB接続 connection pool max_connections pool database.yml with_connection lease_connection トランザクション 外部API',
      'ConnectionTimeoutError could not obtain a connection from the pool checkout_timeout タイムアウト pool.stat busy idle waiting 返却 返し忘れ リーク RAILS_MAX_THREADS Redis.new connection_pool gem ConnectionPool',
      'Completed ActiveRecord ミリ秒 遅いSQL LOCK WAIT innodb_trx SHOW FULL PROCESSLIST 原因 切り分け max_execution_time StatementTimeout AdapterTimeout read_timeout optimizer_hints 実行時間の上限',
      'Too many connections ERROR 1040 ConnectionNotEstablished 接続できない 上限 Sidekiq concurrency 台数 Max_used_connections information_schema.processlist 接続元 CONNECTION_ADMIN DatabaseConnections アラート RDS RDS Proxy ピン留め コネクションの共有',
      'DatabaseConnectionError ConnectionFailed There is an issue connecting with your hostname Can\'t connect to MySQL server on Connection refused Connection timed out Unknown MySQL server host Access denied for user Lost connection to MySQL server during query MySQL server has gone away disconnected by the server because of inactivity connect_timeout wait_timeout connection_retries 接続が切れる 接続できない 再接続 Caused by db:version',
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
      ['Redisの接続とスレッド（redis-rb）', 'https://github.com/redis/redis-rb#connection-pooling-and-thread-safety'],
      ['connection_pool', 'https://github.com/mperham/connection_pool'],
      ['MySQLのコネクションの上限', 'https://dev.mysql.com/doc/refman/8.4/en/too-many-connections.html'],
      ['MySQLとの接続が切れる原因', 'https://dev.mysql.com/doc/refman/8.4/en/gone-away.html'],
      [
        '接続が切れた理由の表示（MySQL 8.0.24の変更点）',
        'https://dev.mysql.com/doc/relnotes/mysql/8.0/en/news-8-0-24.html',
      ],
      [
        'SQLが届かない接続を切るまでの時間 wait_timeout（MySQL）',
        'https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_wait_timeout',
      ],
      [
        '接続を待つ時間のデフォルト（mysql2）',
        'https://github.com/brianmario/mysql2/blob/0.5.7/lib/mysql2/client.rb',
      ],
      [
        '接続し直す処理の追加（Rails 7.1の変更点）',
        'https://github.com/rails/rails/blob/v7.1.0/activerecord/CHANGELOG.md',
      ],
      [
        '検索を接続し直して続ける処理の追加（Rails 7.2の変更点）',
        'https://github.com/rails/rails/blob/v7.2.0/activerecord/CHANGELOG.md',
      ],
      [
        '元の例外をログに出す処理（Rails）',
        'https://github.com/rails/rails/blob/v8.1.2/actionpack/lib/action_dispatch/middleware/debug_exceptions.rb',
      ],
      [
        'ロック待ちのトランザクションを調べる innodb_trx（MySQL）',
        'https://dev.mysql.com/doc/refman/8.4/en/information-schema-innodb-trx-table.html',
      ],
      [
        'SELECTの実行時間の上限 max_execution_time（MySQL）',
        'https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_max_execution_time',
      ],
      [
        'SQLごとの上限 MAX_EXECUTION_TIME（MySQL）',
        'https://dev.mysql.com/doc/refman/8.4/en/optimizer-hints.html#optimizer-hints-execution-time',
      ],
      [
        'RDSのコネクションの上限',
        aws + 'AmazonRDS/latest/UserGuide/CHAP_Limits.html#RDS_Limits.MaxConnections',
      ],
      [
        'RDS for MySQLの管理用ユーザーの権限',
        aws + 'AmazonRDS/latest/UserGuide/Appendix.MySQL.CommonDBATasks.privilege-model.html',
      ],
      ['コネクションの数のメトリクス DatabaseConnections（RDS）', aws + 'AmazonRDS/latest/UserGuide/rds-metrics.html'],
      ['RDS Proxyがコネクションを使い回せない場合', aws + 'AmazonRDS/latest/UserGuide/rds-proxy-pinning.html'],
      ['Sidekiqの concurrency の設定', 'https://github.com/sidekiq/sidekiq/wiki/Advanced-Options'],
    ],
    review: ['32/4', '42/3', '55/0', '64/1', '65/3'],
    environment:
      'Puma 7.2.0、Rails 8.1.2、MySQL 8.4、Ruby 3.4.8で、予約を保存する小さなアプリを動かした結果です。時間は1回の測定で、ミリ秒に丸めました。会員サービスのレスポンスを待つ代わりに0.6秒止め、時間のかかる集計の代わりに SLEEP を使いました。コネクションの数の見積もりは、計算だけのシミュレーションです。接続元ごとの本数は、3台のサーバーの代わりに3つのコンテナから接続して数えました。接続のエラーは、使われていないポートやIPアドレスを指定するか、KILL でコネクションを切って発生させました。ログのポート番号は毎回変わるので、3306に書き換えています。Railsのバージョンごとの結果は、8.1.2、7.2.2.1、7.1.5.1、7.0.8.7で実行して確認しました。Rails 7.1までのログに元の例外が出ないことは、ソースコードで確認しています。',
  },
  {
    id: '67',
    nav: 'Pumaの状態確認',
    part: waitingPart,
    title: 'pumactlでPumaの状態を確認する',
    intro:
      'プロセスは動いているのに、画面が開かないことがあります。ps、ss、pumactl、curlの結果を照らし合わせ、リクエストがPumaのどこで止まっているかを調べます。最後に、外部サービスの遅れがほかの画面に広がらないようにします。',
    sections: [
      '起動オプションとstateファイル',
      'コントロールサーバー',
      'ワーカーごとの空き',
      '応答しない原因',
      '外部サービスの遅れ',
    ],
    terms: [
      'ps 起動オプション 起動引数 ExecStart tag state_path state_permission puma.state stateファイル 状態ファイル 権限 トークン 600',
      'pumactl status stats コントロールサーバー コントロールURL activate_control_app control_url wrong auth token not available via pid only jq',
      'backlog pool_capacity busy_threads max_threads last_checkin worker_check_interval 空き 待ち件数',
      '応答しない タイムアウト 時間切れ curl 28 curl 7 Recv-Q backlog Puma 6 Puma 5 LISTEN booted ワーカーが起動しない worker_timeout systemctl is-active',
      'サーキットブレーカー circuit breaker タイムアウト open_timeout read_timeout max_retries Net::HTTP Net::OpenTimeout Net::ReadTimeout execution expired Faraday::TimeoutError 外部API 外部サービス カスケード障害 連鎖障害 フォールバック 縮退 thread-backtraces バックトレース sigdump Stoplight Semian 天気予報 Rack::Timeout',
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
      [
        'Puma 6.6.1が新しい接続を受け付ける条件',
        'https://github.com/puma/puma/blob/v6.6.1/lib/puma/thread_pool.rb',
      ],
      ['ss コマンド', 'https://man7.org/linux/man-pages/man8/ss.8.html'],
      ['listenシステムコールとaccept待ちのキュー', 'https://man7.org/linux/man-pages/man2/listen.2.html'],
      ['systemctl コマンド', 'https://man7.org/linux/man-pages/man1/systemctl.1.html'],
      ['curl の終了ステータス', 'https://curl.se/docs/manpage.html#EXIT'],
      ['Net::HTTPのタイムアウトとリトライ', 'https://docs.ruby-lang.org/en/3.4/Net/HTTP.html'],
      [
        'サーキットブレーカーのパターン（Microsoft Learn）',
        'https://learn.microsoft.com/ja-jp/azure/architecture/patterns/circuit-breaker',
      ],
      ['Stoplight', 'https://github.com/bolshakov/stoplight'],
      ['sigdump', 'https://github.com/fluent/sigdump'],
      ['rack-timeout を使うときの注意', 'https://github.com/zombocom/rack-timeout/blob/main/doc/risks.md'],
    ],
    review: ['22/1', '23/1', '57/0', '63/2', '64/1', '66/2'],
    environment:
      'Puma 7.2.0、Ruby 3.4.8で、文字列を返すだけの小さなアプリを動かした結果です。ターミナルの出力は、ユーザー名、日付、PIDを教材用の値に置き換え、トークンを非表示にしました。集計用のユーザー report の結果は、そのユーザーに許可された権限だけをファイルに残し、管理者の特権を外したプロセスで再現しました。systemctl の出力だけは教材用に作成しました。リクエストがどのワーカーに振り分けられるかは毎回変わります。「ワーカーごとの空き」の節の結果は、本文で説明する振り分けになった回の記録です。「応答しない原因」の節のサンプル2は、設定に preload_app! false を追加して起動しました。Puma 6との比較には6.6.1を使いました。「外部サービスの遅れ」の節では、8秒後にレスポンスを返す小さなサーバーを天気予報サービスの代わりに使いました。バックトレースは必要な行だけを抜き出し、ファイル名と行番号を本文のコードに合わせました。sigdumpとStoplightは資料で確認し、実行はしていません。',
  },
]
export const waitingTerms: Term[] = [
  [
    'ロードバランサー',
    'ブラウザなどからのリクエストを受け付け、複数のサーバーに振り分ける仕組みです。',
    '61/0',
  ],
  ['EC2', 'AWSで仮想マシンを借り、サーバーとして使うサービスです。', '61/0'],
  ['仮想マシン', '1台のコンピューターの中に作った、別のコンピューターです。それぞれでOSが起動します。', '61/0'],
  ['セキュリティグループ', 'AWSで、サーバーへの接続を許可する接続元とポートを指定する機能です。', '61/1'],
  ['IAM', 'AWSで、誰がどの対象にどの操作を実行できるかを管理するサービスです。', '61/2'],
  ['最小権限', '業務に必要な操作と対象だけを許可する考え方です。', '61/2'],
  ['location', 'Nginxで、パスごとに処理を指定する設定です。', '62/0'],
  ['バッファリング', '送る側と受け取る側の速さが違うときに、データを一時的にためておくことです。', '63/0'],
  ['WAF', 'サーバーに届く前のリクエストを調べ、攻撃の特徴などのルールに一致したものを遮断する仕組みです。AWSでは、AWS WAFをALBやCloudFrontに付けて使います。', '63/1'],
  [
    '502と504',
    'リクエストを転送するプロキシが返すステータスコードです。502は接続の失敗や不正なレスポンス、504はタイムアウトを表します。',
    '63/3',
  ],
  [
    'キープアライブ',
    'レスポンスを返した後も接続を閉じず、同じ接続で次のリクエストを送る仕組みです。',
    '63/4',
  ],
  [
    'ファイルディスクリプタ',
    '開いているファイルや接続ごとに、OSが付ける番号です。1つのプロセスが使える数には上限があります。',
    '63/4',
  ],
  ['TIME_WAIT', 'TCPの接続を先に閉じた側に、しばらく残る状態です。残っている間は同じ接続先に同じポート番号を使えません。', '63/4'],
  ['HTTP/2', '1本の接続で、何件ものリクエストを並行してやり取りできるHTTPのバージョンです。', '63/4'],
  ['ワーカー', 'Pumaのマスタープロセスが作り、ユーザーのリクエストを処理する子プロセスです。キューからジョブを取り出して実行するプロセス（第55章）と、Nginxでリクエストを処理するプロセスも、ワーカーと呼びます。', '64/0'],
  [
    'スレッド',
    '1つのプロセスの中でコードを実行する単位です。同じプロセスのスレッドはメモリを共有します。',
    '64/1',
  ],
  ['GVL', 'Rubyのコードを同時に実行できるスレッドを、1つのプロセスにつき1つに制限する仕組みです。', '64/2'],
  ['Fiber', '1本のスレッドの中で、I/O待ちの間などに処理を切り替えるRubyの仕組みです。', '64/2'],
  ['Ractor', '1つのプロセスの中で、Rubyのコードを同時に実行するための実験的な機能です。', '64/2'],
  ['fork', '実行中のプロセスを複製して、子プロセスを作るOSの機能です。', '65/0'],
  [
    'コピーオンライト',
    'forkした後もメモリを共有しておき、書き込みがあった部分だけをコピーする仕組みです。',
    '65/1',
  ],
  [
    'GC',
    '使われなくなったオブジェクトを自動で見つけ、そのメモリを再利用できるようにする仕組みです。',
    '65/1',
  ],
  ['メモリリーク', '使い終わったオブジェクトをどこかから参照し続け、GCがメモリを再利用できない状態です。', '65/1'],
  ['jemalloc', 'メモリの割り当てと解放を行うCのライブラリです。Linuxの標準のものと置き換えて使います。', '65/1'],
  [
    'Executor',
    'リクエストやジョブの処理をラップし、その前後に決まったコードを実行するRailsの仕組みです。',
    '65/3',
  ],
  [
    'OOM Killer',
    '空きメモリがなくなったときに、Linuxがプロセスを選んで強制終了し、そのメモリを空ける仕組みです。OOMは out of memory の略です。',
    '65/4',
  ],
  ['スワップ', 'メモリに入りきらない内容を、一時的に保存するディスクの領域です。', '65/4'],
  [
    'コネクションプール',
    '作ったDBコネクションを保持しておき、必要なスレッドに貸し出す仕組みです。プロセスごとに、接続先のデータベースの数だけあります。',
    '66/0',
  ],
  ['pumactl', '稼働中のPumaの状態を取得し、停止や再起動を指示するコマンドです。', '67/0'],
  ['backlog', 'Pumaのワーカーが受け付けた後、スレッドの空きを待っているリクエストの数です。', '67/2'],
  [
    'サーキットブレーカー',
    '外部サービスの呼び出しに続けて失敗したら、しばらく呼び出さずに、すぐに失敗として扱う仕組みです。',
    '67/4',
  ],
]
