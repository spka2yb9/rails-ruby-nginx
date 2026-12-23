import type { LessonInfo, Term } from './lesson'

export const windowsPart = '予約の受付方法を増やす'
const rails = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
const checked = '2026年12月22日'
export const windows: LessonInfo[] = [
  {
    id: '37',
    nav: '受付処理の置き場所',
    part: windowsPart,
    title: '予約の受付処理をどこに書くか決める',
    intro:
      '受付を停止したはずのイベントに、主催者の画面から予約が入りました。同じ処理が3か所に書かれていて、1か所しか直していなかったためです。修正する場所の数を比べながら、共通化する処理と、分けておく処理を決めます。',
    sections: ['3つの申し込み経路', 'コントローラーとの分担', '共通化する条件', 'モデルに書くルール'],
    terms: [
      '申し込み経路 窓口 重複 コピー 代理入力 主催者の追加 管理画面 受付停止 一時停止 paused 修正漏れ 直し忘れ 同じ処理 grep reserve!',
      'BookingIntake 予約の受付処理 コントローラー モデル 責務 役割 source web host csv 引数 例外 409 422 コンソール runner',
      'サービスクラス app/services 共通化 まとめる 分ける 見学 条件分岐 差分 diff 変更箇所 DRY',
      'validates バリデーション after_create コールバック 検証 規約 resources namespace ルーティング ルート 履歴 データの移行 normalizes',
    ],
    sources: [
      ['自動読み込みの対象になるディレクトリ', rails + 'autoloading_and_reloading_constants.html#config-autoload-paths'],
      ['バリデーションが実行される場合とされない場合', rails + 'active_record_validations.html#validation-triggers'],
      ['コールバックの種類と実行順', rails + 'active_record_callbacks.html'],
      ['resourcesが定義するURLとアクション', rails + 'routing.html#resource-routing-the-rails-default'],
      ['namespaceとコントローラーの対応', rails + 'routing.html#controller-namespaces-and-routing'],
      ['値の形を整えるnormalizes', api + 'ActiveModel/Attributes/Normalization/ClassMethods.html'],
    ],
    review: ['13/1', '17/1', '33/0', '35/4'],
    environment:
      'Rails 8.1.2とMySQL 8.4.13で実行した記録です。書き方の違うコードに仕様変更のdiffを適用し、そのたびに別のプロセスでRSpecを実行しました。paused と source のカラム、見学のテーブルは、先に追加してあります。SQLは要点だけを表示しています。',
    checked,
  },
  {
    id: '38',
    nav: '名簿のインポート',
    part: windowsPart,
    title: 'CSVの参加者名簿をインポートする',
    intro:
      '主催者が表計算ソフトで作った名簿を受け取り、参加者をまとめて登録します。文字コードの違い、ファイルの閲覧権限、エラーになる行、同じファイルの再送信を順に試し、途中で止まっても続きから再開できるようにします。',
    sections: ['CSVと文字コード', 'Active Storageと権限', 'ファイルのバリデーション', 'エラー行の扱い', '再インポートと再開'],
    terms: [
      'CSV comma コンマ 引用符 split headers 文字コード UTF-8 CP932 Shift_JIS BOM 文字化け Excel nil Gemfile csv gem 先頭の0',
      'Active Storage has_one_attached 添付 ファイル アップロード blob attachment signed_id draw_routes ダウンロード 権限 S3 storage.yml purge 削除',
      'content_type 種類 サイズ 大きさ 1MB client_max_body_size 413 422 画像 Excel ブック ヘッダー 見出し lineno 行番号 accept バリデーション 検証',
      'エラー行 部分登録 全件取り消し ロールバック ROLLBACK トランザクションの範囲 with_lock 理由 名簿 roster_import_rows state reason 満席',
      '再インポート 再送 二重登録 already_booked 途中で止まる 再開 pending 続きから 同じファイル 報告 冪等',
    ],
    sources: [
      ['CSVライブラリの使い方', 'https://ruby.github.io/csv/CSV.html'],
      ['Ruby 3.4でbundled gemになったcsv', 'https://docs.ruby-lang.org/en/3.4/NEWS_md.html'],
      ['モデルにファイルを添付する', rails + 'active_storage_overview.html#attaching-files-to-records'],
      ['ファイルを開けるユーザーを制限する', rails + 'active_storage_overview.html#authenticated-controllers'],
      ['添付ファイルを削除する', rails + 'active_storage_overview.html#removing-files'],
      ['Nginxのclient_max_body_size', 'https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size'],
    ],
    review: ['13/1', '16/3', '33/2', '37/1'],
    environment:
      'Rails 8.1.2、MySQL 8.4.13、csv 3.3.5で実行した記録です。ファイルの保存先には一時ディレクトリを使いました。途中で止まる場面では、別のプロセスでインポートを始め、2人分を処理したところで終了させています。Active StorageのURLを作らない設定は、アプリを起動し直して試しました。',
    checked,
  },
  {
    id: '39',
    nav: '予約API',
    part: windowsPart,
    title: 'APIで外部サイトから予約を受け付ける',
    intro:
      '市民講座の案内サイトから、プログラムで天体観測会に申し込めるようにします。画面とAPIのレスポンスを並べて読み、送信元の認証、レート制限、エラーの返し方、仕様を変更するときの互換性を決めます。',
    sections: ['画面とAPIのレスポンス', 'トークン認証', 'レート制限', 'APIの後方互換性'],
    terms: [
      'API JSON 201 303 404 409 422 レスポンス 応答 ステータスコード 案内サイト プログラム render json only code message エラー形式 再送 already_booked',
      'トークン Authorization Bearer SHA256 digest ハッシュ api_clients 401 認証 認可 organizer URL アクセスログ CSRF ActionController::API 漏えい',
      'レート制限 rate_limit 429 Retry-After 上限 IPアドレス 回数 制限 too_many_requests by with store',
      '後方互換性 v1 v2 版 バージョン 項目の追加 名前の変更 型 未知のcode 契約 廃止 移行 公開',
    ],
    sources: [
      ['API専用のコントローラー', rails + 'api_app.html#choosing-controller-modules'],
      ['Railsでトークンを読み取る', api + 'ActionController/HttpAuthentication/Token.html'],
      ['rate_limitの使い方', api + 'ActionController/RateLimiting/ClassMethods.html'],
      ['HTTPのステータスコード', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-status-codes'],
      ['429とRetry-After', 'https://www.rfc-editor.org/rfc/rfc6585.html#section-4'],
      ['Bearerトークンの送信方法', 'https://www.rfc-editor.org/rfc/rfc6750.html#section-2'],
      ['Nginxのアクセスログの形式', 'https://nginx.org/en/docs/http/ngx_http_log_module.html#log_format'],
    ],
    review: ['8/1', '13/1', '16/2', '37/1'],
    environment:
      'Rails 8.1.2とMySQL 8.4.13で実行した記録です。トークンは実行のたびに発行し、記録には残していません。アクセスログはNginx 1.30.6で、ダミーの文字列を送信して記録しました。案内サイトは架空のもので、レスポンスを読む処理は教材用に書いたRubyのコードです。',
    checked,
  },
  {
    id: '40',
    nav: '設計案の比較',
    part: windowsPart,
    title: '設計案を実装して比較する',
    intro:
      '申し込み経路ごとに通知を変える処理を3つの案で書き、同じ仕様変更を加えて、変更したファイルと行を数えます。状態の表し方と、メールを送信するオブジェクトの渡し方も比べ、採用しなかった案の理由まで記録します。',
    sections: ['状態遷移', '責務と依存の向き', 'DI（依存性の注入）', '設計原則と選び方'],
    terms: [
      '状態遷移 state enum 真偽値 boolean 組み合わせ finished failed running 綴り 打ち間違い バリデーション 検証 inclusion InvalidMove 値の表し方',
      '責務 依存 通知 知らせ方 case クラス分割 BookingNotice source 変更箇所 差分 diff 受付端末 集合場所 ストラテジー',
      '依存性の注入 DI 引数 mailbox SmtpMailbox ListMailbox Net::SMTP テストの準備 差し替え now 現在時刻',
      '設計原則 DRY YAGNI 単一責任 SOLID 採用しない理由 見送る理由 設計の記録 見直す条件 トレードオフ 過剰な設計',
    ],
    sources: [
      ['Active Recordのenum', api + 'ActiveRecord/Enum.html'],
      ['inclusionによるバリデーション', rails + 'active_record_validations.html#inclusion-and-exclusion'],
      ['with_lockによる行ロック', api + 'ActiveRecord/Locking/Pessimistic.html'],
      ['メールを送信するNet::SMTP', 'https://docs.ruby-lang.org/ja/3.4/class/Net=3a=3aSMTP.html'],
    ],
    review: ['17/1', '26/1', '35/0', '37/2'],
    environment:
      'Rails 8.1.2、MySQL 8.4.13、RSpec 3.13で実行した記録です。設計案ごとに一時ディレクトリを作り、仕様変更のdiffを適用して、別のプロセスでRSpecを実行しました。メールの送信には、同じマシンで起動した教材用のSMTPサーバーを使っています。最後の節の実習は、記録したファイル数と行数を使った計算です。',
    checked,
  },
  {
    id: '41',
    nav: 'テストの設計',
    part: windowsPart,
    title: '変更の影響をRSpecで絞り込む',
    intro:
      'ローカルでは成功し、CIでだけ失敗する4件のテストを調べます。テストデータの作り方、本物の代わりに使うテストダブル、実行する順番や時刻の影響を1つずつ確認し、仕様に対応するテストが足りない場所も探します。',
    sections: ['FactoryBotとテストデータ', 'テストダブル', 'flaky testの原因', 'テストの漏れ'],
    terms: [
      'FactoryBot factory build create build_stubbed create_list sequence trait テストデータ トランザクション use_transactional_fixtures before(:suite) クリーンアップ 後始末',
      'テストダブル 代役 double instance_double モック スタブ ListMailbox SMTP 外部サービス 境界 本物',
      'flaky test 不安定なテスト シード seed bisect 順番 時刻 travel_to before(:context) 並列 CI TEST_ENV_NUMBER 再実行',
      'レイヤー 仕様の漏れ 抜け レビュー 不具合を入れる カバレッジ 履歴 リクエストスペック request spec モデルスペック model spec',
    ],
    sources: [
      ['FactoryBotのbuildとcreateの違い', 'https://thoughtbot.github.io/factory_bot/ref/build-strategies.html'],
      ['FactoryBotで関連するデータを作る', 'https://thoughtbot.github.io/factory_bot/associations/build-strategies.html'],
      ['rspec-railsのトランザクション', 'https://github.com/rspec/rspec-rails/blob/main/features/Transactions.md'],
      ['instance_doubleが確認する内容', 'https://rspec.info/features/3-13/rspec-mocks/verifying-doubles/'],
      ['失敗に必要なテストを探す--bisect', 'https://rspec.info/features/3-13/rspec-core/command-line/bisect/'],
      ['時刻を固定するtravel_to', api + 'ActiveSupport/Testing/TimeHelpers.html'],
      ['並列テストで使うデータベース', rails + 'testing.html#parallel-testing-with-processes'],
    ],
    review: ['14/2', '17/1', '33/1', '40/2'],
    environment:
      'Rails 8.1.2、MySQL 8.4.13、RSpec 3.13、rspec-rails 8.0.2、FactoryBot 6.5.6で実行した記録です。夜と朝の実行では、テストのプロセスだけ、時計を2027年8月20日のそれぞれの時刻から始めました。同時に動く別の実行とは、処理が重なるタイミングを固定しています。出力からは所要時間を除き、単独実行では毎回変わるシードの行も除きました。',
    checked,
  },
]
export const windowsTerms: Term[] = [
  [
    'サービスクラス',
    '1つの操作に必要な処理をまとめたクラスです。予約の受付のように、複数のテーブルを更新する処理を共通化するときに使います。',
    '37/2',
  ],
  ['CSV', '表形式のデータを保存するテキストファイルの形式です。1行に1件を書き、項目の間をコンマで区切ります。', '38/0'],
  [
    'Active Storage',
    'モデルにファイルを添付するRailsの機能です。ファイル名やサイズはデータベースに、中身は設定したストレージに保存します。',
    '38/1',
  ],
  ['API', 'プログラムから呼び出すために決めた、リクエストとレスポンスの仕様です。', '39/0'],
  ['JSON', '項目の名前と値を組にして書く、テキストのデータ形式です。', '39/0'],
  ['状態遷移', '操作によって、ある状態から別の状態に変わることです。許可する状態遷移だけをコードに書いておくと、矛盾した状態を防げます。', '40/0'],
  ['責務', 'クラスやメソッドが担当する役割です。変更する理由が違う役割は、分けて書きます。', '40/1'],
  ['DI（依存性の注入）', '処理の中で使うオブジェクトをその場で作らず、引数などで外から受け取る書き方です。', '40/2'],
  ['FactoryBot', 'テストで使うオブジェクトを、モデルごとに決めたデフォルト値から作るgemです。', '41/0'],
  ['テストダブル', 'テストで、外部のサーバーなど本物の代わりに使うオブジェクトです。', '41/1'],
  ['flaky test', 'コードを変更していないのに、実行のたびに成功したり失敗したりするテストです。不安定なテストとも呼びます。', '41/2'],
]
