import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e17',
  nav: '野菜の定期便',
  part: 'チームの開発をリードする',
  title: '野菜の定期便を依頼から不具合の修正まで担当する',
  intro:
    '農家の野菜を届ける定期便の担当者から、「年末の電話を何とかしたい」と頼まれました。何をいつまでに作るかを決めて返信し、後輩が生成AIと書いた差分をレビューしましょう。年が明けると、届くはずのない家に箱が届きました。原因を直し、次の配達日をどうするかを担当者に説明します。最後に、同じ間違いが見つかった請求書の処理を、後輩に任せる依頼文を書きます。',
  sections: ['年末の電話を減らす依頼', '後輩の差分のレビュー', '箱詰めの一覧の修正', '次の配達日の説明', '後輩への依頼文'],
  terms: [
    '演習 練習 記述 依頼 返信 目的 代替案 開発しない案 見積もり 範囲 作らないもの 判断する日 切り替える条件 計画 年末',
    '演習 練習 レビュー プルリクエスト 差分 指摘 提案 質問 よい点 認可 権限 締め切り ログイン 302 リダイレクト 生成AI 頼んでいない変更 失敗しないテスト 後輩',
    '演習 練習 Ruby cweek 週の番号 53週 隔週 年末年始 年をまたぐ 年越し 日付 Date Rational 余り',
    '演習 練習 記述 説明 報告 再発防止 原因 影響 隔週 配達日 請求書 補正 判断',
    '演習 練習 記述 任せる 依頼文 育成 後輩 目的 変えないこと 決めてよい範囲 相談 確認する日 期限 ペアプロ 1on1 請求書 引き落とし 金額 週の番号',
  ],
  sources: [
    ['Rubyの Date#cweek', 'https://docs.ruby-lang.org/ja/latest/method/Date/i/cweek.html'],
    ['Rubyの Time#strftime（週の番号）', 'https://docs.ruby-lang.org/ja/latest/method/Time/i/strftime.html'],
    ['OWASPの資料　ほかの人のデータを操作できる問題', 'https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/'],
    ['Googleのレビューコメントの書き方', 'https://google.github.io/eng-practices/review/reviewer/comments.html'],
  ],
  review: ['98/0', '98/1', '98/2', '99/1', '100/1', '101/1', '101/2', '101/3', '103/3', '104/1', '104/3'],
  environment:
    'サービス、メール、見積もり、差分、軒数は架空の事例です。レビューの差分は、教材用の小さなRailsアプリに入れて、Ruby 3.4.8、Rails 8.1.2、rspec-rails 8.0.2、MySQL 8.4で実行し、指摘のとおりになることを確認しました。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。週の番号と配達日は、Ruby 3.4.8の Date でも計算して確認しました。',
  load: () => import('./E17').then((m) => m.Practice),
}
