export const investigationPart = 'Railsが何をしたかを調べる'
const ruby = 'https://docs.ruby-lang.org/en/3.4/'
const rails = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const investigation = [
  {
    id: '25',
    nav: '不具合を再現する',
    part: investigationPart,
    title: '不具合を再現する',
    intro:
      '「一覧には伊藤さんがいるのに、予約番号の2で検索すると名簿が開きません」と主催者から問い合わせがありました。同じ操作を試し、処理がどこまで進んだかを調べます。',
    sections: ['再現条件', '例外とバックトレース', '変数の値と型', '再現テストと修正'],
    terms: [
      '不具合 再現条件 事実 仮説 問い合わせ 名簿 500 params クエリパラメータ 番号 ステージング 検証環境',
      'KeyError 例外 バックトレース スタックトレース 呼び出し履歴 stack trace ログ Hash fetch',
      'デバッガー デバッガ debug binding.break backtrace bt p TracePoint 文字列 整数 クラス 型 String Integer ハッシュ',
      '再現テスト 最小の失敗例 RSpec 再発防止 修正前 修正後 報告 三項演算子 to_h to_s to_i 番号 検索 404',
    ],
    sources: [
      ['Action Controllerのパラメータ', rails + 'action_controller_overview.html#parameters'],
      ['Hash#fetch', ruby + 'Hash.html#method-i-fetch'],
      ['Array#to_h', ruby + 'Array.html#method-i-to_h'],
      ['String#to_i', ruby + 'String.html#method-i-to_i'],
      ['debug gemを使ったデバッグ', rails + 'debugging_rails_applications.html#debugging-with-the-debug-gem'],
      ['TracePoint', ruby + 'TracePoint.html'],
      ['RSpecの組み込みマッチャー', 'https://rspec.info/features/3-13/rspec-expectations/built-in-matchers/'],
      ['Railsの統合テスト', rails + 'testing.html#integration-testing'],
    ],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、MySQL 8.4.13、RSpec Core 3.13.6で実行した記録です。変数の値はTracePointで取得しました。デバッガーの例はdebug 1.11.1で確認しました。「番号とキーの型を変えて実行する」のRubyは、ブラウザの中で実行します。',
  },
  {
    id: '26',
    nav: 'メソッドの定義を探す',
    part: investigationPart,
    title: '呼び出されたメソッドの定義を探す',
    intro:
      '名簿で使った pluck の定義をメソッド名だけで検索すると、候補がいくつも見つかります。まず短いRubyのコードで、同じ名前のメソッドの中から呼び出すものが決まる仕組みを試しましょう。',
    sections: ['selfと継承', 'メソッド探索とsuper', '定義元のファイル', 'Railsの実装を読む'],
    terms: [
      'クラス インスタンス オブジェクト レシーバー レシーバ self 親クラス 子クラス 継承 オーバーライド メソッド',
      'モジュール include prepend ancestors super メソッド探索 継承チェーン 探索順 祖先 呼び出し順 Ruby',
      'method owner super_method source_location Hash fetch 定義元 nil ソースコード',
      'Rails pluck ActiveRecord Relation Calculations Enumerable Array Active Support バージョン SQL to_a load loaded? 読み込み 可変長引数',
    ],
    sources: [
      ['Rubyのメソッド探索', ruby + 'syntax/calling_methods_rdoc.html#label-Method+Lookup'],
      ['クラスとモジュールの構文', ruby + 'syntax/modules_and_classes_rdoc.html'],
      ['Moduleのancestors、include、prepend', ruby + 'Module.html'],
      ['Object#method', ruby + 'Object.html#method-i-method'],
      ['Methodのowner、source_location、super_method', ruby + 'Method.html'],
      ['ActiveRecord::Relation#load', api + 'ActiveRecord/Relation.html#method-i-load'],
      ['Active Recordのpluck', rails + 'active_record_querying.html#pluck'],
      [
        'Rails 8.1.2のActiveRecord::Calculations#pluck',
        api + 'ActiveRecord/Calculations.html#method-i-pluck',
      ],
      ['Rails 8.1.2のEnumerable#pluck', api + 'Enumerable.html#method-i-pluck'],
    ],
    environment:
      '見出しを作るコードはブラウザの中のRubyで実行し、TracePointで呼び出しと戻り値を記録します。pluckの定義元とSQLは、Rails 8.1.2とMySQL 8.4.13で実行した記録です。',
  },
  {
    id: '27',
    nav: 'Railsが定義するメソッド',
    part: investigationPart,
    title: 'Railsが定義するメソッドを読む',
    intro:
      '名簿のコードに出てきた reservations や confirmed は、どこで定義されているのでしょうか。短いRubyのコードから始め、モデルに書く has_many や scope を1つずつ変えて調べます。',
    sections: ['クラスメソッドとself', 'ブロックとProc', 'scopeの仕組み', 'Concern', '関連付けのメソッド'],
    terms: [
      'Class クラスメソッド self インスタンスメソッド 特異メソッド 特異クラス respond_to? シンボル',
      'Ruby クロージャ Proc ラムダ ブロック call map define_method',
      'スコープ scope confirmed singleton_class 名前付きスコープ 検索条件',
      'ActiveSupport Concern included extend include ancestors 宣言 モジュール',
      '関連付け アソシエーション 関連 has_many belongs_to CollectionProxy 生成 GeneratedAssociationMethods reflect_on_association リフレクション NoMethodError 外部キー 倉庫',
    ],
    sources: [
      ['Rubyのクラスとインスタンス', ruby + 'Class.html'],
      ['Rubyのメソッド定義の構文', ruby + 'syntax/methods_rdoc.html'],
      ['Object#respond_to?', ruby + 'Object.html#method-i-respond_to-3F'],
      ['Procとラムダ', ruby + 'Proc.html'],
      ['Module#define_method', ruby + 'Module.html#method-i-define_method'],
      ['Active Recordのscope', api + 'ActiveRecord/Scoping/Named/ClassMethods.html#method-i-scope'],
      ['ActiveSupport::Concern', api + 'ActiveSupport/Concern.html'],
      ['has_manyが定義するメソッド', api + 'ActiveRecord/Associations/ClassMethods.html#method-i-has_many'],
      [
        '関連付けのリフレクション',
        api + 'ActiveRecord/Reflection/ClassMethods.html#method-i-reflect_on_association',
      ],
      ['CollectionProxy', api + 'ActiveRecord/Associations/CollectionProxy.html'],
    ],
    environment:
      '最初の2つの実習は、ブラウザの中でRubyを実行します。残りはActive Record 8.1.2とMySQL 8.4.13で実行した記録です。モデルの宣言を12通りに変え、それぞれ別のプロセスで実行しました。予約のデータは第15章と同じ状態にそろえています。',
  },
  {
    id: '28',
    nav: '起動と再読み込み',
    part: investigationPart,
    title: '起動時に読み込まれるファイルを調べる',
    intro:
      'ファイルを変更したのに、受付で開いた名簿は以前のままです。開発環境と本番環境で同じ変更を試し、見出しがいつ変わるかを比べましょう。',
    sections: ['初期化の順番', '自動読み込みとeager loading', 'コードの再読み込み', '起動時のエラー'],
    terms: [
      'Rails 起動 config/application.rb environment.rb initializer イニシャライザ イニシャライザー initialize! before_eager_load after_initialize to_prepare 初期化イベント',
      'Zeitwerk 定数 自動読み込み autoload? eager loading 一括読み込み 命名規則 名前空間 RosterTitle',
      '再読み込み リロード 再起動 enable_reloading eager_load 開発 本番 development production イニシャライザ イニシャライザー 更新 ファイル監視',
      'zeitwerk:check NameError 期待する定数 eager loading 一括読み込み 起動に失敗 デプロイ前 配備前',
    ],
    sources: [
      ['Railsの初期化プロセス', rails + 'initialization.html'],
      ['Rails::Applicationの起動プロセス', api + 'Rails/Application.html'],
      ['初期化イベント', rails + 'configuring.html#initialization-events'],
      ['config.xを使ったアプリ独自の設定', rails + 'configuring.html#custom-configuration'],
      ['自動読み込みと再読み込み', rails + 'autoloading_and_reloading_constants.html'],
      ['Module#autoload?', ruby + 'Module.html#method-i-autoload-3F'],
      ['ActiveSupport::Reloader', api + 'ActiveSupport/Reloader.html'],
      ['zeitwerk:checkによる検査', rails + 'autoloading_and_reloading_constants.html#manual-testing'],
    ],
    environment:
      'Rails 8.1.2、Ruby 3.4.8、Zeitwerk 2.7.4で実行した記録です。小さなRailsアプリを開発環境と本番環境の設定で起動し、同じテストからリクエストを送りました。3つの変更は、それぞれ別にコピーしたアプリで試しています。',
  },
  {
    id: '29',
    nav: 'リクエストが届くまで',
    part: investigationPart,
    title: 'リクエストがアクションに届くまでを追う',
    intro:
      '「名簿を開けない」という問い合わせが続きました。画面に表示されたステータスコードは401、403、404、500と分かれています。リクエストがどこまで届いたかを調べ、修正する場所を絞り込みましょう。',
    sections: ['Rackの仕組み', 'ミドルウェア', 'ルーティング', 'コールバック', '例外処理'],
    terms: [
      'Rack call env ハッシュ status headers body ステータスコード レスポンス 応答 config.ru ミドルウェア Rubyを実行 Puma',
      'ミドルウェアスタック bin/rails middleware HostAuthorization config.hosts 403 Static リクエストID X-Request-Id request_id log_tags Logger Started ログ',
      'ルーティング ルート ルーター routes.rb 優先順位 制約 constraints bin/rails routes 404 path_parameters dispatch POST',
      'before_action after_action コールバック Filter chain halted performed? verify_authenticity_token protect_from_forgery CSRF トークン 401 422 監査ログ',
      'rescue_from RoutingError RecordNotFound ShowExceptions DebugExceptions 500 404 public/500.html Processing by 例外 例外処理 エラーページ バックトレース 切り分け 出荷',
    ],
    sources: [
      ['RailsとRack', rails + 'rails_on_rack.html'],
      ['Rackの仕様', 'https://github.com/rack/rack/blob/v3.2.4/SPEC.rdoc'],
      ['許可するホスト名の設定', rails + 'configuring.html#actiondispatch-hostauthorization'],
      ['ActionDispatch::RequestId', api + 'ActionDispatch/RequestId.html'],
      ['Nginxの $request_id', 'https://nginx.org/en/docs/http/ngx_http_core_module.html#var_request_id'],
      ['Railsのルーティング', rails + 'routing.html'],
      ['Action Controllerのコールバック', rails + 'action_controller_overview.html#controller-callbacks'],
      ['rescue_from', api + 'ActiveSupport/Rescuable/ClassMethods.html#method-i-rescue_from'],
      ['ActionDispatch::ShowExceptions', api + 'ActionDispatch/ShowExceptions.html'],
      ['例外とステータスコードの対応', rails + 'configuring.html#config-action-dispatch-rescue-responses'],
    ],
    environment:
      '最初の実習では、ブラウザの中でRubyを実行します。ほかの実習は、Rails 8.1.2、Rack 3.2.4、MySQL 8.4.13で実行した記録です。呼び出しの順番はTracePointで調べ、ログの時刻と所要時間は省略しました。許可するホスト名とリクエストIDは、動作を確認するために設定した値です。',
  },
  {
    id: '30',
    nav: 'SQLの発行とビュー',
    part: investigationPart,
    title: '名簿を表示するまでのSQLを追う',
    intro:
      '主催者から「名簿の上に人数も表示してほしい」と依頼されました。ビューに1行追加すると、予約のテーブルに対するSQLが2本に増えました。どの行がSQLを発行しているのかを調べ、増えた分が必要かどうかを判断します。',
    sections: ['Relationと遅延読み込み', 'SQLを発行する行', '型変換', 'ビューの探索', 'Railsの実装を読む'],
    terms: [
      'ActiveRecord Relation where 遅延読み込み lazy loading 検索条件 to_a to_sql load loaded? inspect コンソール Rubyを実行 LIMIT 11',
      'size count length 件数 人数 名簿 描画 レンダリング render collection SQL 本数 COUNT',
      '型変換 型キャスト キャスト params 文字列 整数 日時 タイムゾーン TimeWithZone UTC NULL IS NULL type_for_attribute 7x',
      'テンプレート ビュー 探索 _prefixes 継承 app/views 形式 HTML JSON 406 204 UnknownFormat MissingExactTemplate default_render',
      'verbose_query_logs 発行元 開発ログ relation.rb calculations.rb delegate records loaded? 仮説 出荷 limit',
    ],
    sources: [
      ['Active Recordで検索を実行するメソッド', rails + 'active_record_querying.html#retrieving-records-from-the-database'],
      ['ActiveRecord::Relation', api + 'ActiveRecord/Relation.html'],
      ['ActiveRecord::Calculations#count', api + 'ActiveRecord/Calculations.html#method-i-count'],
      ['ActiveModel::Type::Integer', api + 'ActiveModel/Type/Integer.html'],
      ['Active Recordの日時とタイムゾーン', api + 'ActiveRecord/Timestamp.html'],
      ['MySQLのNULLとの比較', 'https://dev.mysql.com/doc/refman/8.4/en/working-with-null.html'],
      ['レイアウトとレンダリング', rails + 'layouts_and_rendering.html'],
      ['ActionController::ImplicitRender', api + 'ActionController/ImplicitRender.html'],
      ['verbose_query_logs', rails + 'debugging_rails_applications.html#verbose-query-logs'],
    ],
    environment:
      '最初の実習では、ブラウザの中でRubyを実行します。ほかの実習は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。実行した行はTracePoint、発行されたSQLはActiveSupport::Notificationsで調べました。SQLは、カラム名などを囲むバッククォートを省き、値を当てはめて表示しています。',
  },
]
export const investigationTerms = [
  ['再現条件', '同じ現象をもう一度起こすために必要な、データ、操作、環境などの組み合わせです。', '25/0'],
  ['例外', '処理をそのまま続けられないときなどに、Rubyが呼び出し元に問題を通知する仕組みです。', '5/1'],
  ['バックトレース', '例外が発生した場所などから、メソッドの呼び出し元を順にさかのぼった記録です。', '25/1'],
  [
    'ハッシュ',
    'キーと値の組をまとめて持つRubyのオブジェクトです。キーを指定して値を取り出します。',
    '8/1',
  ],
  [
    'デバッガー',
    '実行中のプログラムを一時停止し、変数の値やバックトレースを調べるツールです。',
    '25/2',
  ],
  ['レシーバー', 'メソッドを呼び出す対象のオブジェクトです。page.title では page がレシーバーです。', '26/0'],
  ['self', 'インスタンスメソッドの中で、そのメソッドのレシーバーを参照するキーワードです。', '26/0'],
  ['継承', '親クラスで定義したメソッドなどを子クラスから使えるようにする仕組みです。', '3/0'],
  [
    'モジュール',
    'メソッドなどをまとめるRubyの仕組みです。include や prepend を使って複数のクラスに組み込めます。',
    '26/1',
  ],
  [
    'メソッド探索',
    'Rubyがクラスやモジュールを順番に調べ、呼び出すメソッドを見つけることです。',
    '26/1',
  ],
  [
    '継承チェーン',
    'クラス自身、組み込んだモジュール、親クラスをメソッド探索の順番に並べたものです。ancestors で確認できます。',
    '26/1',
  ],
  ['super', '継承チェーンの次の位置から同じ名前のメソッドを探し、見つかったものを呼び出すキーワードです。', '26/1'],
  ['source_location', 'Rubyで定義されたメソッドのファイル名と行番号を返すメソッドです。', '26/2'],
  [
    '特異メソッド',
    '特定のオブジェクトだけに定義したメソッドです。クラスに定義した特異メソッドは、クラスメソッドと呼びます。',
    '27/0',
  ],
  ['クラスメソッド', 'クラスに対して呼び出すメソッドです。Event.find(7) の find が一例です。', '27/0'],
  ['シンボル', 'Rubyで名前を表すときなどに使うオブジェクトです。:title のように書きます。', '6/1'],
  ['ブロック', 'メソッドを呼び出すときに渡す、ひとまとまりの処理です。波かっこか do と end で囲みます。', '5/0'],
  ['Proc', '処理をオブジェクトとして扱うRubyのクラスです。call で処理を実行します。', '27/1'],
  ['クロージャ', '処理を作った場所で使えた変数を、後で呼び出したときにも使える仕組みです。', '27/1'],
  [
    'スコープ',
    'Active Recordで、名前を付けて再利用できる検索条件です。第27章の confirmed は予約中のレコードに絞り込みます。',
    '27/2',
  ],
  [
    'ActiveSupport::Concern',
    'クラスに組み込まれたときに実行する処理などを、モジュールに書けるようにするRailsの機能です。',
    '27/3',
  ],
  [
    'リフレクション',
    '実行中のプログラムから、クラスやメソッドなどの情報を調べる仕組みです。第27章ではモデルの関連付けを調べます。',
    '27/4',
  ],
  [
    'イニシャライザ',
    'アプリの起動時に実行する、設定や準備の処理です。この教材では、config/initializers に置くファイルを指します。',
    '28/0',
  ],
  [
    '定数',
    'Rubyで、大文字から始まる名前を付けて値を参照する仕組みです。クラスやモジュールの名前にも使います。',
    '28/1',
  ],
  [
    'Zeitwerk',
    'ファイルと定数の対応を管理し、Railsで自動読み込みやeager loadingを担当するライブラリです。',
    '28/1',
  ],
  ['自動読み込み', '定数が必要になったときに、対応するファイルを読み込む仕組みです。', '28/1'],
  [
    'eager loading（コード）',
    '起動時などに、対象のRubyのファイルをまとめて読み込むことです。Railsでは config.eager_load で設定します。',
    '28/1',
  ],
  [
    '再読み込み',
    '第28章では、ファイルの変更に応じて対象の定数を削除し、再び必要になったときにファイルを読み込み直す仕組みを指します。',
    '28/2',
  ],
  [
    'Rack',
    'RubyのWebサーバーとアプリの間で値を受け渡す形式を定めた、標準のインターフェースです。Railsも使っています。',
    '29/0',
  ],
  [
    'ミドルウェア',
    'アプリを受け取り、その呼び出しの前後に処理を追加するクラスです。内側を呼び出さずにレスポンスを返すこともあります。',
    '29/0',
  ],
  ['ルーター', 'リクエストのHTTPメソッドとパスに一致するルートを探し、呼び出すコントローラーとアクションを決める処理です。', '29/2'],
  [
    'コールバック',
    '決まったタイミングで呼び出すように登録しておく処理です。before_action や after_action がその例です。',
    '29/3',
  ],
  ['rescue_from', 'コントローラーで発生した例外のクラスごとに、実行する処理を登録するRailsのメソッドです。', '29/4'],
  [
    'Relation',
    'Active Recordで検索条件を保持するオブジェクトです。結果が必要になったときにSQLを発行し、読み込んだレコードも保持します。',
    '30/0',
  ],
  [
    '遅延読み込み',
    '結果が必要になるまで、データベースからの読み込みを遅らせることです。',
    '30/0',
  ],
  ['型変換', '受け取った値を、カラムなどに合わせて別の型に変えることです。文字列の "7" を整数の7に変換するのが一例です。', '30/2'],
  [
    'テンプレート',
    '値を埋め込んでHTMLなどを作るためのファイルです。Railsでは app/views に保存し、ビューとも呼びます。',
    '4/0',
  ],
]
