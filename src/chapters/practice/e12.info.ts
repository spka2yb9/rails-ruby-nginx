import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e12',
  nav: '自転車の返却場所の変更',
  part: '受付を止めずに本番環境を更新する',
  title: '返却場所の保存方法を、貸し出しを止めずに変える',
  intro:
    'レンタサイクルは24時間使われています。返却した駐輪場をIDで保存するための変更をレビューし、途中で止めても再開できるバックフィルを書いてから、デプロイの計画を立てましょう。最後に、1台目を更新した結果から次へ進むかどうかを決めます。',
  sections: ['マイグレーションのレビュー', '再開できるバックフィル', 'デプロイの計画', '1台目の結果の判断'],
  terms: [
    '演習 練習 レビュー マイグレーション lock_wait_timeout メタデータロック NOT NULL 外部キー remove_column belongs_to optional find_each',
    '演習 練習 Ruby バックフィル 再開 中断 冪等 group_by 件数 in_batches 上書き 競合',
    '演習 練習 記述 計画 手順書 段階 条件 ロールバック ignored_columns バージョン 集計 担当',
    '演習 練習 記述 カナリアリリース 中止 判断 UnknownJobClassError リトライ レスポンスタイム 転送先 連絡',
  ],
  sources: [
    ['MySQLのオンラインDDL', 'https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-operations.html'],
    ['MySQLのメタデータロック', 'https://dev.mysql.com/doc/refman/8.4/en/metadata-locking.html'],
    [
      'Railsのin_batches',
      'https://api.rubyonrails.org/classes/ActiveRecord/Batches.html#method-i-in_batches',
    ],
    [
      'Railsのignored_columns',
      'https://api.rubyonrails.org/classes/ActiveRecord/ModelSchema/ClassMethods.html#method-i-ignored_columns-3D',
    ],
    ['カナリアリリース', 'https://sre.google/workbook/canarying-releases/'],
  ],
  review: ['69/2', '70/1', '70/2', '70/3', '70/4', '71/3', '71/4', '72/3'],
  environment:
    'サービス、差分、集計した数値は架空の事例です。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。RideTableはテーブルの代わりになる小さなクラスで、データベースには接続しません。',
  load: () => import('./E12').then((m) => m.Practice),
}
