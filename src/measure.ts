import type { LessonInfo, Term } from './lesson'

export const measurePart = '計測してパフォーマンスとコストを見直す'
const checked = '2026年12月22日'
export const measure: LessonInfo[] = [
  {
    id: '59',
    nav: 'SLIとSLO',
    part: measurePart,
    title: 'ユーザーの視点でSLOを決める',
    intro:
      'レスポンスタイムの平均は1.1秒でした。それでも「10秒待った」という問い合わせが届いています。7月10日の受付開始に向けて、何を測るか、どの水準を守るか、どんなときにアラートを出すかを決めます。',
    sections: ['レスポンスタイムの分布', 'SLIとSLO', 'エラーバジェット', 'アラートの条件'],
    terms: [
      'パーセンタイル p50 p95 p99 平均 中央値 レスポンスタイム 応答時間 レイテンシー 外れ値 分布 遅い',
      'SLI SLO SLA 成功率 可用性 分母 409 422 500 502 504 ロードバランサー アクセスログ ヘルスチェック 指標 目標',
      'エラーバジェット 許容 稼働率 99.9% 停止時間 デプロイを止める 残り 優先順位',
      'アラート 監視 通知 バーンレート 当番 オンコール 夜中 しきい値 エラー率 外形監視 Prometheus CloudWatch',
    ],
    sources: [
      ['SLIとSLOの考え方（Google SRE Book）', 'https://sre.google/sre-book/service-level-objectives/'],
      ['パーセンタイルで分布を調べる理由', 'https://sre.google/sre-book/service-level-objectives/#aggregation-1Ls9hQin'],
      ['SLIの決め方', 'https://sre.google/workbook/implementing-slos/#what-to-measure-using-slis'],
      ['エラーバジェットを使い切ったときのルールの例', 'https://sre.google/workbook/error-budget-policy/'],
      ['バーンレートを使ったアラート', 'https://sre.google/workbook/alerting-on-slos/'],
      ['リクエストが少ないサービスを監視する方法', 'https://sre.google/workbook/alerting-on-slos/#generating-artificial-traffic'],
    ],
    review: ['47/3', '49/2', '49/3', '57/0'],
    environment:
      'レスポンスタイムとアクセスログは、違いが見えるように作った架空のデータです。成功率とパーセンタイルは、教材に載せたRubyのコード（Ruby 3.4.8）でも計算し、画面と同じ値になることを確認しました。停止時間とアラートのグラフは、画面に書いた仮定から計算したシミュレーションです。',
    checked,
  },
  {
    id: '60',
    nav: '遅い処理の特定',
    part: measurePart,
    title: '遅い処理を特定する',
    intro:
      '名簿を開くのに0.5秒ほどかかります。SQLの実行時間を足しても、その理由は分かりません。1つのリクエストを処理ごとの時間に分け、待っている時間と計算している時間を区別して、遅い行を特定します。',
    sections: ['メトリクスとトレース', 'Railsの計測機能', 'CPU時間とメモリ', '計測のばらつき'],
    terms: [
      'トレース スパン メトリクス ログ Completed リクエストID OpenTelemetry traceparent サンプリング オブザーバビリティ 可観測性 APM 指標',
      'ActiveSupport::Notifications instrument subscribe subscribed サブスクライブ 計測イベント sql.active_record process_action.action_controller render_template.action_view payload',
      'プロファイラー stackprof vernier サンプリング CPU時間 経過時間 clock_gettime GC.stat ObjectSpace backtrace メモリ 割り当て',
      'ベンチマーク 中央値 ばらつき 誤差 YJIT JIT ウォームアップ 最初の1回 計測条件 再現',
    ],
    sources: [
      ['ActiveSupport::Notificationsの使い方とイベントの一覧', 'https://guides.rubyonrails.org/active_support_instrumentation.html'],
      ['独自のイベントを作成する', 'https://guides.rubyonrails.org/active_support_instrumentation.html#creating-custom-events'],
      ['トレースとスパン（OpenTelemetry）', 'https://opentelemetry.io/docs/concepts/signals/traces/'],
      ['トレースのサンプリング（OpenTelemetry）', 'https://opentelemetry.io/docs/concepts/sampling/'],
      ['traceparentヘッダー（W3C）', 'https://www.w3.org/TR/trace-context/#traceparent-header'],
      ['Process.clock_gettime（Ruby）', 'https://docs.ruby-lang.org/en/3.4/Process.html#method-c-clock_gettime'],
      ['GC.statの項目（Ruby）', 'https://docs.ruby-lang.org/en/3.4/GC.html#method-c-stat'],
      ['stackprofの使い方', 'https://github.com/tmm1/stackprof'],
      ['YJITの設定（Rails）', 'https://guides.rubyonrails.org/configuring.html#config-yjit'],
    ],
    review: ['30/1', '36/2', '47/3', '50/2'],
    environment:
      'Ruby 3.4.8（YJITは有効）、Rails 8.1.2、MySQL 8.4.13を1台のPCで動かし、ログとトレースを記録しました。「計測のばらつき」の節を除き、時間は1回だけ計測した値です。同じPCではほかの作業も動いていたので、計測し直すと値は変わります。実行中の行を短い間隔で調べるために、環境変数 RUBY_THREAD_TIMESLICE で、Rubyがスレッドを切り替える間隔を100ミリ秒から1ミリ秒に変えています。リクエストIDは固定した架空の値で、ログからは接続元と日時を除いています。',
    checked,
  },
  {
    id: '61',
    nav: 'N+1クエリ',
    part: measurePart,
    title: '名簿画面のN+1クエリを解消する',
    intro:
      '名簿に予約の変更履歴も表示することにしました。3人のイベントではすぐに開けたのに、300人のイベントではSQLが何百本も実行されます。人数を変えて本数を数え、表示する内容を変えずに、関連データの読み込み方を修正します。',
    sections: ['N+1クエリ', 'eager loadingの書き方', '必要なカラムと件数', 'N+1の検知'],
    terms: [
      'N+1 N+1クエリ includes eager loading 先読み 一括読み込み 遅延読み込み lazy loading 関連付け has_many belongs_to クエリキャッシュ cached 本数 名簿 変更履歴',
      'preload eager_load includes joins LEFT OUTER JOIN INNER JOIN references distinct 重複 変更履歴が抜ける サブクエリ where',
      'select pluck count group exists? any? MissingAttributeError メモリ モデル データ量 カラム ids',
      'strict_loading n_plus_one_only StrictLoadingViolationError bullet RSpec SQLの本数のテスト action_on_strict_loading_violation',
    ],
    sources: [
      ['関連付けのeager loading（Railsガイド）', 'https://guides.rubyonrails.org/active_record_querying.html#eager-loading-associations'],
      ['複数の関連付けをまとめて読み込む', 'https://guides.rubyonrails.org/active_record_querying.html#eager-loading-multiple-associations'],
      ['strict_loading', 'https://guides.rubyonrails.org/active_record_querying.html#strict-loading'],
      ['pluckで値だけを取得する', 'https://guides.rubyonrails.org/active_record_querying.html#pluck'],
      ['クエリキャッシュ', 'https://guides.rubyonrails.org/caching_with_rails.html#sql-caching'],
      ['strict_loadingの違反をログに出力する設定', 'https://guides.rubyonrails.org/configuring.html#config-active-record-action-on-strict-loading-violation'],
    ],
    review: ['30/1', '31/0', '31/3', '60/1'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、MySQL 8.4.13で名簿の画面と検索を実行し、SQL、取得した行数、受信したデータ量、RSpecの結果を記録しました。3人に1人は、主催者が名前を2回変更した想定のデータです。INの中に並ぶIDと、eager_loadが指定するカラムの名前は、途中を省略して表示しています。',
    checked,
  },
  {
    id: '62',
    nav: 'インデックス設計',
    part: measurePart,
    title: '検索条件に合うインデックスを設計する',
    intro:
      '10万件の予約から300件を取得する検索が、インデックスを使っていても1万件を読んでいました。カラムの順序を変えて読む件数を比べ、ページネーションと、インデックスを増やしたときの書き込み量も調べます。',
    sections: ['カラムの順序', '実行計画の読み方', 'ページネーション', '書き込みのコスト', 'バッチ処理'],
    terms: [
      'インデックス 索引 複合インデックス カラムの順序 列の順番 エントリ 範囲 等号 SQLite EXPLAIN QUERY PLAN SEARCH SCAN',
      'EXPLAIN EXPLAIN ANALYZE 実行計画 Using filesort Using index condition Using index rows filtered カバリングインデックス 統計情報 主キー InnoDB',
      'ページネーション ページ送り OFFSET LIMIT カーソル キーセット 重複 抜け created_at id さらに表示',
      '書き込み redoログ 重複したインデックス schema_redundant_indexes INVISIBLE disable_index enable_index 外部キー add_index algorithm',
      'in_batches find_each find_in_batches pluck バッチ処理 大量 書き出し CSV Scoped order is ignored cursor start finish',
    ],
    sources: [
      ['複合インデックス', 'https://dev.mysql.com/doc/refman/8.4/en/multiple-column-indexes.html'],
      ['範囲の条件と、絞り込みに使えるカラム', 'https://dev.mysql.com/doc/refman/8.4/en/range-optimization.html'],
      ['EXPLAINとEXPLAIN ANALYZE', 'https://dev.mysql.com/doc/refman/8.4/en/explain.html'],
      ['EXPLAINの項目の意味', 'https://dev.mysql.com/doc/refman/8.4/en/explain-output.html'],
      ['インデックスの中で条件を判定する仕組み', 'https://dev.mysql.com/doc/refman/8.4/en/index-condition-pushdown-optimization.html'],
      ['インデックスの最後に追加される主キー', 'https://dev.mysql.com/doc/refman/8.4/en/index-extensions.html'],
      ['並べ替えにインデックスを使う条件', 'https://dev.mysql.com/doc/refman/8.4/en/order-by-optimization.html'],
      ['カラムの組を比べる条件とインデックス', 'https://dev.mysql.com/doc/refman/8.4/en/row-constructor-optimization.html'],
      ['インデックスを無効にする設定', 'https://dev.mysql.com/doc/refman/8.4/en/invisible-indexes.html'],
      ['バッチ処理で大量のレコードを取得する（Railsガイド）', 'https://guides.rubyonrails.org/active_record_querying.html#retrieving-multiple-records-in-batches'],
      ['SQLiteのEXPLAIN QUERY PLAN', 'https://sqlite.org/eqp.html'],
    ],
    review: ['32/1', '56/3', '56/4', '61/2'],
    environment:
      'Rails 8.1.2とMySQL 8.4.13で10万件の予約を登録し、実行計画、読んだ件数、書き込み量を記録しました。インデックスの統計情報は、全体を読む設定で作成しています。実行計画からは、実行のたびに変わる時間とコストの値を除きました。書き込み量は10KB単位に丸めています。インデックスの並び順の図は20件に減らした例で、SQLiteの実行計画は、ブラウザの中に作成した2,000件のテーブルで調べます。',
    checked,
  },
  {
    id: '63',
    nav: 'キャッシュ',
    part: measurePart,
    title: '古い残席数が表示される原因を調べる',
    intro:
      '受付開始のアクセスに備えて、残席数の計算結果をキャッシュしました。ところが、満員になった後も「残り1席」と表示されることがあります。キャッシュのキーと有効期限を見直し、多少古くてもよい表示と、最新の値で判定する処理を分けます。',
    sections: ['HTTPキャッシュ', 'キーと有効期限', '古い値の書き込み', 'キャッシュスタンピード', 'Redisの停止'],
    terms: [
      'HTTPキャッシュ ETag 304 If-None-Match Last-Modified fresh_when stale? expires_in Cache-Control max-age private public CDN 共有キャッシュ proxy_cache Set-Cookie 個人情報',
      'Rails.cache fetch キー 有効期限 expires_in バージョン cache_version touch after_commit delete フラグメントキャッシュ cacheヘルパー Redis redis_cache_store 無効化',
      '書き戻し 競合 順序 古い値 削除 無効化 コミット 受付の判定 定員 BookingIntake with_lock 最新の値',
      'キャッシュスタンピード thundering herd race_condition_ttl 集中 定期実行 ジッター ウォームアップ 有効期限をずらす',
      'Redis 停止 障害 タイムアウト read_timeout Rails.error エラーレポーター rate_limit Sidekiq maxmemory maxmemory-policy allkeys-lru noeviction OOM セッション',
    ],
    sources: [
      ['Railsのキャッシュ（Railsガイド）', 'https://guides.rubyonrails.org/caching_with_rails.html#low-level-caching-using-rails-cache'],
      ['fresh_whenと条件付きのGET', 'https://guides.rubyonrails.org/caching_with_rails.html#conditional-gets'],
      ['ビューの一部をキャッシュする', 'https://guides.rubyonrails.org/caching_with_rails.html#fragment-caching'],
      ['RedisCacheStoreの設定', 'https://guides.rubyonrails.org/caching_with_rails.html#activesupport-cache-rediscachestore'],
      ['fetchとrace_condition_ttl', 'https://api.rubyonrails.org/v8.1/classes/ActiveSupport/Cache/Store.html#method-i-fetch'],
      ['Railsのエラーレポーター', 'https://guides.rubyonrails.org/error_reporting.html'],
      ['HTTPキャッシュ（MDN）', 'https://developer.mozilla.org/ja/docs/Web/HTTP/Guides/Caching'],
      ['Cache-Controlヘッダー（MDN）', 'https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Cache-Control'],
      ['Nginxがキャッシュするレスポンスの条件', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache_valid'],
      ['Redisのmaxmemory-policy', 'https://redis.io/docs/latest/develop/reference/eviction/'],
      ['SidekiqでRedisを使うときの設定', 'https://github.com/sidekiq/sidekiq/wiki/Using-Redis'],
    ],
    review: ['13/1', '31/3', '43/1', '61/0'],
    environment:
      'Rails 8.1.2、MySQL 8.4、Redis 8、Nginx 1.30.6をローカル環境で動かして記録しました。時刻は固定した値です。ブラウザの動作は、max-ageとETagの仕様に従う小さなプログラムで再現しました。処理が重なる順序と、20件のリクエストが重なる状態は、毎回同じ結果になるように制御しています。Redisが停止したときの表示時間は1回の測定で、0.2秒単位に丸めています。',
    checked,
  },
  {
    id: '64',
    nav: 'キャパシティの見積もり',
    part: measurePart,
    title: '次の募集に必要なサーバー台数を見積もる',
    intro:
      '7月10日の受付開始に必要なサーバーの台数を決めます。1台で処理できる申し込みの件数を負荷試験で調べ、必要な台数を計算します。1台停止した場合と、予想より多くの人が申し込んだ場合の対策も、効果とコストで比べます。',
    sections: ['負荷試験', '台数の計算', '1台停止時の余裕', 'レート制限と縮退運転', '対策の比較'],
    terms: [
      '負荷試験 ロードテスト 性能試験 スループット キャパシティ 処理能力 オープンモデル クローズドモデル k6 JMeter 上限 ボトルネック CPU スレッド 行ロック',
      '台数 見積もり キャパシティプランニング ピーク 集中 アクセスログ uniq 接続数 max_connections 最初の10秒',
      '冗長化 N+1構成 故障 停止 ヘルスチェック Auto Scaling オートスケーリング スケジュール スケールアウト 過負荷 カスケード障害',
      'レート制限 流量制限 limit_req limit_req_zone burst 429 Retry-After 縮退運転 機能縮小 優先度 共有キャッシュ proxy_cache_use_stale proxy_cache_lock 待合室 先着順 Nginx',
      'コスト 費用 料金 比較 増設 スケールアウト 構成 作業時間 リハーサル セール',
    ],
    sources: [
      ['オープンモデルとクローズドモデル（k6）', 'https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/'],
      [
        '負荷試験で上限を調べる（Google SRE Book）',
        'https://sre.google/sre-book/addressing-cascading-failures/#xref_cascading-failure_testing',
      ],
      [
        '処理を減らして重要な機能を続ける（Google SRE Book）',
        'https://sre.google/sre-book/addressing-cascading-failures/#xref_cascading-failure_load-shed-graceful-degredation',
      ],
      ['Nginxのlimit_req', 'https://nginx.org/en/docs/http/ngx_http_limit_req_module.html'],
      ['Nginxのproxy_cache_use_stale', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache_use_stale'],
      ['Nginxのproxy_cache_lock', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache_lock'],
      [
        'ALBのヘルスチェックの設定',
        'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html',
      ],
      [
        '時刻を指定して台数を増やす（EC2 Auto Scaling）',
        'https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-scheduled-scaling.html',
      ],
    ],
    review: ['50/1', '52/3', '57/0', '59/2', '63/0'],
    environment:
      'Rails 8.1.2、Puma 7.2.0、MySQL 8.4、Nginx 1.30.6を4コアのPCで動かし、1回測定しました。会員サービスの代わりに、0.24秒後にレスポンスを返すサーバーを使い、途中で満員にならないように定員を増やしています。実際の値は、PCの性能や同時に動いているプログラムによって変わります。台数とコストの計算はシミュレーションで、申し込みの届き方、処理時間、料金、作業時間は仮定した値です。',
    checked,
  },
]

export const measureTerms: Term[] = [
  [
    'パーセンタイル',
    '値を小さい順に並べ、端から何%の位置にあるかで選んだ値です。95パーセンタイル（p95）なら、全体の95%がその値以下です。',
    '59/0',
  ],
  ['SLI', 'サービスの品質を測る指標です。申し込みの成功率や、2秒以内にレスポンスを返した割合などを使います。', '59/1'],
  ['SLO', 'SLIについて、どの期間にどの水準を守るかを決めた目標です。「28日間の成功率を99.5%以上にする」のように書きます。', '59/1'],
  ['エラーバジェット', 'SLOを守りながら許容できる失敗の量です。SLOが99.5%なら、残りの0.5%に当たります。', '59/2'],
  ['バーンレート', 'エラーバジェットを使う速さです。対象の期間でちょうど使い切る速さを1とします。', '59/3'],
  ['メトリクス', '多くのリクエストを集計した数値です。リクエスト数、エラー率、レスポンスタイムのp95などがあります。', '60/0'],
  ['トレース', '1つのリクエストで実行した処理を、開始時刻、かかった時間、親子関係と一緒に記録したものです。', '60/0'],
  ['スパン', 'トレースの中の一つひとつの処理です。SQLの実行やビューの描画などに当たります。', '60/0'],
  ['プロファイラー', '処理のどこで時間やメモリを使っているかを調べるツールです。一定の間隔で実行中の行を調べる方法などがあります。', '60/2'],
  ['eager loading（関連付け）', '関連データを、使う前にまとめて読み込むことです。一覧の行ごとにSQLが実行されるのを防ぎます。', '61/0'],
  ['クエリキャッシュ', '1つのリクエストを処理している間、SELECTの結果をメモリに保持し、同じSQLには保持した結果を返すRailsの仕組みです。', '61/0'],
  ['実行計画', 'データベースがSQLを実行するために、どのインデックスを使い、どの順番で読むかを決めたものです。', '62/0'],
  ['カバリングインデックス', '検索に必要な値がすべて含まれていて、テーブルの行を読まずに結果を返せるインデックスです。', '62/1'],
  ['カーソル', '一覧をどこまで取得したかを表す値です。次のページはこの値の続きから取得します。', '62/2'],
  ['redoログ', 'MySQLが異常終了した後に、コミット済みの変更を復元するための記録です。', '62/3'],
  ['キャッシュ', '取得したデータや計算した結果を保存し、次に必要になったときに再利用する仕組みです。', '63/0'],
  ['ETag', 'レスポンスの内容を識別する値です。ブラウザが保存したページと同じ内容かどうかを、本文を送らずに判定できます。', '63/0'],
  [
    'キャッシュスタンピード',
    'キャッシュの有効期限が切れたときに、同時に届いた多くのリクエストが同じ計算を始めることです。',
    '63/3',
  ],
  ['スループット', '一定の時間に処理できる件数です。1秒に処理したリクエスト数などで表します。', '64/0'],
  ['キャパシティ', 'レスポンスタイムや成功率の目標を守りながら処理できる量の上限です。', '64/0'],
  [
    '負荷試験',
    '多くのリクエストを送り、処理できる量の上限と、上限を超えたときの動作を調べるテストです。',
    '64/0',
  ],
  [
    '縮退運転',
    '負荷が高い間だけ一部の機能を止めたり表示の更新を減らしたりして、重要な処理を続けることです。',
    '64/3',
  ],
]
