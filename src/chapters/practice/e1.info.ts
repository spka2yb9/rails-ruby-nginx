import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e1',
  nav: '写真教室の募集ページ',
  part: '募集ページを初めて開く',
  title: '写真教室の募集ページを作る',
  intro:
    '次の依頼は写真教室の募集ページです。主催者への返信を考え、テストが通るようにコードを直し、後輩の変更をレビューしましょう。',
  sections: ['依頼への返信', 'テストが通るコード', '差分のレビュー'],
  terms: [
    '演習 練習 依頼 返信 質問 受け入れ条件 作らないもの 曖昧',
    '演習 練習 インスタンス変数 ローカル変数 strip コントローラー ビュー RSpec',
    '演習 練習 コードレビュー 差分 パス エスケープ raw テスト 読み上げ',
  ],
  sources: [
    ['Railsガイドのビューの概要', 'https://guides.rubyonrails.org/action_view_overview.html'],
    ['raw', 'https://api.rubyonrails.org/classes/ActionView/Helpers/OutputSafetyHelper.html#method-i-raw'],
  ],
  review: ['1/1', '3/0', '4/0', '5/0'],
  environment:
    'テストはブラウザの中で動くRuby 3.4で実行します。RSpecは、同じ書き方で動く教材用の小さな実装です。依頼文と差分は架空の事例です。',
  load: () => import('./E1').then((m) => m.Practice),
}
