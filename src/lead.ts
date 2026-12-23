import type { LessonInfo, Term } from './lesson'

export const leadPart = 'チームの開発をリードする'
export const lead: LessonInfo[] = [
  {
    id: '71',
    nav: '既存コードの調査',
    part: leadPart,
    title: '既存の仕様を読み解く',
    intro:
      '主催者から「開催レポートの人数が名簿と合わない」と連絡がありました。作った担当者はもうチームにいません。変更履歴とテストを使って今の動作を調べ、残す動作と直す不具合を分けましょう。',
    sections: ['変更履歴と聞き取り', '仕様化テスト', '技術的負債のコスト', 'リファクタリング'],
    terms: [
      'git blame git log -S git show コミットメッセージ 履歴 前任者 引き継ぎ 仕様書がない レガシーコード 聞き取り ヒアリング',
      'characterization test 仕様化テスト 特性テスト Coverage カバレッジ 分岐 網羅率 境界値 UTC タイムゾーン DATE Date.current',
      '技術的負債 リファクタリング 見積もり 損益分岐 書き直し リライト 作り直し コスト',
      'リファクタリング 小さな手順 コミットを分ける 書き直し テストの失敗 期待値 プルリクエスト レビュー',
    ],
    sources: [
      ['git blame', 'https://git-scm.com/docs/git-blame'],
      ['git logの-Sオプション', 'https://git-scm.com/docs/git-log#Documentation/git-log.txt--Sstring'],
      ['仕様化テスト', 'https://michaelfeathers.silvrback.com/characterization-testing'],
      ['RubyのCoverage', 'https://docs.ruby-lang.org/en/3.4/Coverage.html'],
      ['MySQLのDATE関数', 'https://dev.mysql.com/doc/refman/8.4/en/date-and-time-functions.html#function_date'],
      ['技術的負債', 'https://martinfowler.com/bliki/TechnicalDebt.html'],
      ['リファクタリング', 'https://refactoring.com/'],
    ],
    review: ['5/1', '14/0', '17/0', '25/3', '41/3'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4で実行した記録です。コミットの日付と作者、問い合わせ、主催者の答えは架空の事例ですが、git blameとgit logの出力は、教材用に作ったリポジトリで実行した結果です。変更にかかった時間と見積もりは仮の値です。',
    checked: '2026年12月22日',
  },
  {
    id: '72',
    nav: 'データの分離',
    part: leadPart,
    title: '主催者ごとにデータを分離する',
    intro:
      '天体観測会を主催する団体から「受付担当にも名簿を見せたい」と相談がありました。このアプリは別の団体も使っています。2つの団体の担当者で同じ操作を試し、画面、CSV、ジョブ、キャッシュ、集計のどこに別の団体のデータが混ざるかを調べましょう。',
    sections: ['団体ごとの権限', '画面以外の経路', '書き忘れの防止', '既存データの移行'],
    terms: [
      'organizations memberships 組織 団体 テナント マルチテナント 認可 権限 IDOR 担当者 共有アカウント has_many through',
      'CSV ジョブ キャッシュ キー 集計 ランキング 情報漏えい テナント分離 テスト grep WeeklyDigestJob',
      'default_scope unscoped CurrentAttributes Current 複合外部キー 参照整合性 関連付け CI lint restrict_fk_on_non_standard_key',
      'バックフィル organization_id NOT NULL 段階的なマイグレーション 権限の比較 所属 退会',
    ],
    sources: [
      ['Railsガイドの関連付け', 'https://guides.rubyonrails.org/association_basics.html'],
      ['Railsのdefault_scope', 'https://api.rubyonrails.org/classes/ActiveRecord/Scoping/Default/ClassMethods.html#method-i-default_scope'],
      ['RailsのCurrentAttributes', 'https://api.rubyonrails.org/classes/ActiveSupport/CurrentAttributes.html'],
      ['Railsの複合外部キー', 'https://api.rubyonrails.org/classes/ActiveRecord/ConnectionAdapters/SchemaStatements.html#method-i-add_foreign_key'],
      ['MySQLの外部キーの条件', 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html'],
      ['OWASPのアクセス制御の不備', 'https://owasp.org/Top10/2021/A01_2021-Broken_Access_Control/'],
    ],
    review: ['13/1', '39/1', '56/2', '63/1', '71/1'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4で実行した記録です。団体、イベント、予約は教材用のデータです。キャッシュにはメモリに保存するストアを使い、メールは外部へ送信していません。',
    checked: '2026年12月22日',
  },
  {
    id: '73',
    nav: 'システムの分割',
    part: leadPart,
    title: 'システム分割の利点とコストを比較する',
    intro:
      '写真クラブからはデータベースを分ける要望が、チームからは決済を別のサービスに分ける提案が出ました。同じ仕様変更を3つの構成に加え、変更する場所、途中で失敗したときに残る状態、停止する時間と料金を比べて、分けるかどうかを決めましょう。',
    sections: ['モジュールへの分割', 'サービス間の連携', '可用性と運用コスト', 'ADRと分割の順番'],
    terms: [
      'module モジュール モジュラーモノリス マイクロサービス 名前空間 private_constant Packwerk 境界 Billing 返金 デプロイの順番',
      'connects_to 複数データベース disable_joins JOIN 結果整合性 アウトボックスパターン 分散トランザクション HTTP API refund_requests',
      '可用性 SLO 停止時間 サーバーの料金 コスト マイグレーション バックアップ マルチテナント 団体ごとのデータベース レプリカ',
      'ADR Architecture Decision Record 設計記録 意思決定 撤退 中止の条件 段階的な分割 見直す条件',
    ],
    sources: [
      ['Rubyのprivate_constant', 'https://docs.ruby-lang.org/en/3.4/Module.html#method-i-private_constant'],
      ['Packwerk', 'https://github.com/Shopify/packwerk'],
      ['Railsの複数データベース', 'https://guides.rubyonrails.org/active_record_multiple_databases.html'],
      ['モジュラーモノリスから始める考え方', 'https://martinfowler.com/bliki/MonolithFirst.html'],
      ['結果整合性', 'https://www.allthingsdistributed.com/2008/12/eventually_consistent.html'],
      ['ADR', 'https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions'],
    ],
    review: ['44/2', '46/0', '59/1', '64/4', '72/3'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0、RSpec 3.13、MySQL 8.4で実行した記録です。決済サービスは別のプロセスで起動し、外部の決済サービスには接続していません。停止する時間と料金は仮の値による計算、ADRは架空の事例です。',
    checked: '2026年12月22日',
  },
  {
    id: '74',
    nav: 'アップグレード',
    part: leadPart,
    title: 'RubyとRailsを段階的にアップグレードする',
    intro:
      '予約サービスで使っているRails 8.1のサポート期限が近づきました。脆弱性、非推奨の警告、Rubyのバージョン、設定のデフォルト値を調べ、何をどの順番で更新し、問題が起きたらどう戻すかを決めましょう。',
    sections: ['サポート期限と脆弱性', '非推奨の警告', '環境ごとのRuby', '設定のデフォルト値', '順番とロールバック'],
    terms: [
      'EOL end of life サポート期限 保守期限 セキュリティ修正 脆弱性 CVE bundler-audit bundle-audit Gemfile.lock パッチ libvips Active Storage',
      'deprecated deprecation 非推奨 警告 mb_chars truncate_bytes update_all distinct disallowed_deprecation report_deprecations bundle outdated 依存関係',
      'Ruby 3.4 csv bundled gem デフォルトgem LoadError inspect .ruby-version rbenv CI マトリックス 互換性',
      'load_defaults new_framework_defaults app:update belongs_to after_commit attr_readonly initializers 既定値',
      'cookies_rotations Cookie 暗号化 鍵 SHA-1 SHA-256 ローテーション ロールバック 切り戻し 段階的 キャッシュ',
    ],
    sources: [
      ['Railsのサポート期限', 'https://rubyonrails.org/maintenance'],
      ['Rubyのサポート期限', 'https://www.ruby-lang.org/en/downloads/branches/'],
      ['CVE-2026-66066の説明', 'https://rubysec.com/advisories/CVE-2026-66066/'],
      ['Railsのアップグレードガイド', 'https://guides.rubyonrails.org/upgrading_ruby_on_rails.html'],
      ['非推奨の警告の設定', 'https://guides.rubyonrails.org/configuring.html#config-active-support-disallowed-deprecation'],
      ['Ruby 3.4のリリースノート', 'https://www.ruby-lang.org/en/news/2024/12/25/ruby-3-4-0-released/'],
      ['load_defaultsで変わる設定', 'https://guides.rubyonrails.org/configuring.html#versioned-default-values'],
      ['Cookieの鍵のローテーション', 'https://guides.rubyonrails.org/upgrading_ruby_on_rails.html#key-generator-digest-class-change-requires-a-cookie-rotator'],
    ],
    review: ['12/1', '19/0', '57/1', '58/2', '71/1'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、bundler-audit 0.9.3、MySQL 8.4で実行した記録です。名札のスクリプトだけはRuby 3.3.0でも実行しました。サポート期限と脆弱性の情報は、2026年12月22日に公式ページとRubySecで確認した内容です。作業の期間は仮の値です。',
    checked: '2026年12月22日',
  },
  {
    id: '75',
    nav: 'タスクの分割',
    part: leadPart,
    title: '依頼をチームのタスクに分割する',
    intro:
      '天体観測会の主催者から、キャンセルで空いた席の相談が届きました。主催者に聞いて案を比べ、試作で見積もりの幅を狭め、開催日に合わせて作業の順番と範囲を決めます。途中で遅れたときに、何を減らし、誰に何を伝えるかも考えましょう。',
    sections: ['目的と代替案', '試作と見積もり', '依存関係と担当', '進捗と計画の見直し'],
    terms: [
      '要件 ヒアリング 聞き取り 目的 代替案 開発しない 関係者 ステークホルダー キャンセル待ち 依頼 要望',
      '見積もり 三点見積もり スパイク 試作 プロトタイプ 不確実性 確率 モンテカルロ 分布 waitlist_entries holding_seat',
      '依存関係 クリティカルパス ガントチャート 担当 優先順位 中止 撤退 条件 スケジュール 日程 人を増やす ブルックスの法則',
      '進捗 進み具合 遅れ 報告 8割 スコープ 範囲を減らす 見直し 主催者への連絡 メール 期限',
    ],
    sources: [
      ['見積もりを使う目的', 'https://martinfowler.com/bliki/PurposeOfEstimation.html'],
      ['スパイク', 'https://www.jamesshore.com/v2/books/aoad2/spike_solutions'],
      ['見積もりの幅が狭まる条件', 'https://www.construx.com/books/the-cone-of-uncertainty/'],
      ['クリティカルパス', 'https://www.atlassian.com/work-management/project-management/critical-path-method'],
    ],
    review: ['1/0', '17/1', '46/0', '57/1', '74/0'],
    environment:
      '席の案内の試作は、Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4で実行した記録です。依頼、主催者の答え、作業の日数、8月4日の進み具合は架空の事例です。確率は、3つの日数を結んだ三角形の分布から日数を選び、2,000回計算して求めました。',
    checked: '2026年12月23日',
  },
  {
    id: '76',
    nav: '設計レビュー',
    part: leadPart,
    title: '設計をレビューして後輩に引き継ぐ',
    intro:
      '席の案内の設計案が2つに分かれました。差分、テストの結果、SQLを開いて主張を1つずつ確認し、案を決めます。続けて後輩のプルリクエストをレビューし、問い合わせを一緒に調べ、公開する週のオンコールを引き継ぎます。相手が次から自分で判断できる伝え方を考えましょう。',
    sections: ['意見が割れた設計', '指摘と提案', '後輩との調査', 'オンコールの引き継ぎ'],
    terms: [
      '設計レビュー デザインレビュー 根拠 事実 評価 好み 主張 仮予約 held 案内 waitlist_entries seats_taken トレードオフ 決定 ADR',
      'レビューコメント プルリクエスト 指摘 提案 質問 nit must LGTM 承認 マージ grep holding_seat 往復',
      '後輩 新人 育成 ペア ペアプログラミング 問い合わせ 確認メールが届かない outbound_messages failed 調査 手順 相談 エスカレーション',
      'オンコール 当番 引き継ぎ ハンドオフ 引き継ぎ文 手順書 ランブック 409 正常なときの動作 ステージング ERROR 1054 Unknown column UTC',
    ],
    sources: [
      ['コードレビューの基準（事実と好みの扱い）', 'https://google.github.io/eng-practices/review/reviewer/standard.html'],
      ['コードレビューのコメントの書き方', 'https://google.github.io/eng-practices/review/reviewer/comments.html'],
      ['コメントの種類を示す書き方', 'https://conventionalcomments.org/'],
      ['ペアプログラミングの進め方', 'https://martinfowler.com/articles/on-pair-programming.html'],
      ['オンコールを始める前の練習', 'https://sre.google/sre-book/accelerating-sre-on-call/'],
      ['オンコールの体制と引き継ぎ', 'https://sre.google/workbook/on-call/'],
    ],
    review: ['17/2', '44/2', '46/3', '65/2', '73/3', '75/1'],
    environment:
      '設計案の差分、レビュー中の差分、SQLの結果は、Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、MySQL 8.4で実行した記録です。テストは定員1人のイベントで実行し、申し込みのSQLを記録するときだけ、空席が残るように定員を2人にしました。予約、問い合わせ、レビューのやり取り、引き継ぎ文の状況は架空の事例です。レビューでは、コメントと修正の1往復に1営業日かかると仮定しました。',
    checked: '2026年12月23日',
  },
  {
    id: '77',
    nav: 'キャンセル待ち',
    part: leadPart,
    title: 'キャンセル待ち機能を本番に導入する',
    intro:
      '伊藤さんがキャンセルした席を次の人が承諾するまで、マージした席の案内を通して動かします。順番と返事の期限、同時の操作、段階的なデプロイ、障害からの復旧では、ここまでの章で学んだ方法から使うものを選びましょう。公開した後に効果を調べ、次に何を変えるかを主催者と決めます。',
    sections: ['順番と返事の期限', '同時の操作', '段階的なデプロイ', '障害と復旧', '効果の確認'],
    terms: [
      'waitlist waitlist_entries offered_until キャンセル待ち 順番 期限 期限切れ 仮予約 残席数 満席 二重登録 check_seat_for offer_free_seats 案内 承諾',
      '競合 同時 行ロック FOR UPDATE with_lock reload デッドロック Deadlocked インデックス イベントの行 定員 レースコンディション',
      'デプロイ マイグレーション 機能フラグ フィーチャーフラグ フィーチャートグル waitlist_enabled バージョン 混在 ロールバック 手順 公開 NoMethodError',
      '復旧 障害 配信サービス 停止 再送 attempts outbound_messages 期限を延ばす 強制終了 トランザクション SIGKILL オンコール',
      '効果 検証 測定 指標 報告 主催者 設定 自動 期限切れの処理 振り返り 次の判断',
    ],
    sources: [
      ['FOR UPDATE による行ロック', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html'],
      ['SQLごとに取得するロック', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html'],
      ['Railsの with_lock', 'https://api.rubyonrails.org/classes/ActiveRecord/Locking/Pessimistic.html'],
      ['前のバージョンと互換性を保つ変更', 'https://martinfowler.com/bliki/ParallelChange.html'],
      ['デプロイと機能の公開を分ける方法', 'https://martinfowler.com/articles/feature-toggles.html'],
      ['公開した後に見る指標', 'https://sre.google/workbook/canarying-releases/'],
    ],
    review: ['32/1', '35/2', '36/0', '45/2', '57/4', '58/3', '68/2', '76/0'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、MySQL 8.4で実行した記録です。イベントの定員は1人にし、2人がキャンセルする場面は2人、効果の確認は3人にしました。同時の操作は、2つの処理のSQLを1つずつ交互に発行しています。配信サービスは、停止と復旧を再現した架空のサーバーです。キャンセルの時刻、返事までの時間、負荷試験の結果、主催者とのやり取りは架空の事例です。',
    checked: '2026年12月23日',
  },
  {
    id: '78',
    nav: '在庫と承認',
    part: leadPart,
    title: '別の業務に設計の判断を当てはめる',
    intro:
      '通販サイトで在庫を確保する処理と、社内の経費申請を承認する処理は、どちらも予約サービスのコードを参考にして作られました。公開する前に、予約、在庫、承認のそれぞれで2つの操作を重ねて実行し、そのまま使える方法と、業務ごとに決め直す仕様に分けます。最後に、自分が担当しているアプリの機能を1つ選び、同じ問題が起きないかを調べましょう。',
    sections: ['商品在庫の引き当て', '社内申請の承認', '共通する条件と業務ごとの違い', '自分のアプリの確認'],
    terms: [
      '在庫 引き当て 引当 商品 注文 倉庫 棚卸し 入荷待ち on_hand allocated backordered 行ロック FOR UPDATE デッドロック 冪等キー ユニークインデックス 二重注文',
      '承認 申請 ワークフロー 稟議 経費 差し戻し 代理承認 楽観的ロック lock_version StaleObjectError 期限 画面を開いた後の変更',
      '同時更新 競合 レースコンディション 行ロック 楽観的ロック 守る条件 仕様 業務 比較 共通ライブラリ 予約 在庫 承認',
      '確認 点検 チェックリスト SQL HAVING NOT EXISTS EXPLAIN grep 同時実行のテスト 重複 上限 期限切れ 未送信 マイグレーション 自分のアプリ',
    ],
    sources: [
      ['Railsの楽観的ロック', 'https://api.rubyonrails.org/classes/ActiveRecord/Locking/Optimistic.html'],
      ['デッドロックを減らす方法', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-deadlocks-handling.html'],
      ['Idempotency-Key ヘッダーの仕様案', 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'],
      ['Shopifyが区別している在庫の個数', 'https://shopify.dev/docs/apps/build/inventory-management-apps'],
      ['画面を開いてから保存するまでの競合', 'https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html'],
      ['EXPLAIN の結果の読み方', 'https://dev.mysql.com/doc/refman/8.4/en/explain-output.html'],
    ],
    review: ['32/3', '35/1', '36/0', '45/1', '46/0', '68/3', '73/0', '77/1'],
    environment:
      'Ruby 3.4.8、Rails 8.1.2、RSpec 3.13、rspec-rails 8.0.2、MySQL 8.4で実行した記録です。通販サイトと経費申請は架空の業務で、この章のために作った小さなコードで実行しています。同時の操作は、2つの処理のSQLを1つずつ交互に発行しました。経費申請の日時は2027年9月に設定しています。条件に反する行を探すSQLは、問題のある行を入れた練習用のデータベースで実行しました。',
    checked: '2026年12月23日',
  },
]
export const leadTerms: Term[] = [
  ['仕様化テスト', '今のコードの出力を期待値にして、今の動作を記録するテストです。正しい仕様が分からないコードを変更する前に書きます。', '71/1'],
  ['リファクタリング', '動作を変えずに、コードの構造を整理することです。', '71/2'],
  ['技術的負債', '後の変更で余分な作業が必要になる設計やコードです。', '71/2'],
  ['マルチテナント', '1つのアプリとデータベースを複数の団体や会社で使い、それぞれのデータを分ける構成です。', '72/0'],
  ['モジュラーモノリス', '1つのアプリの中をモジュールに分け、外から呼び出せるメソッドを決める構成です。デプロイは1つのアプリとして行います。', '73/0'],
  ['結果整合性', '複数の場所に保存したデータの一時的な食い違いを許し、最終的に一致させる方式です。', '73/1'],
  ['非推奨', '今は使えるが、将来のバージョンで削除される予定の機能です。Railsでは、使うと警告が出力されます。', '74/1'],
  ['スパイク', '分からないことを1つ決め、それを調べるために短い時間で行う試作です。書いたコードは捨てます。', '75/1'],
  ['クリティカルパス', '前の作業が終わるのを待つ関係をたどったとき、合計の日数がいちばん長くなる作業の並びです。この中の作業が延びると、全体も延びます。', '75/2'],
  ['キャンセル待ち', '満席のイベントに登録しておき、席が空いたら、登録した順番に案内を受ける仕組みです。期限までに承諾すると予約できます。', '77/0'],
  ['在庫の引き当て', '注文を受け付けるときに、商品の個数をその注文の分として確保することです。販売できる個数は、倉庫にある個数から引き当て済みの個数を引いて計算します。', '78/0'],
  ['ADR', '設計の決定を、状況、理由、採用しなかった案と一緒に1件ずつ残す文書です。Architecture Decision Recordの略です。', '73/3'],
]
