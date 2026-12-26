import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e7',
  nav: '備品の貸し出し',
  part: '定員を超えないようにする',
  title: '備品の貸し出しの不具合を直す',
  intro:
    '社内の備品を貸し出すアプリで、残りの台数が棚と合わない、1台のノートPCが2人に貸し出されるといった不具合が見つかりました。集計のSQL、インデックス、Rubyのコードを順に直し、最後に、まとめて貸し出す機能の差分をレビューします。',
  sections: ['貸し出せる台数の集計', '重複を防ぐインデックス', '同時に届いた申し込み', '差分のレビュー'],
  terms: [
    '演習 練習 SQL 集計 LEFT JOIN GROUP BY COUNT ON WHERE IN 在庫 残り 台数',
    '演習 練習 SQL ユニークインデックス 生成カラム 部分インデックス 重複 NULL CASE',
    '演習 練習 Ruby 競合 条件付きUPDATE update_all with_lock ロック 二重',
    '演習 練習 コードレビュー 差分 デッドロック リトライ ロック 順番 上限 通知 コミット',
  ],
  sources: [
    ['SQLiteの生成カラム', 'https://sqlite.org/gencol.html'],
    ['SQLiteの部分インデックス', 'https://sqlite.org/partialindex.html'],
    [
      'Active Recordのupdate_all',
      'https://api.rubyonrails.org/v8.1.2/classes/ActiveRecord/Relation.html#method-i-update_all',
    ],
    ['MySQLのデッドロックを減らす方法', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-deadlocks-handling.html'],
  ],
  review: ['37/1', '38/3', '39/3', '41/0', '42/0', '42/4'],
  environment:
    'SQLはsql.jsのSQLiteで、RubyのテストはブラウザのRuby 3.4で実行します。UnitとLoanは、ほかの処理が割り込むタイミングを再現するための小さなクラスで、データベースには接続しません。差分は架空の事例です。',
  load: () => import('./E7').then((m) => m.Practice),
}
