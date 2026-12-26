import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e5',
  nav: '欠席連絡アプリの調査',
  part: 'Railsが何をしたかを調べる',
  title: '欠席連絡アプリの不具合を調べる',
  intro:
    '学校の欠席連絡アプリで、3人の先生から「今日の欠席の一覧が開けない」と連絡がありました。ログから次に調べる場所を決めた後、メソッド探索、ミドルウェア、スコープの仕組みを使ってコードを直します。',
  sections: ['ログの読み取り', '見出しのメソッド探索', 'メンテナンス中の画面', '条件を定義する仕組み'],
  terms: [
    '演習 練習 ログ バックトレース 404 500 403 事実 仮説 ルート Blocked hosts strftime nil 問い合わせ',
    '演習 練習 メソッド探索 include prepend super 継承 ancestors モジュール 子クラス',
    '演習 練習 Rack ミドルウェア 503 Retry-After メンテナンス call env',
    '演習 練習 scope define_method extend クロージャ ラムダ メタプログラミング 絞り込み',
  ],
  sources: [
    ['Rubyのメソッド探索', 'https://docs.ruby-lang.org/en/3.4/syntax/calling_methods_rdoc.html#label-Method+Lookup'],
    ['Rackの仕様', 'https://rack.github.io/rack/main/SPEC_rdoc.html'],
    ['Railsにミドルウェアを追加する', 'https://guides.rubyonrails.org/rails_on_rack.html#adding-middleware'],
    ['Retry-After', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After'],
    ['define_method', 'https://docs.ruby-lang.org/en/3.4/Module.html#method-i-define_method'],
  ],
  review: ['27/1', '28/1', '29/1', '29/2', '31/0', '31/2', '31/4'],
  environment:
    '問い合わせは架空の事例です。ログは、同じ例外をRails 8.1.2で発生させて出力した行から、日時と所要時間などを省いて載せています。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。',
  load: () => import('./E5').then((m) => m.Practice),
}
