import type { ChapterInfo } from '../../lesson'

const guides = 'https://guides.rubyonrails.org/active_record_querying.html'
const api = 'https://api.rubyonrails.org/v8.1.2/classes/ActiveRecord/'
const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'
export const chapter: ChapterInfo = {
  id: '46',
  nav: '検索と集計',
  part: 'イベントに関連するデータを増やす',
  title: '条件を組み合わせて検索・集計する',
  intro:
    '主催者の画面に、名前、種類、期間、残席の有無で絞り込む検索と、日ごとの申し込みの集計を付けます。同じ入力でも、条件の書き方によって表示されるイベントが変わります。どの行が抜け、どの行が余分に表示されたかを表で調べ、発行されたSQLと比べましょう。',
  sections: ['任意の検索条件', 'ORと関連先', '関連する行がない', 'クエリオブジェクト', 'ウィンドウ関数'],
  terms: [
    'present? 空文字 検索フォーム GET method get LIKE ワイルドカード sanitize_sql_like エスケープ in_time_zone タイムゾーン 期間 最終日 order SLEEP 並び替え ソート プレースホルダー select date_field include_blank',
    'or OR joins left_joins distinct 重複 structurally compatible サブクエリ IN SELECT 権限 別の主催者 キーワード検索 merge',
    'where.missing where.associated NOT IN NULL NOT EXISTS EXISTS 相関サブクエリ LEFT JOIN pluck 0件 予約がない',
    'クエリオブジェクト app/queries EventSearch permit params.expect スコープ having count ハッシュ limit ページネーション 件数 Arel arel_table 検索のテスト ヒアドキュメント 残席あり Ransack ransackable_attributes title_cont',
    'サブクエリ CTE WITH ウィンドウ関数 OVER ROW_NUMBER PARTITION BY SUM 累計 日別 集計 CONVERT_TZ Arel.sql has_one includes 最新の1件 GROUP BY MAX ONLY_FULL_GROUP_BY isn\'t in GROUP BY not in GROUP BY clause sql_mode',
  ],
  sources: [
    ['Active Recordの検索', guides],
    ['where.missing と where.associated', api + 'QueryMethods/WhereChain.html'],
    ['LIKE の記号をエスケープする sanitize_sql_like', api + 'Sanitization/ClassMethods.html#method-i-sanitize_sql_like'],
    ['or でつなげる Relation の条件と with', api + 'QueryMethods.html#method-i-or'],
    ['MySQLの IN と NULL', mysql + 'comparison-operators.html#operator_in'],
    ['MySQLの EXISTS', mysql + 'exists-and-not-exists-subqueries.html'],
    ['LIKE の検索でインデックスを使う条件', mysql + 'index-btree-hash.html'],
    ['ウィンドウ関数を書ける場所', mysql + 'window-functions-usage.html'],
    ['WITH（共通テーブル式）', mysql + 'with.html'],
    ['Ransack', 'https://github.com/activerecord-hackery/ransack'],
  ],
  review: ['17/1', '32/0', '37/3', '43/0'],
  environment:
    '「ウィンドウ関数」以外の実習は、Rails 8.1.2、RSpec 3.13、MySQL 8.4.13で実行した記録です。「ウィンドウ関数」では入力したSQLをブラウザの中のSQLiteで実行し、同じ予約をRailsとMySQLで集計した記録と比べます。名前とイベントは教材用のデータです。',
  glossary: [
    ['プレースホルダー', '検索条件の中で、後から値を入れる場所を示す ? や :name です。値は1つの文字列や数値として扱われます。', '46/0'],
    ['サブクエリ', 'SQLの中に書いた別の SELECT です。', '46/1'],
    ['相関サブクエリ', '外側のSQLが調べている行の値を使うサブクエリです。', '46/2'],
    ['クエリオブジェクト', '検索条件を組み立て、Relation を返すクラスです。', '46/3'],
    ['共通テーブル式（CTE）', 'WITH で名前を付け、後の SELECT からテーブルのように使うSQLです。', '46/4'],
    ['ウィンドウ関数', '行を減らさずに、ほかの行も使って計算した値を各行に付ける関数です。', '46/4'],
  ],
  load: () => import('./Search').then((m) => m.Search),
}
