import type { ChapterInfo } from '../../lesson'

const guides = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const chapter: ChapterInfo = {
  id: '45',
  nav: '複数モデルの保存',
  part: 'イベントに関連するデータを増やす',
  title: '1つの画面で複数のモデルを保存する',
  intro:
    '当日の進行表をまとめて編集する画面と、会員登録と申し込みを同時に行う画面を作ります。送信する値と保存の書き方を変え、一部の行だけが変わる場合、行が二重になる場合、会員だけが残る場合に何が起きているかを、テーブルの行で確かめましょう。',
  sections: ['まとめて保存する', '許可する項目', '行どうしの比較', 'フォームオブジェクト', '保存処理を書く場所'],
  terms: [
    'accepts_nested_attributes_for nested attributes ネスト 入れ子 fields_for schedule_items_attributes row.object エラー 行ごと all? 一括保存 トランザクション ja.yml',
    'params.expect Strong Parameters id _destroy allow_destroy reject_if all_blank build RecordNotFound event_id 二重 重複 追加 削除 権限 隠しフィールド',
    'uniqueness validate カスタムバリデーション marked_for_destruction? tally errors.add base 入れ替え ユニークインデックス with_lock 同時編集 重複',
    'フォームオブジェクト ActiveModel::Model ActiveModel::Attributes attribute attr_accessor errors.merge! form_with app/forms 会員登録 RecordNotUnique uninitialized constant 再起動',
    '選び方 比較 reserve! コールバック 条件付きバリデーション if テスト spec/forms リクエストスペック フォームオブジェクトを作らない',
  ],
  sources: [
    ['関連する行をまとめて編集するフォーム', guides + 'form_helpers.html#building-complex-forms'],
    ['accepts_nested_attributes_for のオプション', api + 'ActiveRecord/NestedAttributes/ClassMethods.html'],
    ['配列を受け取る params.expect', api + 'ActionController/Parameters.html#method-i-expect'],
    ['メソッドで書くバリデーション', guides + 'active_record_validations.html#custom-methods'],
    ['marked_for_destruction?', api + 'ActiveRecord/AutosaveAssociation.html#method-i-marked_for_destruction-3F'],
    ['ActiveModel::Model と Attributes', guides + 'active_model_basics.html'],
    ['自動読み込みの対象になるディレクトリ', guides + 'autoloading_and_reloading_constants.html#config-autoload-paths'],
  ],
  review: ['12/1', '14/0', '38/2', '39/1'],
  environment:
    'すべての実習は、Rails 8.1.2、RSpec 3.13、MySQL 8.4.13で実行した記録です。「行どうしの比較」だけは、画面を通さずにモデルの update を直接呼び出しました。名前とメールアドレスは教材用のデータで、パスワードは記録していません。',
  glossary: [
    ['ネストした属性（nested attributes）', '関連する行の値を親のモデルに渡し、親と一緒に保存する仕組みです。', '45/0'],
    ['fields_for', '関連する行の数だけ、入力欄を繰り返し作るメソッドです。', '45/0'],
    ['フォームオブジェクト', '1つの画面の入力、確認、保存の処理をまとめたクラスです。', '45/3'],
    ['Active Model', 'テーブルのないクラスでも、バリデーションなどを使えるようにするRailsのライブラリです。', '45/3'],
  ],
  load: () => import('./Forms').then((m) => m.Forms),
}
