# Railsの実験室

イベントの募集・予約サービスを作りながら、Railsアプリの開発、運用、障害対応、チームでの進め方を学ぶ教材です。既存のRailsアプリを少し修正できるジュニアエンジニアが、シニアエンジニアの仕事を任せられるようになるまでを、全78章で扱います。

| 部 | 章 | 扱う内容 |
|---|---|---|
| 第1部　募集ページを初めて開く | 1〜5 | 要件の相談、ルーティング、コントローラー、ビュー、RSpec |
| 第2部　最初の予約を受け付ける | 6〜11 | テーブルとSQL、Active Record、フォーム、バリデーション |
| 第3部　本人と主催者の操作を分ける | 12〜17 | 認証、認可、時刻の扱い、変更履歴、個人情報、コードレビュー |
| 第4部　ステージングサーバーに初めてデプロイする | 18〜24 | Linux、Puma、systemd、Nginx、Capistrano |
| 第5部　Railsが何をしたかを調べる | 25〜30 | デバッグ、メソッド探索、Zeitwerk、Rack、SQLの発行 |
| 第6部　定員を超えないようにする | 31〜36 | 集計、インデックス、トランザクション、ロック、デッドロック |
| 第7部　予約の受付方法を増やす | 37〜41 | サービスクラス、CSVのインポート、API、設計の比較、テスト設計 |
| 第8部　メール通知と決済を組み込む | 42〜46 | Action Mailer、Sidekiq、アウトボックス、冪等性、Webhook |
| 第9部　リクエストがどこで待つかを調べる | 47〜53 | ネットワーク、Nginx、Pumaの内部、コネクションプール |
| 第10部　予約を受け付けながら本番環境を更新する | 54〜58 | 再起動、段階的なマイグレーション、ローリングデプロイ、ロールバック |
| 第11部　計測してパフォーマンスとコストを見直す | 59〜64 | SLO、トレース、N+1クエリ、インデックス設計、キャッシュ、負荷試験 |
| 第12部　障害に対応し、ユーザーに状況を伝える | 65〜70 | 初動、原因の切り分け、復元、不整合の修正、情報漏えい、再発防止 |
| 第13部　チームの開発をリードする | 71〜78 | リファクタリング、マルチテナント、アップグレード、計画、レビュー |

## 起動する

Node.js 24以上とnpmを使います。次のコマンドは、このディレクトリで実行します。

```sh
npm ci
npm run dev
```

