import { windowsTerms } from './windows'
import { noticesTerms } from './notices'
import { waitingTerms } from './waiting'
import { rolloutTerms } from './rollout'
import { measureTerms } from './measure'
import { incidentTerms } from './incident'
import { leadTerms } from './lead'
import { capacityTerms } from './capacity'
import { investigationTerms } from './investigation'
import { memberTerms } from './members'
import { serverTerms } from './servers'

const rails = 'https://guides.rubyonrails.org/'
const started = ['Railsで最初のアプリを作る', rails + 'v8.1/getting_started.html']
const routes = ['Railsのルーティング', rails + 'routing.html']
const views = ['Action ViewとERBテンプレート', rails + 'action_view_overview.html']
const forms = ['フォームヘルパーの使い方', rails + 'form_helpers.html']
const querying = ['Active Recordでレコードを検索する', rails + 'active_record_querying.html']
const testing = ['Railsアプリのテスト', rails + 'testing.html']
const page = '募集ページを初めて開く'
const booking = '最初の予約を受け付ける'

export const first = [
  {
    id: '1',
    part: page,
    nav: '最初の相談',
    title: '誰のために何を作るか決める',
    intro: '主催者から届いた相談を読み、参加を考えている人にまず何を見せるかを決めましょう。',
    sections: ['依頼の読み方', '受け入れ条件を書く'],
    terms: ['要件定義 仕様 ユーザー スコープ イベント 募集範囲', '合意 受入条件 仕様 相談 モック 見本 先送り'],
    sources: [
      ['見出しで情報の構造を伝える（W3C）', 'https://www.w3.org/WAI/tutorials/page-structure/headings/'],
      started,
    ],
    environment: 'この章の依頼と合意した内容は、教材用に作った架空の事例です。',
  },
  {
    id: '2',
    part: page,
    nav: 'アプリの起動',
    title: '空のRailsアプリを起動する',
    intro: 'アプリを作成してから最初の画面を開くまでに、どのコマンドを実行するかを順番に見ていきます。',
    sections: ['起動までの手順', 'ファイルの読み方'],
    terms: [
      'rails new cd bundle install gem db:prepare Puma server コマンド',
      'Gemfile config routes.rb app controllers models views ディレクトリ',
    ],
    sources: [started, ['Railsのコマンドラインツール', rails + 'command_line.html']],
    environment: '実行記録は、Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0の開発環境で実行した結果です。',
  },
  {
    id: '3',
    part: page,
    nav: '最初の画面',
    title: '最初の画面を表示する',
    intro: 'URLの events を event に変えると、同じアプリが返す結果はどう変わるでしょうか。2つのURLを開いて比べます。',
    sections: ['URLからレスポンスまで', '404の調べ方'],
    terms: [
      'ルーティング ルート HTTP HTTPメソッド GET リクエスト レスポンス 応答 ステータスコード コントローラー アクション',
      'Not Found パス routes.rb ログ',
    ],
    sources: [routes, ['コントローラーの役割', rails + 'action_controller_overview.html']],
  },
  {
    id: '4',
    part: page,
    nav: 'イベント名と日時',
    title: 'イベント名と日時を表示する',
    intro:
      'コントローラーで用意したイベント名と日時を、HTMLに埋め込んで表示します。記号を含む名前がHTMLでどう出力されるかも確認しましょう。',
    sections: ['コントローラーとビュー', 'HTMLエスケープ'],
    terms: ['ERB 変数 インスタンス メソッド 文字列 ビュー', 'エスケープ HTML 見出し 読み上げ'],
    sources: [
      ['Rubyの文字列とメソッド', 'https://docs.ruby-lang.org/en/3.4/String.html'],
      views,
      ['Railsのセキュリティ対策', rails + 'security.html'],
    ],
  },
  {
    id: '5',
    part: page,
    nav: 'RSpecでテスト',
    title: '表示内容をRSpecでテストする',
    intro:
      'ページが開いても、日時が抜けていれば参加者は予定を立てられません。必要な内容が表示されているかを、RSpecでテストします。',
    sections: ['テストの読み方', '失敗から修正まで'],
    terms: [
      'RSpec request spec テスト expect include it ブロック',
      '期待値 失敗メッセージ expected got HTTP ステータス',
    ],
    sources: [
      testing,
      [
        'RSpecのincludeの使い方',
        'https://rspec.info/features/3-13/rspec-expectations/built-in-matchers/include/',
      ],
    ],
  },
]
export const next = [
  {
    id: '6',
    part: booking,
    nav: 'イベントの保存',
    title: 'イベントをデータベースに保存する',
    intro: '空のテーブルにイベントを1件追加し、次のSQLで同じ行を検索します。',
    sections: ['テーブルとSQL', 'マイグレーション'],
    terms: [
      'DB データベース SQLite SQL SELECT INSERT UPDATE DELETE テーブル 表 主キー 行 レコード カラム 列',
      'マイグレーション create_table bin/rails db:migrate schema',
    ],
    sources: [
      ['Active Recordのマイグレーション', rails + 'active_record_migrations.html'],
      ['SQLiteのINSERT', 'https://www.sqlite.org/lang_insert.html'],
      ['SQLiteのSELECT', 'https://www.sqlite.org/lang_select.html'],
    ],
  },
  {
    id: '7',
    part: booking,
    nav: 'イベントの取得',
    title: 'Active Recordでイベントを取得する',
    intro: 'URLのイベントIDを変えて、Railsが発行するSQL、取得したレコード、画面の表示を見比べましょう。',
    sections: ['モデルとレコード', 'レコードがない場合'],
    terms: [
      'Active Record モデル クラス インスタンス SELECT Event.find',
      'RecordNotFound 404 パラメータ rescue 例外 見つからない',
    ],
    sources: [['モデルとテーブルの対応', rails + 'active_record_basics.html'], querying, routes],
  },
  {
    id: '8',
    part: booking,
    nav: 'フォームの送信',
    title: '申し込みフォームを送信する',
    intro: '主催者が入力した名前が、ブラウザからRailsに届くまでを追います。この章ではまだ保存しません。',
    sections: ['フォームとPOST', 'Strong Parameters'],
    terms: [
      'フォーム 入力欄 label POST token CSRF',
      'ハッシュ Strong Parameters params.expect event_id パラメータ',
    ],
    sources: [
      forms,
      ['コントローラーで受け取るパラメータ', rails + 'action_controller_overview.html'],
      ['CSRFの対策', rails + 'security.html'],
    ],
  },
]
export const last = [
  {
    id: '10',
    part: booking,
    nav: '入力エラーの修正',
    title: '入力エラーを修正できるようにする',
    intro: '名前を空欄のまま送信し、メモを残したまま名前だけを修正してみましょう。予約が何件増えるかも確認します。',
    sections: ['入力内容を残した再表示', 'RSpecでテスト'],
    terms: [
      'バリデーション エラー 422 render new presence キーボード フォーカス',
      '再送 RSpec HTTP 名前 空白 303',
    ],
    sources: [
      ['Active Recordのバリデーション', rails + 'active_record_validations.html'],
      ['入力エラーの伝え方（W3C）', 'https://www.w3.org/WAI/tutorials/forms/notifications/'],
      forms,
      testing,
    ],
  },
  {
    id: '11',
    part: booking,
    nav: '主催者の名簿',
    title: '主催者が名簿を確認する',
    intro: '天体観測会の名簿に、別の日の写真教室に申し込んだ人が混ざっていないかを確認します。',
    sections: ['関連付けで絞り込む', '一覧と部分テンプレート', '名簿の実行記録'],
    terms: [
      '関連 関連付け アソシエーション has_many 予約 WHERE ORDER BY 並び順 件数',
      '配列 繰り返し each 部分テンプレート パーシャル render collection',
      'SQL MySQL RSpec 実行記録',
    ],
    sources: [
      ['Active Recordの関連付け', rails + 'association_basics.html'],
      querying,
      ['レイアウトと部分テンプレート', rails + 'layouts_and_rendering.html'],
    ],
  },
]

