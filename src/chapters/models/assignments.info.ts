import type { ChapterInfo } from '../../lesson'

const guides = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
export const chapter: ChapterInfo = {
  id: '43',
  nav: '解説員の割り当て',
  part: 'イベントに関連するデータを増やす',
  title: 'イベントに複数の解説員を割り当てる',
  intro:
    '天体観測会に3人の解説員が来ることになり、そのうち1人は写真教室も担当します。IDを保存する場所を変えながらテーブルの行を見比べ、割り当ての変更、イベントの削除、解説員の引退で、どの行が残るかを調べましょう。',
  sections: ['中間テーブル', '割り当ての変更', '削除と残る行', '逆向きの関連付け', '論理削除'],
  terms: [
    '中間テーブル 多対多 has_many through has_and_belongs_to_many habtm 結合テーブル 外部キー 関連付け 設計 JOIN ER図 ERD Mermaid erDiagram',
    'guide_ids= ids= << 代入 save update assign_attributes トランザクション ロールバック position 並び順 role 重複 ユニークインデックス create!',
    'dependent destroy delete_all destroy_async nullify restrict_with_error ON DELETE CASCADE 外部キー制約 InvalidForeignKey after_destroy コールバック delete schema.rb sandbox RecordNotDestroyed add_foreign_key references MismatchedForeignKey Cannot add foreign key constraint incompatible Cannot add or update a child row where.missing int bigint',
    'inverse_of 双方向 foreign_key 同じオブジェクト validate バリデーション 期間の重なり 日程 N+1 build nil reflect_on_association',
    '論理削除 物理削除 ソフトデリート deleted_at default_scope unscoped paranoia discard スコープ 状態 退職 引退 履歴 uniqueness',
  ],
  sources: [
    ['has_many :through と has_and_belongs_to_many の選び方', guides + 'association_basics.html#has-many-through-vs-has-and-belongs-to-many'],
    ['has_many のオプション（dependent など）', api + 'ActiveRecord/Associations/ClassMethods.html#method-i-has_many'],
    ['MermaidのER図の書き方', 'https://mermaid.js.org/syntax/entityRelationshipDiagram.html'],
    [
      'GitHubで図を表示する方法',
      'https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams',
    ],
    ['双方向の関連付けと inverse_of', guides + 'association_basics.html#bi-directional-associations'],
    ['外部キー制約の ON DELETE', 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html#foreign-key-referential-actions'],
    ['外部キーと参照先の型', 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html#foreign-key-restrictions'],
    ['default_scope と unscoped', api + 'ActiveRecord/Scoping/Default/ClassMethods.html'],
    ['bin/rails console', guides + 'command_line.html#bin-rails-console'],
  ],
  review: ['9/0', '29/4', '37/0', '38/1', '39/1'],
  environment:
    'すべての実習は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。SQLはバッククォートを省き、値を入れて表示しています。解説員とイベントは教材用のデータです。古いテーブルは、Rails 5.0用の書き方のマイグレーションをRails 8.1.2で実行して作りました。',
  glossary: [
    ['中間テーブル', '2つのテーブルの行の組み合わせを、1行ずつ保存するテーブルです。', '43/0'],
    ['多対多', 'どちらから見ても、相手が複数いる関係です。中間テーブルで保存します。', '43/0'],
    ['ER図', 'テーブルを四角、テーブルの関係を線で表した図です。線の端の記号で、対応する行の数を表します。', '43/0'],
    ['inverse_of', '逆向きの関連付けの名前を指定するオプションです。親と子から同じオブジェクトを参照できます。', '43/3'],
    ['論理削除', '行を残し、削除したことをカラムに記録する方法です。', '43/4'],
    ['default_scope', 'モデルのすべての検索に、同じ条件を付ける指定です。', '43/4'],
  ],
  load: () => import('./Assignments').then((m) => m.Assignments),
}
