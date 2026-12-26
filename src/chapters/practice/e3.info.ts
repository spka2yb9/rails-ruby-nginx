import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e3',
  nav: '学童保育の連絡帳',
  part: '本人と主催者の操作を分ける',
  title: '学童保育の連絡帳アプリを直す',
  intro:
    '写真の業者から、保護者の連絡が全部見えていると電話がありました。連絡を読める人の判定を直し、おやつの注文数を計算するコードのコンフリクトを解消します。続けて、連絡を取り消す機能の差分をレビューし、最後に、子どもの健康の情報を一覧に表示したいという依頼に返信しましょう。',
  sections: ['連絡を読める人', 'コンフリクトの解消', '取り消し機能の差分', '健康カードの依頼への返信'],
  terms: [
    '演習 練習 Ruby ポリシー 認可 権限 許可 アカウントの種類 保護者 担任 nil 比較 include? private',
    '演習 練習 Ruby Git コンフリクト マージ HEAD SyntaxError select reject 締め切り 取り消し マージコミット',
    '演習 練習 レビュー 差分 html_safe XSS スクリプト ログ 個人情報 with_lock 変更履歴 403 404 button_to white-space',
    '演習 練習 記述 依頼 返信 アレルギー 健康 個人情報 見られる人 filter_parameters 暗号化 バックアップ 保存期間 削除',
  ],
  sources: [
    ['git mergeのリファレンス', 'https://git-scm.com/docs/git-merge'],
    ['Rubyの select', 'https://docs.ruby-lang.org/en/3.4/Array.html#method-i-select'],
    ['Railsの button_to', 'https://api.rubyonrails.org/classes/ActionView/Helpers/UrlHelper.html#method-i-button_to'],
    ['RailsでのXSSへの対策', 'https://guides.rubyonrails.org/security.html#cross-site-scripting-xss'],
    ['CSSの white-space', 'https://developer.mozilla.org/ja/docs/Web/CSS/white-space'],
    [
      '放課後児童クラブ運営指針解説書',
      'https://www.cfa.go.jp/assets/contents/node/basic_page/field_ref_resources/0abf2f27-1ebe-4fa2-bab8-362dd67ffc4b/f1a423bd/20250328_policies_kosodateshien_houkago-jidou_hourei-tsuuti_58.pdf',
    ],
  ],
  review: ['14/0', '14/4', '15/1', '16/1', '17/0', '17/3', '17/4', '18/0', '19/1'],
  environment:
    '学童保育のアプリ、連絡、差分は架空の事例です。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。Person、Child、Contact、Absenceはモデルの代わりになる小さなコードで、データベースには接続しません。',
  load: () => import('./E3').then((m) => m.Practice),
}