export const glossary = [
  ['受け入れ条件', '依頼した人と開発者が「これで完成」と判断するための具体的な条件です。', '1/1'],
  [
    'gem',
    'Rubyのプログラムを、配布やインストールができる形にまとめたものです。Railsもgemとしてインストールできます。',
    '2/0',
  ],
  [
    'リクエストとレスポンス',
    'ブラウザなどがサーバーに送るものがリクエスト、サーバーが返すものがレスポンスです。リクエストにはHTTPメソッドやパスが、レスポンスにはステータスコードや本文が含まれます。',
    '3/0',
  ],
  [
    'ステータスコード',
    'リクエストの処理結果を表す3桁の番号です。200は成功、404はページやデータが見つからないことを表します。',
    '3/0',
  ],
  [
    'ルーティング',
    'リクエストのHTTPメソッドとパスから、実行するコントローラーとアクションを決める仕組みです。個々の設定をルートと呼びます。',
    '3/0',
  ],
  [
    'コントローラー',
    'リクエストを受け取り、必要なデータを取得してレスポンスを返すクラスです。ルートから呼び出されるメソッドをアクションと呼びます。',
    '3/0',
  ],
  [
    'ビュー',
    '画面に表示するHTMLを組み立てるテンプレートです。コントローラーで代入したインスタンス変数を参照できます。',
    '4/0',
  ],
  ['ERB', 'HTMLなどのテキストに、Rubyのコードを埋め込む仕組みです。Railsでは画面を作るビューに使います。', '4/0'],
  ['RSpec', 'Rubyのテストフレームワークです。プログラムが満たすべき条件をコードに書き、実際の動作と比較します。', '5/0'],
  [
    'テーブル、カラム、レコード',
    '同じ項目を持つデータをまとめて保存する場所がテーブルです。縦方向の項目をカラム、横方向の1件分のデータを行またはレコードと呼びます。',
    '6/0',
  ],
  ['SQL', 'テーブルの作成や、レコードの検索、追加、更新などに使う、データベースを操作するための言語です。', '6/0'],
  [
    '主キー',
    'テーブルの中で1行を特定するためのカラム、またはカラムの組み合わせです。イベントのテーブルでは id を使います。',
    '6/0',
  ],
  [
    'マイグレーション',
    'テーブルの作成や変更の内容を書いたファイルです。bin/rails db:migrate で、まだ適用していない変更をデータベースに反映します。',
    '6/1',
  ],
  [
    'モデル',
    'データと、そのデータを扱う処理をまとめたクラスです。たとえば Event モデルは events テーブルに対応します。',
    '7/0',
  ],
  ['Active Record', 'データベースのレコードを、Rubyのオブジェクトとして扱うRailsの機能です。', '7/0'],
  [
    'params',
    'URLやフォームから送られたパラメータが入っているオブジェクトです。コントローラーで、キーを指定して値を取り出します。',
    '8/1',
  ],
  [
    '外部キー',
    'ほかのテーブルのレコードを参照するためのカラムです。予約の event_id はどのイベントの予約かを表します。',
    '9/0',
  ],
  [
    '関連付け',
    'モデルとモデルの関係です。アソシエーションとも呼び、has_many や belongs_to で設定します。',
    '9/0',
  ],
  [
    'バリデーション',
    'レコードを保存する前に、値が条件を満たすかをチェックする機能です。たとえば、名前が空欄の予約は保存されません。',
    '9/0',
  ],
  [
    'リダイレクト',
    '次に開くURLをレスポンスで伝え、ブラウザに別のURLを開かせる仕組みです。予約を保存した後は確認画面にリダイレクトします。',
    '9/0',
  ],
  [
    '戻り値',
    'メソッドが呼び出し元に返す値です。たとえば、名前が空欄の予約を保存しようとすると、save の戻り値は false になります。',
    '9/3',
  ],
  [
    '部分テンプレート',
    '画面の一部を別のファイルに分けたテンプレートです。パーシャルとも呼びます。名簿では参加者1人分の表示を繰り返し使います。',
    '11/1',
  ],
  ...memberTerms,
  ...serverTerms,
  ...investigationTerms,
  ...capacityTerms,
  ...windowsTerms,
  ...noticesTerms,
  ...waitingTerms,
  ...rolloutTerms,
  ...measureTerms,
  ...incidentTerms,
  ...leadTerms,
  [
    'トランザクション',
    '複数の変更をひとまとまりとして扱うデータベースの仕組みです。すべてをコミットするか、すべてをロールバックします。',
    '15/1',
  ],
  ['行ロック', 'トランザクションが終わるまで、同じ行を更新しようとするほかの処理を待たせる仕組みです。', '34/1'],
  ['Puma', 'HTTPリクエストを受け取り、Railsアプリを呼び出してレスポンスを返すサーバーです。', '20/0'],
  ['Nginx', 'リクエストを受け取り、ファイルを返したり、Pumaに転送したりするWebサーバーです。', '22/0'],
  [
    'Capistrano',
    'ローカル環境からコマンドを実行し、サーバーへのファイルの配置やシンボリックリンクの切り替えなどを順番に行うデプロイツールです。',
    '23/0',
  ],
]
