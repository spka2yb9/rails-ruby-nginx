import type { ChapterInfo } from '../../lesson'

const guides = 'https://guides.rubyonrails.org/'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
export const chapter: ChapterInfo = {
  id: '44',
  nav: '種類の違うイベント',
  part: 'イベントに関連するデータを増やす',
  title: '種類の違うイベントの保存方法を選ぶ',
  intro:
    'オンライン開催には、場所の代わりに参加URLと録画の公開期限が必要です。同じイベントを5つの方法で保存し、必須の項目、一覧、種類の追加、会場とオンラインの同時開催という要望を順に加えて、行とSQLの違いを比べましょう。',
  sections: ['1つのテーブルと enum', '種類ごとのクラス', '種類ごとのテーブル', 'JSONカラム', '同時開催の追加'],
  terms: [
    'enum validate if presence NULL NOT NULL CHECK制約 add_check_constraint CheckViolation update_all 種類 区分 ステータス 必須',
    'STI 単一テーブル継承 type 子クラス サブクラス 継承 becomes! case NotImplementedError eager_load SubclassNotFound link_to ルート inheritance_column',
    'has_one delegated_type ポリモーフィック polymorphic detail_type includes N+1 テーブル分割 NOT NULL 外部キー制約 NotNullViolation',
    'JSONカラム store_accessor json 生成カラム インデックス CAST 型 キー 検索 全件 動的な項目 カスタム項目 UnknownAttributeError unknown attribute',
    'テーブル設計 仕様変更 移行 比較 選び方 データモデル 同時開催 COUNT 既存の行 不正な値',
  ],
  sources: [
    ['enum とバリデーション', api + 'ActiveRecord/Enum.html'],
    ['add_check_constraint', api + 'ActiveRecord/ConnectionAdapters/SchemaStatements.html#method-i-add_check_constraint'],
    ['CHECK制約', mysql + 'create-table-check-constraints.html'],
    ['単一テーブル継承と子クラスの読み込み', guides + 'autoloading_and_reloading_constants.html#single-table-inheritance'],
    ['delegated_type を使う場面', api + 'ActiveRecord/DelegatedType.html'],
    ['store_accessor', api + 'ActiveRecord/Store.html'],
    ['JSONの値にインデックスを張る方法', mysql + 'create-table-secondary-indexes.html#json-column-indirect-index'],
  ],
  review: ['28/0', '38/3', '41/0', '43/2'],
  environment:
    'すべての実習は、Rails 8.1.2とMySQL 8.4.13で実行した記録です。イベントは教材用のデータで、events の共通の項目はイベント名と開始時刻だけにしています。SQLはバッククォートを省き、値を入れて表示しています。',
  glossary: [
    ['enum', 'カラムに保存する値の一覧を決めるActive Recordの書き方です。', '44/0'],
    ['CHECK制約', '行を保存するときに、データベースが値を確認する条件です。', '44/0'],
    ['単一テーブル継承（STI）', '親クラスと子クラスが1つのテーブルを使い、type カラムでクラスを選ぶ仕組みです。', '44/1'],
    ['has_one', '相手の行を1つだけ参照する関連付けです。', '44/2'],
    ['ポリモーフィック関連付け', '1つの関連付けで、複数のモデルのどれかを参照する仕組みです。相手のモデルの名前とIDを、2つのカラムに保存します。', '44/2'],
    ['delegated_type', '共通の項目を1つのテーブルに残し、種類ごとのテーブルを参照する関連付けです。', '44/2'],
    ['JSONカラム', '項目の名前と値の組を、まとめて保存できるカラムです。', '44/3'],
  ],
  load: () => import('./Kinds').then((m) => m.Kinds),
}
