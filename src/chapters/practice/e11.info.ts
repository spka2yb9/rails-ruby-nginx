import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e11',
  nav: '朝だけ遅い受付の調査',
  part: 'リクエストがどこで待つかを調べる',
  title: '朝だけ遅くなる受付を調べる',
  intro:
    '粗大ごみの収集を申し込むサイトで、受付が始まる朝8時30分だけ、完了画面が開くまでに9秒かかりました。ログから待っていた場所を計算し、同僚が用意した設定の変更をレビューしてから、明日の朝までに行うことを決めます。',
  sections: ['待ち時間の内訳', '設定の変更のレビュー', 'コネクション数の点検', '明日の朝までの対応'],
  terms: [
    '演習 練習 Ruby ログ解析 rt urt Completed ミリ秒 内訳 正規表現 スレッドの空き待ち',
    '演習 練習 レビュー puma.rb threads preload_app! proxy_buffering proxy_read_timeout client_max_body_size proxy_pass fork',
    '演習 練習 Ruby コネクションプール max_connections スレッド プロセス CI 点検 合計',
    '演習 練習 記述 原因 仮説 事実 外部サービス トランザクション backlog pool_capacity 対応 提案',
  ],
  sources: [
    ['Nginxのログに出力できる値', 'https://nginx.org/en/docs/http/ngx_http_log_module.html#log_format'],
    ['proxy_pass とパスの置き換え', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass'],
    [
      'ワーカーの起動時に実行する before_worker_boot',
      'https://puma.io/puma/Puma/DSL.html#before_worker_boot-instance_method',
    ],
    ['stats の項目（Puma）', 'https://github.com/puma/puma/blob/v7.2.0/docs/stats.md'],
    ['コネクションプールの設定', 'https://guides.rubyonrails.org/v8.1/configuring.html#database-pooling'],
    ['MySQLのコネクションの上限', 'https://dev.mysql.com/doc/refman/8.4/en/too-many-connections.html'],
  ],
  review: ['61/3', '63/0', '64/3', '65/2', '66/2', '66/3', '67/2'],
  environment:
    '問い合わせ、ログ、差分は架空の事例です。ログの書式は、第61章と第66章の実行記録と同じです。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。',
  load: () => import('./E11').then((m) => m.Practice),
}