[http://localhost:5187/](http://localhost:5187/) を開くと、第1章が表示されます。ポートが使用中の場合は、起動時に表示されたURLを開いてください。

## 読み方

各章の上に実習、下に解説があります。上の実習を動かしてから解説を読み、ページの最後にある「次の節」「次の章」で進みます。「/」キーを押すと、全章の本文とコマンドを検索できます。用語集では、用語の意味と、その用語を初めて説明した節を確認できます。

実習には4つの種類があり、右上の札で見分けられます。

- 実行記録: Rails、MySQL、Puma、Nginx、Capistrano、Sidekiqなどを実際に動かした結果です。条件を切り替えると、その条件で実行した記録が表示されます。
- ブラウザで実行: RubyやSQLを編集して、ブラウザの中で実行します。RubyはWebAssembly版のCRuby 3.4.1、SQLはsql.jsのSQLiteです。Rubyを初めて実行するときに、約16.7 MBのファイルを読み込みます。
- シミュレーション: 画面の操作に合わせて、動作を再現したものです。
- 架空の事例: 教材用に作った依頼文、会話、記録です。

何を実際に動かし、何をシミュレーションにしたかは、各章の最後の「参考資料と動作環境」に書いてあります。実習の操作で、実際のサーバー、データベース、PCのプロセスが変わることはありません。入力した内容は外部に送信しません。ブラウザに保存するのは、最後に読んだ位置だけです。

第4部と第10部の仮想ターミナルは、別の教材 `linux-learning` のエンジンをライセンスごと [src/linux](src/linux) にコピーしたものです。[ライセンス](src/linux/lifo/LICENSE) と [由来](src/linux/lifo/README.md) も同梱しています。

## ディレクトリ構成

| 場所 | 内容 |
|---|---|
| `src/*.ts` | 章題、節の名前、検索語、出典、用語集。部ごとに1ファイル |
| `src/chapters/` | 各章の本文と実習の画面 |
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

`npm run e2e` は、ビルドしたサイトをローカルで起動し、Google Chromeで全章の操作とレイアウトを確認します。画面の幅は1024、1100、1280、1440pxです。起動済みのサイトを確認するときは `LAB_URL=http://127.0.0.1:5187/ npm run e2e`、Chromeの場所を指定するときは環境変数 `CHROME_BIN` を使います。1つの部だけを確認するときは、次のように実行します。

```sh
LAB_URL=http://127.0.0.1:5187/ node tests/browser/run.mjs capacity
LAB_URL=http://127.0.0.1:5187/ node tests/browser/sweep.mjs 31 32
```

`run.mjs` は部の名前を受け取って操作を確認し、`sweep.mjs` は章番号を受け取って、すべての条件を4つの幅で切り替えます。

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
bash record.sh          # 第3〜11・34章
bash record.sh members  # 第12〜17章
```

`record.sh` は、使い捨てのMySQL 8.4のコンテナを起動し、テストやスクリプトがすべて成功したときだけJSONを更新します。終了時にコンテナは削除されます。引数には次の名前を指定します。

| 部 | 引数と章 |
|---|---|
| 第1〜3部 | 引数なし（3〜11、34）、`boot`（2）、`members`（12〜17） |
| 第4部 | `server`（19・20）、`proxy`（19・20・22）、`release`（23・24） |
| 第5部 | `investigation`（25・26）、`methods`（27）、`request`（29）、`drawing`（30） |
| 第6部 | `seats`（31）、`duplicates`（32）、`commit`（33）、`locking`（35）、`deadlock`（36） |
| 第7部 | `intake`（37）、`roster_import`（38）、`public_api`（39）、`designs`（40）、`flaky` と `test_runs`（41） |
| 第8部 | `confirmation_mail`（42）、`confirmation_job`（43）、`outbox`（44）、`idempotency`（45）、`payment`（46） |
| 第9部 | `route`（47）、`forward`（48）、`gateway`（49）、`threads`（50）、`preload`（51）、`pool`（52）、`status`（53） |
| 第10部 | `cutover` と `release_dirs` と `job_stop`（55）、`columns`（56）、`fleet`（57）、`aftermath`（58） |
| 第11部 | `goals`（59）、`spans`（60）、`associations`（61）、`indexes`（62）、`stale_seats`（63）、`load`（64） |
| 第12部 | `alb_log`（65）、`full_disk` と `same_error` と `old_server`（66）、`restore_point`（67）、`repair_records`（68）、`leak_check`（69）、`prevention`（70） |
| 第13部 | `event_report`（71）、`tenants`（72）、`boundaries`（73）、`upgrade`（74）、`spike`（75）、`design_review`（76）、`waitlist`（77）、`three_domains`（78） |

第28章は `bundle exec rspec runtime/loading_spec.rb` で取り直します。第21章のユニットファイルは `systemd-analyze verify "$PWD/puma.service"` で構文を確認できます。

- 8443番や9292番などのポートを使う記録があります。ほかのプロセスが使っているときは、番号を表示して終了し、JSONは更新しません。
- `forward`、`threads`、`preload`、`status` と第10部の記録は、Linuxの `unshare` コマンドで専用のネットワークを作って実行します。
- `proxy` と `release` にはTLSに対応したNginxも必要です。場所は環境変数 `NGINX_BIN` で指定できます。
- 第8〜13部には、RedisやNginxのDockerイメージを使う記録があります。
- `upgrade` は、Rubyのアップグレードの前後を比べるために、rbenvでインストールしたRuby 3.3.0も使います。
- 所要時間を扱う章（49、50、52、57、60、64など）は、取り直すと数値が変わります。本文の数値と一致するかを単体テストが調べるので、合わない箇所は本文を直します。
- ログイン用の値、トークン、証明書は記録のたびに生成し、JSONには保存しません。

## 仕様上の注意

- 登場する団体、参加者、メールアドレス、決済サービスは架空のものです。
- 実行記録の日付は、物語に合わせて2027年にしています。
