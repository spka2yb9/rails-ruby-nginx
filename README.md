# Railsの実験室

イベントの募集・予約サービスを作りながら、Railsアプリの開発、運用、障害対応、チームでの進め方を学ぶ教材です。既存のRailsアプリを少し修正できるジュニアエンジニアが、シニアエンジニアの仕事を任せられるようになるまでを、全17部104章で扱います。各部の最後には、別の業務を題材にした演習があります。

| 部 | 章 | 扱う内容 |
|---|---|---|
| 第1部　募集ページを初めて開く | 1〜5 | 要件の相談、ルーティング、コントローラー、ビュー、RSpec |
| 第2部　最初の予約を受け付ける | 6〜12 | テーブルとSQL、Active Record、フォーム、バリデーション、編集画面 |
| 第3部　本人と主催者の操作を分ける | 13〜19 | 認証、認可、時刻の扱い、変更履歴、個人情報、コードレビュー、Git |
| 第4部　ステージングサーバーに初めてデプロイする | 20〜26 | Linux、Puma、systemd、Nginx、Capistrano |
| 第5部　Railsが何をしたかを調べる | 27〜32 | デバッグ、メソッド探索、Zeitwerk、Rack、SQLの発行 |
| 第6部　業務のルールをRubyで書く | 33〜36 | Enumerable、値オブジェクト、例外の設計、リファクタリング、RuboCop、型検査 |
| 第7部　定員を超えないようにする | 37〜42 | 集計、インデックス、トランザクション、ロック、デッドロック |
| 第8部　イベントに関連するデータを増やす | 43〜46 | 多対多の関連付け、ポリモーフィック関連、フォームオブジェクト、検索と集計 |
| 第9部　予約の受付方法を増やす | 47〜53 | サービスクラス、CSVのインポート、API、JavaScript、設計の比較、テスト設計、セキュリティ |
| 第10部　メール通知、決済、定期実行を組み込む | 54〜60 | Action Mailer、Sidekiq、アウトボックス、冪等性、Webhook、請求書、定期課金、cron、大きなCSVの出力 |
| 第11部　リクエストがどこで待つかを調べる | 61〜67 | ネットワーク、Nginx、Pumaの内部、コネクションプール |
| 第12部　受付を止めずに本番環境を更新する | 68〜72 | 再起動、段階的なマイグレーション、ローリングデプロイ、ロールバック |
| 第13部　デプロイとサーバーの構成を自動化する | 73〜76 | CI/CD、フィーチャーフラグ、Docker、Terraform |
| 第14部　計測してパフォーマンスとコストを見直す | 77〜84 | SLO、トレース、N+1クエリ、インデックス設計、全文検索、キャッシュ、パーティション、負荷試験 |
| 第15部　障害に対応し、ユーザーに状況を伝える | 85〜90 | 初動、原因の切り分け、復元、不整合の修正、情報漏えい、再発防止 |
| 第16部　サービスの設計を見直す | 91〜97 | リファクタリング、アプリの引き継ぎ、マルチテナント、シングルサインオン、モデルの境界、アップグレード、gemの選定 |
| 第17部　チームの開発をリードする | 98〜104 | 計画、設計レビュー、AIの利用、育成、優先順位、関係者への説明 |

## 起動する

Node.js 24以上とnpmを使います。次のコマンドは、このディレクトリで実行します。

```sh
npm ci
npm run dev
```

