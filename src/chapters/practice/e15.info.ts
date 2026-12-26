import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e15',
  nav: '月謝の二重請求',
  part: '障害に対応し、ユーザーに状況を伝える',
  title: '2回請求した月謝を調べて返金する',
  intro:
    '学習塾の月謝を請求する朝、保護者から「カードの利用通知が2通届いた」という電話がかかってきました。最初の報告とお知らせを書き、決済サービスの記録と照合してから、返金のスクリプトを直しましょう。最後に、後輩が書いたポストモーテムをレビューします。',
  sections: ['最初の報告とお知らせ', '支払いの照合', '返金のスクリプト', 'ポストモーテムのレビュー'],
  terms: [
    '演習 練習 記述 インシデント 第一報 事実 推測 未確認 影響人数 重大度 SEV1 暫定対応 Sidekiq TERM リトライ お知らせ',
    '演習 練習 SQL 照合 突き合わせ LEFT JOIN CASE WHEN HAVING 重複 記録漏れ 未払い 決済',
    '演習 練習 Ruby 補正 返金 dry_run 件数の確認 再実行 冪等 タイムアウト rescue flat_map drop',
    '演習 練習 レビュー ポストモーテム 振り返り 原因 条件 再発防止策 個人を責めない 監視 期限',
  ],
  sources: [
    ['Googleの障害対応（役割と引き継ぎ）', 'https://sre.google/sre-book/managing-incidents/'],
    [
      'PagerDutyの社外への連絡の手引き',
      'https://docs.pagerduty.com/ops-guides/incident-response-guide/external-comms',
    ],
    ['冪等キーの保存期間の例（Stripe）', 'https://docs.stripe.com/api/idempotent_requests'],
    ['MySQLの GROUP BY と HAVING', 'https://dev.mysql.com/doc/refman/8.4/en/group-by-handling.html'],
    ['ポストモーテムの良い例と悪い例（Google）', 'https://sre.google/workbook/postmortem-culture/'],
  ],
  review: ['69/3', '85/0', '85/3', '85/4', '88/1', '88/3', '90/1', '90/4'],
  environment:
    'サービス、問い合わせ、件数は架空の事例です。SQLはsql.jsのSQLiteで、Rubyのテストはブラウザの中で動くRuby 3.4で実行します。CardPaymentは決済サービスの代わりになる小さなクラスで、実際の決済サービスには接続しません。',
  load: () => import('./E15').then((m) => m.Practice),
}
