import type { ChapterInfo } from '../../lesson'

const guides = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const chapter: ChapterInfo = {
  id: '12',
  nav: 'イベントの編集',
  part: '最初の予約を受け付ける',
  title: '主催者がイベントを編集する画面を作る',
  intro:
    '募集ページの終了時刻が間違っているのに、主催者には直す画面がありません。一覧、新規作成、編集、削除の画面を作り、主催者が自分で直せるようにします。',
  sections: ['操作とURL', 'フォームとモデル', 'レイアウトと通知', '日本語の表示', '削除と中止'],
  terms: [
    'CRUD resources ルーティング bin/rails routes パスヘルパー event_path GET POST PATCH PUT DELETE _method 隠しフィールド hidden マイグレーション add_column datetime 日時型',
    'form_with model url scope 部分テンプレート _form datetime_field number_field create update params.expect permit private バリデーション numericality comparison 422 ログ Unpermitted 保存されない マスアサインメント mass assignment scaffold Turbo',
    'レイアウト application.html.erb yield link_to flash フラッシュメッセージ flash.now notice alert 通知 影響範囲 annotate_rendered_view_with_filenames',
    'I18n 国際化 ja.yml YAML ロケールファイル default_locale Translation missing エラーメッセージ 項目名 l localize ヘルパーメソッド rails-i18n raise_on_missing_translations 項目の追加',
    'button_to destroy dependent restrict_with_error 外部キー制約 InvalidForeignKey 中止 called_off_at member リクエストスペック RSpec カスタムバリデーション 独自のバリデーション',
  ],
  sources: [
    ['resources とルーティング', guides + 'routing.html#resource-routing-the-rails-default'],
    ['PATCH、PUT、DELETE を送るフォーム', guides + 'form_helpers.html#forms-with-patch-put-or-delete-methods'],
    ['データを変えないHTTPメソッド', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-safe-methods'],
    ['form_with', api + 'ActionView/Helpers/FormHelper.html#method-i-form_with'],
    ['Turboとステータスコード', 'https://turbo.hotwired.dev/handbook/drive#redirecting-after-a-form-submission'],
    ['レイアウト', guides + 'layouts_and_rendering.html#structuring-layouts'],
    ['flash と flash.now', guides + 'action_controller_overview.html#the-flash'],
    ['エラーメッセージを探す順番', guides + 'i18n.html#error-message-scopes'],
    ['rails-i18n', 'https://github.com/svenfuchs/rails-i18n'],
    ['dependent', guides + 'association_basics.html#dependent'],
  ],
  review: ['6/1', '8/0', '10/0', '11/1'],
  environment:
    'すべての実習は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。画面は記録したHTMLを表示しているので、中のリンクやボタンは押せません。フォームの表ではCSRFトークンとボタンの値を省いています。SQLはバッククォートを省き、値を入れて表示しています。',
  glossary: [
    ['CRUD', 'データの作成（Create）、表示（Read）、更新（Update）、削除（Delete）の頭文字を並べた語です。この4つがそろった機能を指します。', '12/0'],
    ['resources', '1種類のデータを一覧、表示、作成、編集、削除する7つのルートを、まとめて定義するメソッドです。', '12/0'],
    ['パスヘルパー', 'ルートの名前からパスを作るメソッドです。event_path(event) は /events/7 のようなパスを返します。', '12/0'],
    ['隠しフィールド', '画面には表示されず、フォームと一緒に送信される入力欄です。RailsはPATCHやDELETEを伝える _method などに使います。', '12/0'],
    ['マスアサインメント', 'ハッシュに入った複数の値を、まとめてモデルに代入する機能です。許可した項目だけを渡さないと、フォームにないカラムまで書き換えられます。', '12/1'],
    ['レイアウト', 'リンクや通知など、複数の画面に共通する部分を書くテンプレートです。yield の位置に各画面の内容が入ります。', '12/2'],
    ['flash', '次のリクエストまで残す通知のメッセージを入れる場所です。同じリクエストで表示するメッセージは flash.now に入れます。', '12/2'],
    ['I18n', '画面の文言を言語ごとのファイルに分け、使う言語に合わせて切り替える仕組みです。', '12/3'],
    ['ヘルパーメソッド', '日時の書式など、ビューで使う表示の処理をまとめたメソッドです。app/helpers に書きます。', '12/3'],
    ['dependent', '親の行を削除するときに、関連する子の行をどうするかを指定する has_many のオプションです。', '12/4'],
  ],
  load: () => import('./Editor').then((m) => m.Editor),
}