[http://localhost:5187/](http://localhost:5187/) を開くと、第1章が表示されます。ポートが使用中の場合は、起動時に表示されたURLを開いてください。

## 読み方

各章には実習と解説があります。実習を動かしてから解説を読み、ページの最後にある「次の節」「次の章」で進みます。解説の中のボタンを押すと、条件を切り替えた実習が画面の上に固定されるので、読んでいる場所から移動せずに結果を確認できます。画面の幅が1900px以上あるときは、実習と解説が左右に並びます。

「/」キーを押すと、全章の本文とコマンドを検索できます。検索画面には、よくある症状と依頼ごとに、読む節を順に並べています。エラーメッセージを貼り付けたときは、すべての語を含む節がなくても、近い節を表示します。用語集では、用語の意味と、その用語を初めて説明した節を確認できます。スキル一覧では、できるようになったことを記録し、その仕事を学ぶ節を開けます。業務のアプリのRailsが8.1より古いときは、「使い方」の一覧で、まだ使えない書き方と代わりの書き方を確認できます。

節の最後には、別の業務での判断を尋ねる問いがあります。選択肢を選ぶと、正解かどうかと理由が表示されます。状況しだいでどちらも選べる問いでは、何で決めるかを説明します。

各部の最後の演習では、テストが通るようにコードを直す、SQLを書く、依頼に返信する、差分をレビューするといった課題に取り組みます。採点はしません。ヒントと解答例はいつでも開けます。

実習には4つの種類があり、右上の札で見分けられます。

- 実行記録: Rails、MySQL、Puma、Nginx、Capistrano、Sidekiqなどを実際に動かした結果です。条件を切り替えると、その条件で実行した記録が表示されます。
- ブラウザで実行: RubyやSQLを編集して、ブラウザの中で実行します。RubyはWebAssembly版のCRuby 3.4.1、SQLはsql.jsのSQLiteです。Rubyを初めて実行するときに、約16.7 MBのファイルを読み込みます。
- シミュレーション: 画面の操作に合わせて、動作を再現したものです。
- 架空の事例: 教材用に作った依頼文、会話、記録です。

何を実際に動かし、何をシミュレーションにしたかは、各章の最後の「参考資料と動作環境」に書いてあります。実習の操作で、実際のサーバー、データベース、PCのプロセスが変わることはありません。演習に書いたコードと文章は、使っているブラウザの中にだけ保存します。

## 進捗と同期

上の帯の「進捗」を押すと、読み終えた節の数と、部と章ごとの進み具合を確認できます。節の終わりまで読むと、読了として記録します。読み直すときは、章ごとに読了の記録を消せます。

進捗はブラウザに保存します。ほかの端末でも続きから読むときは、同じ画面でGitHub Gistに接続してください。

1. 「gist 権限だけを付けたトークンを作成」のリンクを開き、GitHubでトークンを作ります。
2. トークンを貼り付けて、「接続する」を押します。
3. ほかの端末でも、同じGitHubアカウントのトークンで接続します。前に作ったGistを自動で見つけて、進捗を合わせます。

同期するのは、読み終えた節、スキル一覧のチェック、最後に読んだ節の3つです。変更の1秒後、1分ごと、画面に戻ったときに自動で同期します。演習に書いた内容と、節の中で読んでいた位置は送信しません。

- 進捗はシークレットGistに保存します。検索や一覧には表示されませんが、URLを知っている人は誰でも閲覧できます。
- トークンはブラウザのlocalStorageに保存し、GitHubのAPIにだけ送信します。同じオリジンのほかのページからも読み取れるので、`gist` 以外の権限を付けないでください。
- 「接続を解除」を押すと、その端末からトークンを消します。Gistと、ブラウザに保存した進捗は残ります。

第4部と第12部の仮想ターミナルは、別の教材 `linux-learning` のエンジンをライセンスごと [src/linux](src/linux) にコピーしたものです。[ライセンス](src/linux/lifo/LICENSE) と [由来](src/linux/lifo/README.md) も同梱しています。

## ディレクトリ構成

| 場所 | 内容 |
|---|---|
| `src/*.ts` | 章題、節の名前、検索語、出典、用語集。部ごとに1ファイル |
| `src/chapters/` | 各章の本文と実習の画面。`*.info.ts` に章題などを書いた章は、自動で目次に加わる |
| `src/chapters/practice/` | 各部の最後の演習。課題のデータは `*.task.ts` |
| `src/progress.ts`、`src/sync.ts` | 進捗の記録と、GitHub Gistとの同期 |
| `src/labs/` | 実習のデータと計算 |
| `src/components/` | 実習とコード表示の共通部品 |
| `examples/` | 本文に載せるコードと、実行記録を取るスクリプト |
| `tests/` | 単体テスト（Vitest）と、ブラウザの操作テスト（`tests/browser/`） |
| `.yomiyasu-words/` | 本文で使わない語と、代わりに使う用語の一覧 |

## テストとビルド

```sh
npm run check
npm run build
npm run e2e
```

`npm run check` は、検索用のデータを作り直し、型検査、lint、単体テストを実行します。単体テストでは、本文の数値と実行記録の一致、章の参照先、使わない用語が残っていないことも調べます。

`npm run e2e` は、ビルドしたサイトをローカルで起動し、Google Chromeで全章の操作とレイアウトを確認します。画面の幅は1024、1100、1280、1440、1920pxです。起動済みのサイトを確認するときは `LAB_URL=http://127.0.0.1:5187/ npm run e2e`、Chromeの場所を指定するときは環境変数 `CHROME_BIN` を使います。一部だけを確認するときは、次のように検査の名前を指定します。

```sh
LAB_URL=http://127.0.0.1:5187/ node tests/browser.mjs capacity practice
LAB_URL=http://127.0.0.1:5187/ node tests/browser/sweep.mjs 37 38
```

検査の名前には、`tests/browser/` のファイル名のほかに、全部の節を順に開く `walk`、レイアウトを調べる `layout-1`〜`layout-4`、検索と目次を調べる `navigate`、実習の固定を調べる `dock` があります。`sweep.mjs` には章番号を渡します。章のすべての条件を切り替え、画面からはみ出す部品がないかを4つの幅で調べます。

## 公開する

`npm run build` を実行し、`dist/` の中身を静的ファイルとして配信します。ページのURLは `#/章/節` の形なので、サーバー側のリライトの設定は不要です。サブディレクトリに置く場合は、`BASE_PATH=/rails/ npm run build` のようにパスを指定してビルドします。`.wasm` ファイルは `application/wasm` として配信してください。

GitHub Pagesのプロジェクトサイト（`https://<user>.github.io/<repo>/`）に置く場合は、リポジトリの名前を `BASE_PATH` に指定します。

```sh
BASE_PATH=/<repo>/ npm run build
```

`dist/` の中身は `gh-pages` ブランチに置くか、GitHub Actionsからデプロイします。ユーザーサイト（`https://<user>.github.io/`）やカスタムドメインに置く場合は、`BASE_PATH` は不要です。

## 実行記録を取り直す

実行記録を取り直すときだけ、Ruby 3.4.8、Bundler、Docker、Bash、OpenSSL、mysql2のビルド環境を用意します。教材を読むだけなら必要ありません。

```sh
cd examples
bundle install
bash record.sh          # 第3〜11・40章
bash record.sh members  # 第13〜18章
```

`record.sh` は、使い捨てのMySQL 8.4のコンテナを起動し、テストやスクリプトがすべて成功したときだけJSONを更新します。終了時にコンテナは削除されます。引数には次の名前を指定します。

| 部 | 引数と章 |
|---|---|
| 第1〜3部 | 引数なし（3〜11、40）、`boot`（2）、`first_commands`（5〜7）、`event_editor`（12）、`members`（13〜18）、`existing_auth` と `club_site`（13）、`member_tables`（13、16。マイグレーションの確認だけで、記録は作らない）、`roster_policy`（14）、`clock_zones`（15）、`note_encryption` と `personal_data` と `devise_email`（17）、`review_history`（18）、`merge`（19） |
| 第4部 | `server`（21・22）、`proxy`（21・22・24）、`certificate_renewal`（24）、`release`（25・26）、`repo_access`（25） |
| 第5部 | `investigation`（27・28）、`methods`（29）、`request`（31）、`drawing`（32） |
| 第6部 | `roster_count`（33）、`period`（34）、`outcomes`（35）、`fee` と `unit_prices`（36） |
| 第7部 | `seats`（37）、`duplicates`（38）、`commit` と `paper_trail`（39）、`locking`（41）、`deadlock` と `gap_locks`（42） |
| 第8部 | `guide_assignments`（43）、`id_limit`（43、83）、`event_kinds`（44）、`event_forms`（45）、`event_search`（46） |
| 第9部 | `intake`（47）、`roster_import` と `large_csv`（48）、`public_api` と `api_schema` と `graph_api`（49）、`page_script`（50）、`designs`（51）、`flaky` と `test_runs` と `slow_specs` と `system_spec` と `accessibility`（52）、`security_check` と `slow_regexp` と `secret_scan` と `signup_bots`（53） |
| 第10部 | `confirmation_mail` と `mail_auth` と `mail_stops` と `email_change`（54）、`confirmation_job` と `sidekiq_web` と `job_backlog`（55）、`outbox` と `job_store`（56）、`idempotency`（57）、`payment` と `invoices` と `invoice_pdf` と `monthly_fee`（58）、`rake_tasks` と `cron_env` と `reminders` と `missed_run` と `recurring` と `scheduled_jobs`（59）、`booking_export`（60） |
| 第11部 | `route`（61）、`forward`（62）、`gateway` と `ports` と `reuse` と `unix_socket`（63、67）、`threads` と `queue_time`（64）、`preload` と `allocator` と `retained_objects` と `low_memory`（65）、`pool` と `query_limit` と `connection_limit` と `connection_errors`（66）、`status` と `weather`（67） |
| 第12部 | `cutover` と `release_dirs` と `job_stop` と `deploy_gems`（69）、`columns` と `stuck_ddl`（70）、`fleet`（71）、`aftermath`（72） |
| 第13部 | `pipeline`（73）、`feature_flag`（74）、`container`（75）、`infra` と `server_access` と `server_secrets`（76） |
| 第14部 | `goals` と `structured_log`（77）、`spans` と `page_speed`（78）、`associations`（79）、`indexes` と `unused_index` と `bulk_write` と `statement_digest` と `plan_change`（80）、`event_words` と `event_spelling` と `event_index` と `event_growth`（81）、`stale_seats` と `shared_form` と `cdn_assets` と `fragment_cache` と `cache_store` と `redis_memory` と `redis_move`（82）、`primary_keys` と `read_replica` と `partitions` と `table_swap` と `emoji_name` と `shards`（83）、`load` と `quiet_log` と `crawlers`（84）、`order_indexes`（演習） |
| 第15部 | `alb_log`（85）、`full_disk` と `log_rotation` と `server_load` と `same_error` と `old_server`（86）、`restore_point`（87）、`repair_records`（88）、`leak_check` と `dual_password` と `security_sheet`（89）、`prevention` と `error_report` と `failover`（90） |
| 第16部 | `event_report` と `takeover`（91）、`tenants` と `legacy_import` と `old_passwords` と `old_urls` と `closed_staging`（92）、`club_login`（93）、`reservation_split`（94）、`boundaries`（95）、`upgrade` と `gem_override` と `gem_update` と `ruby_version_audit` と `server_update` と `mysql_upgrade`（96）、`gem_facts` と `calendar_file` と `gem_removal` と `gem_release` と `inquiry_summary`（97） |
| 第17部 | `spike`（98）、`design_review` と `large_change`（99）、`ai_change`（100）、`onboarding`（101）、`waitlist`（102）、`three_domains`（104） |

第30章は `bundle exec rspec runtime/loading_spec.rb` で取り直します。第23章のユニットファイルは `systemd-analyze verify "$PWD/puma.service"` で構文を確認できます。

- `booking_app`、`measure_app`、`notices`、`rollout`、`virtual_machine`、`waiting_tools` には、複数の記録が一緒に使うアプリやスクリプトを入れています。単独では実行しません。`views` には、本文に表示するビューがあります。
- 8443番や9292番などのポートを使う記録があります。ほかのプロセスが使っているときは、番号を表示して終了し、JSONは更新しません。
- `forward`、`threads`、`preload`、`status` と第12部の記録は、Linuxの `unshare` コマンドで専用のネットワークを作って実行します。
- `proxy` と `release` にはTLSに対応したNginxも必要です。場所は環境変数 `NGINX_BIN` で指定できます。
- 第10〜17部には、RedisやNginxのDockerイメージを使う記録があります。
- `upgrade` は、Rubyのアップグレードの前後を比べるために、rbenvでインストールしたRuby 3.3.0も使います。
- `Gemfile` があるディレクトリの記録には、教材のほかの記録で使わないgemが必要です。`BUNDLE_GEMFILE=api_schema/Gemfile bundle install` のように、先にインストールします。`mail_auth` では、そのディレクトリで `npm install` を実行します。
- `low_memory`、`server_load`、`server_update`、`server_access`、`server_secrets`、`deploy_gems` は、メモリ2GBの仮想マシンをDockerとKVMで起動します。Ubuntu 24.04のクラウドイメージをダウンロードし、場所を環境変数 `LAB_IMAGE` で指定します。`server_update` では、更新が残っている2026年10月17日のサーバー用のイメージを使います。URLは `record.sh` に書いてあります。
- `old_urls` と `shared_form` ではGoogle Chromeを使います。`cdn_assets` は、NginxのコンテナとGoogle Chromeを使い、`node cdn_assets/record.mjs` で直接実行します。
- `page_speed` では、Google Chromeと、画像を縮小するDockerイメージを使います。イメージは初回に自動で作ります。
- `system_spec` と、同じアプリを使う `accessibility` ではGoogle Chromeを使います。同じバージョンのChromeDriverは、`selenium-webdriver` が自動でダウンロードします。
- `container` は、Dockerイメージをビルドして動かします。`infra` には `terraform`、`aws`、`jq` のコマンドが必要です。AWSには接続せず、APIの代わりをするMotoをDockerで起動します。`server_secrets` も `aws` のコマンドとMotoを使い、`bash server_secrets/record.sh` で直接実行します。
- `takeover` と `connection_limit` は、MySQLのコンテナを自分で起動します。`bash takeover/record.sh` のように直接実行します。`security_sheet` も、Motoを自分で起動するので直接実行します。
- `repo_access` は、2つのコンテナでSSHのサーバーを動かします。`closed_staging` と `crawlers` はNginxだけを使います。どれも `bash repo_access/record.sh` のように直接実行します。
- `ruby_version_audit` は、バージョンの違うRubyのDockerイメージを3つ使います。`bash ruby_version_audit/record.sh` のように直接実行します。
- `gem_update` や `slow_regexp` のようにMySQLを使わない記録は、`bash gem_update/record.sh` のように直接実行できます。必要なものと実行方法は、各ディレクトリの `record.sh` の先頭に書いてあります。`gem_update` の結果は、rubygems.orgに公開されているバージョンによって変わります。
- `allocator` にはjemallocのライブラリが必要です。場所は環境変数 `JEMALLOC` で指定できます。
- 所要時間を扱う章（63、64、66、71、78、84など）は、取り直すと数値が変わります。本文の数値と一致するかを単体テストが調べるので、合わない箇所は本文を直します。
- ログイン用の値、トークン、証明書は記録のたびに生成し、JSONには保存しません。

## 仕様上の注意

- 登場する団体、参加者、メールアドレス、決済サービスは架空のものです。
- 実行記録の日付は、物語に合わせて2027年にしています。
