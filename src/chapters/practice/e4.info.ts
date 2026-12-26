import type { ChapterInfo } from '../../lesson'

export const chapter: ChapterInfo = {
  id: 'e4',
  nav: '体育館アプリのデプロイ',
  part: 'ステージングサーバーに初めてデプロイする',
  title: '体育館の利用申請アプリをデプロイする',
  intro:
    '町の体育館を借りる人がコートの利用を申請するアプリをステージングサーバーに公開します。設定ファイルの差分をレビューし、アクセスログを判定するコードを直した後、ほかの担当者でも実行できるロールバックの手順書を書きます。',
  sections: ['設定ファイルのレビュー', 'アクセスログの判定', 'ロールバックの手順書'],
  terms: [
    '演習 練習 レビュー systemd ユニットファイル Puma Nginx 設定 root 0.0.0.0 秘密鍵 X-Forwarded-Proto EnvironmentFile WorkingDirectory',
    '演習 練習 アクセスログ 404 502 upstream split 判定 ログ解析',
    '演習 練習 ロールバック 手順書 Capistrano rollback 停止 確認 連絡 判断 条件',
  ],
  sources: [
    ['systemdのサービスの設定', 'https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html'],
    ['Nginxのproxy_set_header', 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header'],
    ['Nginxのログの書式', 'https://nginx.org/en/docs/http/ngx_http_log_module.html#log_format'],
    ['Pumaのbind', 'https://puma.io/puma/Puma/DSL.html#bind-instance_method'],
    ['Capistranoのロールバック', 'https://capistranorb.com/documentation/getting-started/rollbacks/'],
  ],
  review: ['22/1', '23/1', '24/2', '24/3', '25/3', '26/3'],
  environment:
    '差分とログ、ロールバックの状況は架空の事例です。Rubyのテストは、ブラウザの中で動くRuby 3.4で実行します。サーバーには接続しません。',
  load: () => import('./E4').then((m) => m.Practice),
}
