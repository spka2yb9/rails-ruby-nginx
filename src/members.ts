export const memberPart = '本人と主催者の操作を分ける'
const rails = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/'
const owasp = 'https://cheatsheetseries.owasp.org/cheatsheets/'
const security = ['Railsのセキュリティ対策', rails + 'security.html']
const auth = ['認可の設計と注意点（OWASP）', owasp + 'Authorization_Cheat_Sheet.html']
const query = ['Active Recordでレコードを検索する', rails + 'active_record_querying.html']
const tests = [
  'RSpecのリクエストスペック',
  'https://rspec.info/features/8-0/rspec-rails/request-specs/request-spec/',
]
export const members = [
  {
    id: '12',
    part: memberPart,
    nav: 'ログイン',
    title: 'ログインしたユーザーを識別する',
    intro:
      '青木さんはスマートフォンとパソコンで予約を確認しています。片方でログアウトすると、もう片方でもログインし直す必要があるでしょうか。',
    sections: ['認証とパスワード', 'Cookieとセッション', 'ログアウトとパスワード再設定'],
    terms: [
      '認証 ログイン 本人確認 アカウント 会員 会員ID has_secure_password bcrypt ハッシュ化 authenticate_by',
      'CookieStore CSRF トークン reset_session セッション 有効期限',
      'パスワード再設定 ログアウト 失効 外部キー delete_all NULL',
    ],
    sources: [
      security,
      ['has_secure_passwordの仕様', api + 'v8.1.2/classes/ActiveModel/SecurePassword/ClassMethods.html'],
      ['コントローラーでセッションを使う', rails + 'action_controller_overview.html'],
      [
        'RailsのCSRF対策（protect_from_forgery）',
        api + 'v8.1.2/classes/ActionController/RequestForgeryProtection/ClassMethods.html',
      ],
      ['CollectionProxyのdelete_all', api + 'classes/ActiveRecord/Associations/CollectionProxy.html'],
      ['Relationのdelete_all', api + 'classes/ActiveRecord/Relation.html'],
      ['パスワード再設定の注意点（OWASP）', owasp + 'Forgot_Password_Cheat_Sheet.html'],
    ],
  },
  {
    id: '13',
    part: memberPart,
    nav: '予約の閲覧権限',
    title: '他人の予約を見せない',
    intro:
      '同じ予約のURLを、本人、別の参加者、主催者がそれぞれ開きます。誰に何を返すかを、画面とRailsのレスポンスで確認しましょう。',
    sections: ['操作ごとの権限', '検索範囲を絞る', 'アクセス拒否のテスト'],
    terms: [
      '認可 権限 本人 主催者 ロール 認証 401 404',
      '関連 find before_action params IDOR スコープ アクセス制御',
      '直接 URL RSpec 変更 PATCH 204 名簿',
    ],
    sources: [auth, ['Active Recordの関連付け', rails + 'association_basics.html'], query, tests],
  },
  {
    id: '14',
    part: memberPart,
    nav: '締め切りの判定',
    title: '締め切りを仕様にする',
    intro:
      '主催者から「前日の18時で変更を締め切りたい」と連絡が来ました。ちょうど18時に届いた変更を受け付けるかどうかを、実装する前に決めます。',
    sections: ['締め切りの仕様', 'Rubyで境界値を比較', '時刻を固定するテスト'],
    terms: [
      '時刻 日付 タイムゾーン JST UTC I18n Time.zone 日本語',
      '不等号 境界値 比較 now closes_at 期限 Ruby',
      'travel_to Time.current テスト 直前 直後 固定 409',
    ],
    sources: [
      ['travel_toなどのテストヘルパー', api + 'v8.1.2/classes/ActiveSupport/Testing/TimeHelpers.html'],
      ['Railsのタイムゾーン', api + 'classes/ActiveSupport/TimeZone.html'],
      ['Railsの国際化（I18n）', rails + 'i18n.html'],
      ['RubyのTimeクラス', 'https://docs.ruby-lang.org/en/3.4/Time.html'],
    ],
  },
  {
    id: '15',
    part: memberPart,
    nav: '変更とキャンセル',
    title: '予約の変更とキャンセルを記録する',
    intro:
      '名前を訂正してから、予約をキャンセルします。空いた席にもう一度申し込むと、予約番号と名簿はどうなるでしょうか。',
    sections: ['予約のステータス', 'トランザクションと変更履歴', '再申し込みの実行記録'],
    terms: [
      '更新 削除 キャンセル 取り消し 状態 ステータス 遷移 名簿 UPDATE',
      'トランザクション ロールバック 変更履歴 アトミック 例外 raise with_lock 更新',
      '再申し込み 二重 予約番号 スコープ RSpec',
    ],
    sources: [
      ['Active RecordのCRUD', rails + 'active_record_basics.html'],
      ['Railsのトランザクション', api + 'classes/ActiveRecord/Transactions/ClassMethods.html'],
      ['Active Recordの悲観的ロック', api + 'classes/ActiveRecord/Locking/Pessimistic.html'],
      query,
    ],
  },
  {
    id: '16',
    part: memberPart,
    nav: '個人情報の保護',
    title: '参加者の個人情報を守る',
    intro:
      '「双眼鏡を借りたい」と書いたメモは、誰が読めるのでしょうか。予約テーブル、受付の名簿、サーバーのログを順番に調べます。',
    sections: ['個人情報の保存先とログ', 'SQLインジェクションとXSS', 'レート制限', '保存期間と削除'],
    terms: [
      'ログ フィルター filter_parameters マスキング 個人情報 監査',
      'SQLインジェクション XSS クロスサイトスクリプティング CSRF エスケープ SQL プレースホルダー',
      'レート制限 rate_limit 429 負荷 キャッシュ',
      '暗号化 復号 保存期間 保持期間 削除 バックアップ 鍵 監査ログ',
    ],
    sources: [
      security,
      ['ParameterFilterの仕様', api + 'v8.1.2/classes/ActiveSupport/ParameterFilter.html'],
      ['Railsのrate_limit', api + 'classes/ActionController/RateLimiting/ClassMethods.html'],
      ['Active Recordの暗号化', rails + 'active_record_encryption.html'],
      ['ログに残す情報の選び方（OWASP）', owasp + 'Logging_Cheat_Sheet.html'],
    ],
  },
  {
    id: '17',
    part: memberPart,
    nav: 'コードレビュー',
    title: '変更を小さく分けてレビューする',
    intro:
      '締め切りと名簿に関する2つの変更のレビューを依頼されました。差分とテストの失敗を読み、どちらを先に修正するかをチームに伝えます。',
    sections: ['Gitの差分', 'テストの種類とCI', 'レビューと見積もり'],
    terms: [
      'Git git log git diff staged ステージングエリア コミット 追加 削除 履歴',
      'CI 継続的インテグレーション RSpec モデルスペック リクエストスペック システムスペック spec 自動テスト 回帰',
      'レビュー 分割 変更 提案 優先度 見積もり 障害',
    ],
    sources: [
      ['git logのリファレンス', 'https://git-scm.com/docs/git-log'],
      ['git diffのリファレンス', 'https://git-scm.com/docs/git-diff'],
      ['Railsアプリのテスト', rails + 'testing.html'],
      tests,
    ],
  },
]
export const memberTerms = [
  ['認証', 'リクエストを送った人がどのアカウントのユーザーかを確認することです。', '12/0'],
  [
    'ハッシュ化',
    '元の値を逆算できない値に変換する処理です。パスワードはハッシュ化した値を保存します。',
    '12/0',
  ],
  ['Cookie', 'ブラウザが保存し、送信先などの条件が合うリクエストに付けて送る小さなデータです。', '12/1'],
  [
    'セッション',
    '複数のリクエストの間で情報を引き継ぐ仕組みです。第12章ではログイン記録のIDを引き継ぎます。',
    '12/1',
  ],
  ['認可', '誰がどの対象に何をしてよいかを決め、操作を許可するかどうかを判断することです。', '13/0'],
  [
    'タイムゾーン',
    '時刻がUTC（協定世界時）から何時間ずれるかを地域ごとに定めた規則です。日本標準時はUTCより9時間進んでいます。',
    '14/0',
  ],
  [
    '境界値',
    'その前後で判定が切り替わる値です。たとえば18時が締め切りなら、18時ちょうどの時刻もテストします。',
    '14/1',
  ],
  ['監査ログ', '誰がいつ何にどんな操作をしたかを後から調べるための記録です。', '16/0'],
  ['CSRF', 'ログイン中のユーザーのブラウザに、別のサイトから本人が意図しない操作をさせる攻撃です。', '8/0'],
  ['レート制限', '一定の時間内に受け付けるリクエストの数に上限を設けることです。', '16/2'],
  ['差分', '変更前と変更後で、追加した行や削除した行などの違いを示したものです。', '17/0'],
  [
    '継続的インテグレーション（CI）',
    '小さな変更をこまめに統合し、自動でテストなどを実行して問題を早く見つける開発手法です。',
    '17/1',
  ],
]
