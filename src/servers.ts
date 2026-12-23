export const serverPart = 'ステージングサーバーに初めてデプロイする'
const man = 'https://man7.org/linux/man-pages/man1/'
const systemd = 'https://man7.org/linux/man-pages/man5/'
const capistrano = 'https://capistranorb.com/documentation/getting-started/'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
const nginx = 'https://nginx.org/en/docs/http/'
const permissions = 'https://man7.org/linux/man-pages/man7/'
export const servers = [
  {
    id: '18',
    nav: 'サーバーのログ調査',
    part: serverPart,
    title: 'サーバーでアプリを探す',
    intro:
      '「動作確認で名簿を開いたら404になりました。調べてもらえますか」と連絡がありました。ローカルのターミナルからステージングサーバーに接続し、リクエストID r72 を手がかりにログを調べます。',
    sections: ['ターミナルとSSH', 'ディレクトリと権限', 'ログの確認', 'パイプでの絞り込み'],
    terms: [
      'Linux SSH ターミナル 端末 シェル プロンプト ホスト名 フィンガープリント 接続先 ログイン hostname whoami pwd exit deploy web01 ステージングサーバー 検証用サーバー',
      '作業ディレクトリ カレントディレクトリ 現在地 cd 絶対パス 相対パス ホームディレクトリ ls ファイル 所有者 グループ 権限 パーミッション cat Permission denied',
      'less q ログ tail -n アプリ staging.log リクエストID request_id Started Completed',
      'パイプ 標準出力 標準入力 標準エラー出力 終了ステータス grep -F 検索 絞り込み 404',
    ],
    sources: [
      ['sshコマンド（OpenSSH）', 'https://man.openbsd.org/ssh.1'],
      ['ホスト名を表示する hostname', man + 'hostname.1.html'],
      ['ユーザー名を表示する whoami', man + 'whoami.1.html'],
      ['作業ディレクトリを表示する pwd', man + 'pwd.1.html'],
      ['ファイルの一覧を表示する ls', man + 'ls.1.html'],
      ['Linuxのファイルの所有者と権限', permissions + 'inode.7.html'],
      ['Linuxがパスを解決するときに調べる権限', permissions + 'path_resolution.7.html'],
      ['ファイルを1画面ずつ表示する less', man + 'less.1.html'],
      ['ファイルの末尾を表示する tail', man + 'tail.1.html'],
      ['一致する行を検索する grep', man + 'grep.1.html'],
      ['Bashのパイプと終了ステータス', man + 'bash.1.html'],
      ['Railsのログとタグ付きログ', 'https://guides.rubyonrails.org/debugging_rails_applications.html'],
      ['RailsのリクエストID', 'https://api.rubyonrails.org/classes/ActionDispatch/RequestId.html'],
    ],
    environment:
      'ローカルのパソコンとステージングサーバーを、仮想Linuxで再現しています。実際のSSH接続は行いません。名簿のステータスコードは、第13章でRails 8.1.2を動かした実行記録と同じです。ログの時刻とリクエストIDは教材用に付けました。',
  },
  {
    id: '19',
    nav: 'Railsの起動環境',
    part: serverPart,
    title: 'Railsが起動する環境を整える',
    intro:
      '「ローカルでは動いたのに、ステージングサーバーでは起動しません」。設定を1つずつ直しながら、どのコマンドまで成功するようになったかを確認します。',
    sections: ['Rubyとgem', '環境変数', 'DBの接続先とテーブル', '原因の切り分けと報告'],
    terms: [
      '依存関係 Bundler Gemfile Gemfile.lock bundle check Ruby バージョン',
      '環境変数 認証情報 秘密情報 パスワード DB_PASSWORD key not found ENV.fetch ENV.key? KeyError',
      'config database.yml DB_NAME database_url RAILS_ENV staging runner db:prepare db/seeds.rb テーブル 初期データ',
      '起動失敗 エラーメッセージ 再現 テーブルがない 接続先 切り分け 報告',
    ],
    sources: [
      ['BundlerでRubyのバージョンを指定する', 'https://guides.rubygems.org/gemfile_ruby/'],
      [
        'gemがそろっているかを調べる bundle check',
        'https://guides.rubygems.org/command-reference/bundle-check/',
      ],
      ['bundle install と Gemfile.lock', 'https://guides.rubygems.org/command-reference/bundle-install/'],
      ['Rubyで環境変数を参照する ENV', 'https://docs.ruby-lang.org/en/3.4/ENV.html'],
      ['Railsの環境とデータベースの設定', 'https://guides.rubyonrails.org/configuring.html'],
      ['Railsのコマンドと runner', 'https://guides.rubyonrails.org/command_line.html'],
      [
        'Active Recordの接続設定',
        'https://api.rubyonrails.org/v8.1.2/classes/ActiveRecord/ConnectionHandling.html',
      ],
      ['テーブルの作成と初期データの登録', 'https://guides.rubyonrails.org/active_record_migrations.html'],
    ],
    environment:
      'Ruby 3.4.8、Bundler 2.6.9、Rails 8.1.2とMySQL 8.4で実行した結果です。バージョンが違う例にはRuby 3.3.0を使いました。ローカルとサーバーを比較する表の設定は教材用です。',
  },
  {
    id: '20',
    nav: 'Pumaの起動と停止',
    part: serverPart,
    title: 'Pumaで1件のリクエストを処理する',
    intro:
      'ステージングサーバーでPumaを起動し、もう1つのターミナルから募集ページにリクエストを送ります。イベント7の天体観測会が表示されるかを確認します。',
    sections: ['プロセスとPID', 'IPアドレスとポート', 'レスポンスと停止'],
    terms: [
      'プロセス プロセスID PID ps command user ターミナル 端末 フォアグラウンド foreground 起動 bundle exec puma -C config/puma.rb アプリケーションサーバー',
      '待ち受け IPアドレス ポート番号 ソケット 127.0.0.1 ループバック localhost TCP bind workers シングルモード ss -ltnp LISTEN',
      'curl -i connection refused 接続失敗 HTTP ステータスコード レスポンス 200 404 シグナル TERM SIGTERM kill 停止 手動起動',
    ],
    sources: [
      ['bundle exec の動作', 'https://guides.rubygems.org/command-reference/bundle-exec/'],
      ['Pumaの構造', 'https://puma.io/docs/architecture/'],
      ['Pumaが待ち受けるアドレスの指定', 'https://puma.io/docs/binding/'],
      ['Pumaの設定 workers と bind', 'https://puma.io/puma/Puma/DSL.html'],
      ['プロセスを表示する ps', man + 'ps.1.html'],
      ['IPアドレスとポート', permissions + 'ip.7.html'],
      ['ソケットの状態を表示する ss', 'https://man7.org/linux/man-pages/man8/ss.8.html'],
      ['curlのオプション', 'https://curl.se/docs/manpage.html'],
      ['curlの終了ステータス', 'https://everything.curl.dev/cmdline/exitcode.html'],
      ['プロセスにシグナルを送る kill', man + 'kill.1.html'],
      ['Pumaが受け取るシグナル', 'https://puma.io/docs/signals/'],
    ],
    environment:
      'Puma 7.2.0とRails 8.1.2を動かした結果を使い、仮想Linuxで起動と停止を再現しています。PIDは教材用で、ログとレスポンスは抜粋です。外部のサーバーには接続しません。',
  },
  {
    id: '21',
    nav: 'systemdでの管理',
    part: serverPart,
    title: 'Pumaをsystemdで管理する',
    intro:
      '「手動では起動したのに、サービスとして登録したら動きません」。ステージングサーバーの設定とログから、Pumaの起動がどこで失敗したかを調べます。',
    sections: ['ユニットファイル', '起動に失敗した原因', '設定の反映と停止', '異常終了と自動再起動'],
    terms: [
      'systemd サービス ユニットファイル puma.service systemctl cat Unit Service Install User ExecStart enable 自動起動',
      'WorkingDirectory 作業ディレクトリ EnvironmentFile 環境変数 ls -ld status=200/CHDIR ジャーナル journalctl -u -n --no-pager Active failed',
      'sudo daemon-reload NeedDaemonReload systemctl start stop show Type=exec SIGTERM 停止 シグナル',
      'RestartSec=3s Restart=on-failure NRestarts 自動再起動 異常終了 障害 復旧 終了コード 再起動のログ',
    ],
    sources: [
      ['Pumaをsystemdで起動する', 'https://puma.io/docs/deployment/systemd/'],
      ['サービスの設定 Type、ExecStart、Restart', systemd + 'systemd.service.5.html'],
      ['実行環境の設定 WorkingDirectory、EnvironmentFile と終了コード', systemd + 'systemd.exec.5.html'],
      ['停止するときに送るシグナルの設定 KillSignal', systemd + 'systemd.kill.5.html'],
      ['サービスを操作する systemctl', man + 'systemctl.1.html'],
      ['ジャーナルのログを表示する journalctl', man + 'journalctl.1.html'],
      ['ユニットファイルを検査する systemd-analyze', man + 'systemd-analyze.1.html'],
    ],
    environment:
      'systemd 255でユニットファイルの構文と終了コードを確認しました。サービスの起動と停止、ジャーナルは仮想Linuxで再現しています。Pumaのレスポンスは、第20章で実行した結果と同じです。',
  },
  {
    id: '22',
    nav: 'Nginxからの転送',
    part: serverPart,
    title: 'NginxからPumaへリクエストを転送する',
    intro:
      '「主催者が募集ページを開くと502になります」。Nginx経由で開いた結果と、Pumaに直接リクエストを送った結果を比べ、リクエストがどこまで届いたかを調べます。',
    sections: ['名前解決とTCP接続', 'TLSと証明書', '静的ファイルとプロキシ', 'ログで原因を調べる'],
    terms: [
      'URL DNS 名前解決 ホスト名 IPアドレス TCP接続 8443 443 curl エラー6 7 リバースプロキシ',
      'TLS HTTPS サーバー証明書 ホスト名の不一致 検証 SSL --resolve --cacert --noproxy 終了ステータス60 終了コード',
      'Nginx server location listen server_name ssl_certificate root 静的ファイル proxy_pass proxy_set_header Host X-Forwarded-Proto',
      'アクセスログ エラーログ access.log error.log upstream_addr upstream_status 404 502 Bad Gateway Connection refused 切り分け 調査',
    ],
    sources: [
      [
        'DNSでホスト名からIPアドレスを調べる（RFC 1034）',
        'https://datatracker.ietf.org/doc/html/rfc1034#section-5.2.1',
      ],
      [
        'curlで名前解決の結果を指定する --resolve',
        'https://everything.curl.dev/usingcurl/connections/name.html',
      ],
      ['curlの終了ステータス', 'https://everything.curl.dev/cmdline/exitcode.html'],
      ['curlがサーバー証明書を検証する方法', 'https://curl.se/docs/sslcerts.html'],
      ['NginxのHTTPSの設定', nginx + 'configuring_https_servers.html'],
      ['Nginxが server と location を選ぶ順序', nginx + 'request_processing.html'],
      ['ファイルを探すディレクトリを指定する root', nginx + 'ngx_http_core_module.html#root'],
      ['転送先を指定する proxy_pass', nginx + 'ngx_http_proxy_module.html#proxy_pass'],
      ['アクセスログの書式を指定する log_format', nginx + 'ngx_http_log_module.html#log_format'],
      ['転送先と転送の結果をログに出力する変数', nginx + 'ngx_http_upstream_module.html#variables'],
      [
        'HTTPの仕様での502 Bad Gateway（RFC 9110）',
        'https://datatracker.ietf.org/doc/html/rfc9110#section-15.6.3',
      ],
    ],
    environment:
      'nginx 1.30.6、Puma 7.2.0、Rails 8.1.2で実行した結果です。レスポンスとログは抜粋です。名前解決の失敗はシミュレーションです。ブラウザから外部のサーバーには接続しません。',
  },
  {
    id: '23',
    nav: '初めてのデプロイ',
    part: serverPart,
    title: 'Capistranoで初めてデプロイする',
    intro:
      '予約アプリを初めてステージングサーバーにデプロイします。ファイルを配置してから主催者が募集ページを開けるようになるまでの手順を、1段階ずつ確認します。',
    sections: ['デプロイ先とロール', 'ディレクトリ構成', 'DBとCSSの準備', 'currentの切り替えと起動'],
    terms: [
      'デプロイ 配備 Capistrano cap install Gemfile Capfile SSH staging server user roles ロール 役割 app web db タスク',
      'config/deploy.rb deploy:check deploy_to repo_url branch linked_dirs releases shared current REVISION シンボリックリンク Git コミット ディレクトリ構成',
      'bin/rails db:prepare assets:precompile bundle check Propshaft CSS deploy:updated events:prepare フック',
      'deploy:publishing readlink -f 502 Gemfile WorkingDirectory systemd daemon-reload Puma 起動 X-Events-Release Nginx',
    ],
    sources: [
      ['Capistranoのインストール', capistrano + 'installation/'],
      ['プロジェクトにCapistranoを導入する cap install', capistrano + 'preparing-your-application/'],
      ['デプロイ先と共有するファイルの設定', capistrano + 'configuration/'],
      ['サーバーとロールの設定', 'https://capistranorb.com/documentation/advanced-features/properties/'],
      ['デプロイ先のディレクトリ構成', capistrano + 'structure/'],
      ['デプロイのタスクの実行順', capistrano + 'flow/'],
      ['タスクの前後に処理を追加する before と after', capistrano + 'before-after/'],
      [
        'データベースを準備する db:prepare',
        'https://guides.rubyonrails.org/active_record_migrations.html#preparing-the-database',
      ],
      ['Propshaftによるアセットのプリコンパイル', 'https://guides.rubyonrails.org/asset_pipeline.html'],
      ['Pumaをsystemdで起動する設定', 'https://puma.io/docs/deployment/systemd/'],
    ],
    environment:
      'Capistrano 3.20.0を一時ディレクトリで実行した結果です。デプロイ先のパスとバージョン名は教材用です。SSH接続とsystemdの操作は再現です。Railsの準備、Pumaの起動、Nginxのレスポンスは、実際に実行した結果を使っています。',
  },
  {
    id: '24',
    nav: 'デプロイ後の確認',
    part: serverPart,
    title: 'デプロイしたアプリをチームで確認する',
    intro:
      '「申し込んだのに、完了画面が開きません」。予約が保存されたかを調べ、動作確認を続けるか、アプリを前のバージョンに戻すかを決めます。',
    sections: ['稼働中のバージョン', '予約とログの確認', '別のDBへの復元', 'ロールバックの判断'],
    terms: [
      'v1 v2 REVISION X-Events-Release Rails.root config/initializers レスポンスヘッダー 応答 current Puma systemctl restart 再起動 バージョン',
      '申し込み 予約 POST GET 303 500 Location 予約番号2 ログ request_id リクエストID 所要時間 RSpec RECEIPT_LABEL 環境変数 KeyError 再送 完了画面',
      'バックアップ 復元 mysqldump InnoDB --single-transaction mysql events_restore リダイレクト utf8mb4',
      'Capistrano ロールバック 切り戻し deploy:rollback systemctl stop start 互換性 受付停止 判断 報告',
    ],
    sources: [
      [
        'Railsの起動時に実行される initializer',
        'https://guides.rubyonrails.org/configuring.html#using-initializer-files',
      ],
      ['RailsのリクエストID', 'https://api.rubyonrails.org/classes/ActionDispatch/RequestId.html'],
      [
        'HTTPの仕様での303 See Other（RFC 9110）',
        'https://datatracker.ietf.org/doc/html/rfc9110#section-15.4.4',
      ],
      [
        'RSpecの include マッチャー',
        'https://rspec.info/features/3-13/rspec-expectations/built-in-matchers/include/',
      ],
      ['curlで所要時間を取得する time_total', 'https://curl.se/docs/manpage.html#timetotal'],
      ['MySQL 8.4の mysqldump', mysql + 'mysqldump.html'],
      ['SQL形式のバックアップから復元する', mysql + 'reloading-sql-format-dumps.html'],
      ['Capistranoのロールバック', capistrano + 'rollbacks/'],
      ['デプロイとロールバックで実行されるタスク', capistrano + 'flow/'],
    ],
    environment:
      'Capistrano 3.20.0、Rails 8.1.2、Puma 7.2.0、MySQL 8.4で実行した結果です。記録A〜Cは、同じ1件の予約を異なる条件で開いた結果を組み合わせたものです。復元には別のMySQLを使いました。ブラウザから実際のサーバーには接続しません。',
  },
]
export const serverTerms = [
  ['Bundler', 'アプリで使うgemの組み合わせとバージョンを管理するツールです。', '19/0'],
  ['Gemfile.lock', 'Bundlerが選んだgemのバージョンと依存関係などを記録するファイルです。', '19/0'],
  [
    '環境変数',
    'プログラムを起動するときに外から渡す、名前の付いた値です。Rubyでは ENV で参照できます。',
    '19/1',
  ],
  [
    'ステージング環境',
    '本番環境に出す前の変更を、チームで確認するための環境です。この教材ではRailsの環境名を staging にしています。',
    '18/0',
  ],
  [
    'db:prepare',
    'データベースを使える状態にするRailsのコマンドです。テーブルがなければ作成して初期データを登録し、すでにあれば未実行のマイグレーションだけを実行します。',
    '19/2',
  ],
  [
    'シェル',
    '入力したコマンドを解釈して実行するプログラムです。この教材ではBashの書き方を使います。',
    '18/0',
  ],
  [
    'SSH',
    '別のマシンに接続して、コマンドを実行するための仕組みです。接続先の確認とユーザーの認証を行い、通信を暗号化します。',
    '18/0',
  ],
  [
    '作業ディレクトリ',
    'コマンドを実行するときに今いるディレクトリです。相対パスの基準になります。カレントディレクトリとも呼びます。',
    '18/1',
  ],
  [
    'リクエストID',
    '1件のリクエストをほかのリクエストと区別するためのIDです。同じリクエストについて書かれたログを探すときに使います。',
    '18/2',
  ],
  [
    'パイプ',
    '左のコマンドの標準出力を、右のコマンドの標準入力につなぐ仕組みです。縦棒の | で書きます。',
    '18/3',
  ],
  [
    '終了ステータス',
    'コマンドが終了するときに返す番号です。多くのコマンドでは0が成功を表します。grep では、一致する行があれば0、なければ1になります。',
    '18/3',
  ],
  [
    'プロセス',
    '実行中のプログラムの一つひとつです。同じプログラムを複数のプロセスで動かすこともあります。',
    '20/0',
  ],
  [
    'PID',
    '実行中のプロセスを識別する番号です。プロセスが終了した後、同じ番号が別のプロセスに割り当てられることがあります。',
    '20/0',
  ],
  ['IPアドレス', 'ネットワーク上の通信先を指定するための番号です。127.0.0.1 は自分自身を指します。', '2/0'],
  ['TCP', '相手と接続し、データの順序を保って送受信するためのプロトコル（通信のルール）です。', '20/1'],
  [
    'ポート番号',
    '同じIPアドレスの中で、接続先のプログラムを区別するための番号です。第20章では9292番ポートでPumaが待ち受けます。',
    '2/0',
  ],
  [
    'ソケット',
    'プログラムが通信に使うOSの仕組みです。ss を実行すると、接続を待ち受けているソケットを調べられます。',
    '20/1',
  ],
  [
    'systemd',
    'サービスの起動や停止などを管理するLinuxの仕組みです。サーバーの起動時に、設定したサービスを自動で起動できます。',
    '21/0',
  ],
  [
    'ユニット',
    'systemdが管理する対象です。設定はユニットファイルに書きます。サービスのユニットは、名前が .service で終わります。',
    '21/0',
  ],
  [
    'ジャーナル',
    'systemdやサービスのログを記録する仕組みです。journalctl で、サービスや期間を指定して表示できます。',
    '21/1',
  ],
  [
    'daemon-reload',
    'ユニットファイルを読み込み直すようにsystemdに指示する、systemctl のサブコマンドです。実行中のPumaはそのまま動き続けます。',
    '21/2',
  ],
  [
    'リバースプロキシ',
    'ブラウザなどからのリクエストを別のサーバーに転送し、受け取ったレスポンスを返すサーバーです。',
    '22/0',
  ],
  ['名前解決', 'ホスト名から接続先のIPアドレスを調べることです。', '22/0'],
  ['DNS', 'ホスト名に対応するIPアドレスなどを、ネットワーク経由で調べるための仕組みです。', '22/0'],
  ['TLS', '通信相手を確認し、送受信するデータを暗号化する仕組みです。HTTPSでも使われます。', '22/1'],
  [
    'サーバー証明書',
    'サーバーのホスト名や有効期限などが書かれた電子的な証明書です。ブラウザや curl は、この証明書を検証して接続先のサーバーを確認します。',
    '22/1',
  ],
  ['静的ファイル', '画像やCSSのように、サーバーに置いた内容をそのまま返すファイルです。', '22/2'],
  ['proxy_pass', 'Nginxで、リクエストの転送先を指定する設定です。', '22/2'],
  [
    'upstream',
    'Nginxがリクエストを転送する先のサーバーです。第22章では同じサーバーで動くPumaを指します。',
    '22/3',
  ],
  [
    'アクセスログ',
    'どのパスにリクエストがあり、どのステータスコードを返したかなどを記録したログです。',
    '22/3',
  ],
  ['デプロイ', 'アプリをサーバーに置き、利用できる状態にする作業です。', '23/0'],
  ['タスク', 'Capistranoが実行する処理の単位です。deploy:check のように名前を指定して実行します。', '23/0'],
  [
    'シンボリックリンク',
    'ほかのファイルやディレクトリを指す特別なファイルです。リンク先を変えると、同じパスで別の場所を参照できます。',
    '23/1',
  ],
  ['releases', 'Capistranoがデプロイのたびに、新しいバージョンのディレクトリを作る場所です。', '23/1'],
  ['shared', 'アプリを更新しても共有して使うファイルやディレクトリを置く場所です。', '23/1'],
  [
    'current',
    'Capistranoが選んだバージョンのディレクトリを指すシンボリックリンクです。レスポンスを返しているアプリのバージョンは別に調べます。',
    '23/1',
  ],
  [
    'フック',
    '決まった処理の前後に、別の処理を実行する仕組みです。Capistranoではタスクの前後に別のタスクを追加できます。',
    '23/2',
  ],
  [
    'REVISION',
    'デプロイしたコードを識別するためのファイルです。Gitを使う構成ではコミットのハッシュ値が入ります。この教材の例では v1 か v2 が入ります。',
    '23/1',
  ],
  ['バックアップ', '後から取り出せるように、ある時点のデータを別に保存したものです。', '24/2'],
  ['復元', 'バックアップしたデータを読み込み、再び使える状態に戻すことです。', '24/2'],
  [
    'デプロイのロールバック',
    'アプリを前のバージョンに戻す操作です。第24章では予約を残したままアプリだけをv1に戻します。',
    '24/3',
  ],
  ['シグナル', 'プロセスに送る通知です。たとえばTERMシグナルはプロセスに終了を指示します。', '20/2'],
]
