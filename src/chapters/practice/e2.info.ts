import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e2',
  nav: '動物病院の受付アプリ',
  part: '最初の予約を受け付ける',
  title: '動物病院の受付アプリを直す',
  intro:
    '動物病院の受付アプリに、不具合の連絡と依頼が届きました。はがきの送り先を選ぶSQLと診察券番号の検索を直し、アレルギーの欄を追加する差分をレビューします。最後に、亡くなった犬のデータを消してほしいという依頼に返信しましょう。',
  sections: ['はがきの送り先', '診察券番号の検索', 'アレルギー欄の差分', '削除の依頼への返信'],
  terms: [
    '演習 練習 SQL サブクエリ IN NOT IN NULL 記録がない 未接種 予防接種 はがき 対象者 where.not',
    '演習 練習 Ruby nil NoMethodError find_by 空欄 空白 全角スペース strip tr blank? normalizes 検索 入力の確認',
    '演習 練習 レビュー マイグレーション 書き換え params.expect GET button_to ja.yml aria-describedby 項目の追加 テスト',
    '演習 練習 記述 依頼 返信 削除 dependent 論理削除 保存期間 法律 獣医師法 診療簿 IS NULL',
  ],
  sources: [
    ['MySQLの IN と NULL', 'https://dev.mysql.com/doc/refman/8.4/en/comparison-operators.html#operator_in'],
    ['blank?', 'https://api.rubyonrails.org/classes/Object.html#method-i-blank-3F'],
    [
      'normalizes',
      'https://api.rubyonrails.org/classes/ActiveModel/Attributes/Normalization/ClassMethods.html#method-i-normalizes',
    ],
    ['params.expect', 'https://api.rubyonrails.org/classes/ActionController/Parameters.html#method-i-expect'],
    ['データを変えないHTTPメソッド', 'https://www.rfc-editor.org/rfc/rfc9110.html#name-safe-methods'],
    [
      '適用済みのマイグレーションの変更',
      'https://guides.rubyonrails.org/active_record_migrations.html#changing-existing-migrations',
    ],
    [
      'テスト用のデータベース',
      'https://guides.rubyonrails.org/testing.html#maintaining-the-test-database-schema',
    ],
    ['獣医師法（第21条）', 'https://laws.e-gov.go.jp/law/324AC0000000186'],
    ['獣医師法施行規則（第11条の2）', 'https://laws.e-gov.go.jp/law/324M50010000093'],
  ],
  review: ['6/0', '6/2', '7/2', '9/1', '12/0', '12/3', '12/4'],
  environment:
    '動物病院のアプリ、連絡、差分は架空の事例です。SQLはsql.jsのSQLiteで、Rubyのテストはブラウザの中で動くRuby 3.4で実行します。PetはActive Recordの代わりになる小さなコードで、データベースには接続しません。',
  load: () => import('./E2').then((m) => m.Practice),
}
