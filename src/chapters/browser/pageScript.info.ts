import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: '50',
  nav: '画面のJavaScript',
  part: '予約の受付方法を増やす',
  title: '画面のJavaScriptからAPIを呼び出す',
  intro:
    '募集ページを開いたままの人にも、最新の残席数を見せたいと相談がありました。小さなJavaScriptを追加し、動かない原因をChromeの開発者ツールで調べます。案内サイトのページへの許可、更新の受け取り方、SPAにする範囲も決めます。',
  sections: ['JavaScriptの配信', 'fetchと画面への表示', '別のオリジンからの呼び出し', '更新の受け取り方', 'SPAにする範囲'],
  terms: [
    'JavaScript script type="module" importmap pin javascript_importmap_tags querySelector dataset setInterval Console null 開発者ツール バンドル esbuild Vite jsbundling-rails package.json Procfile.dev bin/dev',
    'fetch await async response.ok CSRFトークン csrf_meta_tags X-CSRF-Token respond_to Accept 401 innerHTML textContent XSS preventDefault Unexpected token is not valid JSON SyntaxError',
    'CORS オリジン rack-cors Access-Control-Allow-Origin OPTIONS プリフライト Failed to fetch 同一オリジンポリシー',
    'ポーリング SSE Server-Sent Events EventSource ActionController::Live WebSocket Action Cable broadcast cable.yml async Solid Cable Pumaのスレッド リアルタイム',
    'SPA React シングルページアプリケーション フロントエンド 後方互換性 作り直し JavaScriptが無効',
  ],
  sources: [
    ['MDN　script要素', 'https://developer.mozilla.org/ja/docs/Web/HTML/Reference/Elements/script'],
    ['importmap-rails', 'https://github.com/rails/importmap-rails'],
    ['jsbundling-rails', 'https://github.com/rails/jsbundling-rails'],
    ['MDN　fetchの使い方', 'https://developer.mozilla.org/ja/docs/Web/API/Fetch_API/Using_Fetch'],
    ['MDN　innerHTML', 'https://developer.mozilla.org/ja/docs/Web/API/Element/innerHTML'],
    ['MDN　CORS', 'https://developer.mozilla.org/ja/docs/Web/HTTP/Guides/CORS'],
    ['rack-cors', 'https://github.com/cyu/rack-cors'],
    ['RailsのActionController::Live', 'https://api.rubyonrails.org/classes/ActionController/Live.html'],
    ['Railsガイド　Action Cable', 'https://guides.rubyonrails.org/action_cable_overview.html'],
    ['NginxのWebSocketの設定', 'https://nginx.org/en/docs/http/websocket.html'],
  ],
  review: ['17/1', '25/2', '41/4', '49/1'],
  environment:
    'Ruby 3.4.8、Rails 8.1.2、Puma 7.2.0、Chrome 148で実行した記録です。イベントと予約はデータベースを使わずにメモリに置き、Rails標準のTurboは外しました。募集ページが返るまでの時間は、5回の中央値です。',
  glossary: [
    ['importmap', 'JavaScriptのimportに書く名前と、実際のファイルのURLの対応を、HTMLに書いておくブラウザの機能です。', '50/0'],
    ['バンドル', '複数のJavaScriptのファイルを、配信する前に1つのファイルにまとめることです。', '50/0'],
    ['オリジン', 'URLのスキーム（https）、ホスト名、ポート番号の組み合わせです。1つでも違えば、別のオリジンになります。', '50/2'],
    ['CORS', '別のオリジンのページのJavaScriptにレスポンスを渡してよいことを、サーバーがヘッダーで伝える仕組みです。', '50/2'],
    ['プリフライト', '別のオリジンへ一部のリクエストを送る前に、送ってよいかをブラウザがOPTIONSメソッドで問い合わせることです。', '50/2'],
    ['ポーリング', '一定の間隔で問い合わせ、データが変わったかを調べる方法です。', '50/3'],
    ['SSE', '1つのHTTPレスポンスを終わらせずに、サーバーからブラウザへデータを送り続ける方法です。', '50/3'],
    ['WebSocket', '1本の接続を開いたままにし、ブラウザとサーバーのどちらからでもデータを送れる通信の方法です。', '50/3'],
    ['SPA', '最初に受け取ったページの中身をJavaScriptで書き換え、ページを移らずに画面を切り替える作り方です。', '50/4'],
  ],
  load: () => import('./PageScript').then((m) => m.PageScript),
}
