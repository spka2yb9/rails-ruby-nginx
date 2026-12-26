import type { ChapterInfo } from '../../lesson'

const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'

export const chapter: ChapterInfo = {
  id: 'e8',
  nav: '倉庫の商品',
  part: 'イベントに関連するデータを増やす',
  title: '倉庫の商品にタグと保管の条件を付ける',
  intro:
    '通販の商品を預かる倉庫で、商品にタグを付け、冷蔵品や危険物も扱うことになりました。タグと在庫の編集画面を作った後輩の差分をレビューし、梱包の担当者が使う一覧のSQLを直してから、保管の条件をどのテーブルに保存するかを後輩に返信しましょう。',
  sections: ['編集画面の差分のレビュー', '両方のタグが付いた商品', '保管の条件を保存する場所'],
  terms: [
    '演習 練習 レビュー 差分 中間テーブル タグ tag_ids assign_attributes ネストした属性 accepts_nested_attributes_for id dependent uniqueness ユニークインデックス lock_version 在庫',
    '演習 練習 SQL EXISTS NOT EXISTS 結合 DISTINCT IN HAVING COUNT 両方 すべてのタグ サブクエリ スコープ',
    '演習 練習 記述 設計 has_one JSONカラム NOT NULL CHECK制約 enum 種類 冷蔵 危険物 仕様 移行 返信',
  ],
  sources: [
    ['関連付けのIDをまとめて代入するメソッド', api + 'ActiveRecord/Associations/ClassMethods.html#method-i-has_many'],
    ['accepts_nested_attributes_for のオプション', api + 'ActiveRecord/NestedAttributes/ClassMethods.html'],
    ['SQLiteのEXISTS', 'https://sqlite.org/lang_expr.html#the_exists_operator'],
    ['MySQLのEXISTS', mysql + 'exists-and-not-exists-subqueries.html'],
    ['CHECK制約', mysql + 'create-table-check-constraints.html'],
    ['JSONカラム', mysql + 'json.html'],
  ],
  review: ['43/1', '43/2', '44/4', '45/1', '45/2', '46/2'],
  environment:
    '倉庫のアプリ、差分、後輩の案は架空の事例です。差分への指摘、Railsのスコープ、回答例のマイグレーションとCHECK制約は、同じ書き方の小さなアプリをRails 8.1.2とMySQL 8.4.13で動かして確認しました。SQLの課題はブラウザの中のSQLite（sql.js）で実行します。',
  load: () => import('./E8').then((m) => m.Practice),
}
