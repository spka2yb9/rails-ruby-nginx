import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e9',
  nav: '忘れ物の検索',
  part: '予約の受付方法を増やす',
  title: '忘れ物の検索を乗客に公開する',
  intro:
    '鉄道会社の忘れ物センターがバス会社の忘れ物も登録し、乗客が自分で検索できるページを公開します。登録から漏れた傘を手がかりに取り込みの処理を直し、公開前の差分をレビューしてから、バス会社のメールに返信しましょう。',
  sections: ['一覧の取り込み', '公開前の差分のレビュー', 'バス会社への返信'],
  terms: [
    '演習 練習 Ruby 一覧 取り込み CSV インポート 登録済み 重複 管理番号 行番号 rescue 例外 raise NoMethodError 再実行',
    '演習 練習 レビュー セキュリティ before_action skip_before_action as_json innerHTML textContent unsafe_inline CSP nonce url_from Brakeman 誤検知 アクセス権',
    '演習 練習 記述 返信 APIトークン JavaScript 漏えい 無効 再発行 CORS 個人情報 持ち主の確認 期限',
  ],
  sources: [
    ['Rubyの例外の処理', 'https://docs.ruby-lang.org/en/3.4/syntax/exceptions_rdoc.html'],
    [
      'Railsの接続できないときの例外',
      'https://api.rubyonrails.org/classes/ActiveRecord/ConnectionNotEstablished.html',
    ],
    ['Railsの as_json', 'https://api.rubyonrails.org/classes/ActiveModel/Serializers/JSON.html'],
    ['Railsの redirect_to と url_from', 'https://api.rubyonrails.org/classes/ActionController/Redirecting.html'],
    [
      'MDN　CSPの unsafe-inline',
      'https://developer.mozilla.org/ja/docs/Web/HTTP/Reference/Headers/Content-Security-Policy',
    ],
    ['MDN　innerHTML', 'https://developer.mozilla.org/ja/docs/Web/API/Element/innerHTML'],
    ['Brakemanの誤検知の記録', 'https://brakemanscanner.org/docs/ignoring_false_positives/'],
    ['MDN　CORS', 'https://developer.mozilla.org/ja/docs/Web/HTTP/Guides/CORS'],
  ],
  review: ['48/3', '48/4', '49/1', '50/1', '50/2', '53/1', '53/2', '53/3', '53/4'],
  environment:
    '忘れ物センターのアプリ、連絡、差分は架空の事例です。差分への指摘のうち、別のサイトへのリダイレクト、消した before_action、CSPの設定による違いは、同じ書き方の小さなアプリをRails 8.1.2とGoogle Chrome 148で動かして確認しました。Rubyのテストはブラウザの中で動くRuby 3.4で実行します。受付処理は代わりのコードで、データベースには接続しません。',
  load: () => import('./E9').then((m) => m.Practice),
}
