import type { ChapterInfo } from '../../lesson'

const mysql = 'https://dev.mysql.com/doc/refman/8.4/en/'

export const chapter: ChapterInfo = {
  id: 'e14',
  nav: 'お弁当の注文サイト',
  part: '計測してパフォーマンスとコストを見直す',
  title: '注文が集中するお弁当のサイトを改善する',
  intro:
    '平日の10時に注文を締め切るお弁当のサイトで、SLOを集計するコードを直し、実行計画を読んでインデックスを作り直します。最後に、注文が3倍になる来月の準備として、必要なサーバーの台数と料金を計算し、チームへの提案を書きます。',
  sections: ['SLOの集計', 'インデックスの作り直し', '来月の準備'],
  terms: [
    '演習 練習 Ruby SLO SLI エラーバジェット 成功率 アラート バーンレート 整数の割り算 NaN',
    '演習 練習 SQL 実行計画 EXPLAIN ANALYZE 複合インデックス カラムの順番 外部キー DROP INDEX',
    '演習 練習 記述 キャパシティ 必要な台数 スレッド 接続数 共有キャッシュ シャーディング N+1構成 料金 提案',
  ],
  sources: [
    ['SLOに基づくアラート（Google SRE）', 'https://sre.google/workbook/alerting-on-slos/'],
    ['複数のカラムのインデックス', mysql + 'multiple-column-indexes.html'],
    ['EXPLAIN ANALYZE', mysql + 'explain.html'],
    ['外部キーに必要なインデックス', mysql + 'create-table-foreign-keys.html'],
    ['検索に使わないインデックス', mysql + 'invisible-indexes.html'],
    ['SQLiteのインデックスの情報', 'https://sqlite.org/pragma.html#pragma_index_info'],
    ['Nginxのキャッシュ', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_cache'],
  ],
  review: ['77/1', '77/2', '77/3', '80/0', '80/1', '80/4', '82/1', '83/5', '84/1', '84/3'],
  environment:
    '注文サイト、ログ、件数、料金は架空の事例です。Rubyのテストはブラウザの中のRuby 3.4で、SQLはsql.jsのSQLiteで実行します。SQLiteは実行計画の選び方がMySQLと違うので、課題ではインデックスのカラムの順番だけを判定しています。表示した実行計画は、MySQL 8.4.13に1日2,000件、平日100日分の注文を登録して記録しました。',
  load: () => import('./E14').then((m) => m.Practice),
}
