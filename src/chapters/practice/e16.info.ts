import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e16',
  nav: 'かばんと靴の修理店',
  part: 'サービスの設計を見直す',
  title: '修理店の受付アプリの設計を見直す',
  intro:
    'かばんと靴の修理店で、靴を2足預けた人に、3点以上の割引が付いていました。今の動作を仕様化テストに記録してから直し、別の会社の店でも使えるようにする差分をレビューします。続けて、工房の画面を分ける提案と、10年間1人で作られてきたアプリの引き継ぎを検討します。最後に、修理の完了を知らせるSMSのサービスを選び、お預かり票に印刷したURLの転送先を決めましょう。',
  sections: ['お預かり票の仕様化テスト', '2つの「点数」', '2つ目の会社のレビュー', '工房を分ける提案', '引き継ぐアプリの危険', 'SMSのサービスの選定', '印刷したURLの転送'],
  terms: [
    '演習 練習 Ruby 仕様化テスト characterization test 境界値 端数 切り捨て 四捨五入 割引 既存のコード 前任者 不具合の記録',
    '演習 練習 Ruby 言葉の意味 点数 タグ メソッドの名前 呼び出し元 リファクタリング コミットを分ける 金額 合計の保存 印刷',
    '演習 練習 レビュー プルリクエスト 差分 指摘 質問 よい点 マルチテナント 会社 company_id メール キャッシュのキー iss sub メールアドレス バリデーション バックフィル 後輩',
    '演習 練習 記述 ADR 設計 提案 分割 モジュール トランザクション リリース サポート期限 アップグレード 更新が止まったgem 見直す条件',
    '演習 練習 記述 引き継ぎ 前任者 退職 調査メモ 危険 リスク 優先順位 順番 バックアップ 復元 ドメイン 個人のアカウント 手作業 Railsコンソール EOL 最初の改善 今はしないこと 責任者への説明',
    '演習 練習 記述 SMS 外部サービス 選定 比較 料金 二重送信 冪等 Webhook 届かない 個人情報 電話番号 保存期間 gem 自分で書く activesupport Rails 8.1 障害 やめるとき 解約 APIキー',
    '演習 練習 Ruby URL 変更 前のURL 転送 リダイレクト 301 404 QRコード 印刷 ドメイン ホスト名 リダイレクトの繰り返し ループ クエリ 小文字 会社ごと',
  ],
  sources: [
    ['仕様化テスト', 'https://michaelfeathers.silvrback.com/characterization-testing'],
    ['OWASPのアクセス制御の不備', 'https://top10.owasp.org/2021/A01_2021-Broken_Access_Control/'],
    ['OpenID Connect　issとsubの組', 'https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability'],
    ['Railsのサポート期限', 'https://rubyonrails.org/maintenance'],
    ['Rails 6.0の最後のバージョン', 'https://rubyonrails.org/2023/1/17/Rails-Versions-6-0-6-1-6-1-7-1-7-0-4-1-have-been-released'],
    ['Rubyのバージョンごとのサポート期限', 'https://www.ruby-lang.org/en/downloads/branches/'],
    ['ADR', 'https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions'],
    ['特定電子メール法とSMS（総務省）', 'https://www.soumu.go.jp/main_sosiki/joho_tsusin/d_syohi/m_mail.html'],
    ['リダイレクトの繰り返し（MDN）', 'https://developer.mozilla.org/ja/docs/Web/HTTP/Guides/Redirections'],
  ],
  review: ['91/1', '91/3', '91/5', '91/6', '92/1', '92/3', '92/6', '93/4', '94/0', '94/1', '95/3', '96/0', '97/0', '97/1', '97/5', '97/6'],
  environment:
    'サービス、会話、提案、調査メモ、件数、日数、差分は架空の事例です。レビューの差分は、教材用の小さなRailsアプリに入れて、Ruby 3.4.8、Rails 8.1.2、MySQL 8.4で実行し、指摘のとおりになることを確認しました。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。RailsとRubyのサポート期限は、2026年12月26日に公式の資料で確認しました。',
  load: () => import('./E16').then((m) => m.Practice),
}
