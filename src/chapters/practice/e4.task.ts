import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const config: ReviewTask = {
  kind: 'review',
  title: 'ステージング環境の設定ファイルを追加',
  diff: `@@ /etc/systemd/system/gym.service
+[Unit]
+Description=Gym Puma
+
+[Service]
+Type=exec
+User=root
+WorkingDirectory=/srv/gym
+ExecStart=/usr/bin/env bundle exec puma -C config/puma.rb
+Restart=on-failure
+RestartSec=3s
+
+[Install]
+WantedBy=multi-user.target
@@ config/puma.rb
+workers 0
+bind "tcp://0.0.0.0:9292"
@@ Nginxの設定ファイル（serverの部分）
+server {
+  listen 443 ssl;
+  server_name staging.gym.example.com;
+  ssl_certificate /etc/nginx/certs/gym.pem;
+  ssl_certificate_key /srv/gym/current/public/gym-key.pem;
+
+  location /assets/ {
+    root /srv/gym/current/public;
+  }
+
+  location / {
+    proxy_pass http://127.0.0.1:9292;
+    proxy_set_header Host $host;
+  }
+}`,
  notes: [
    {
      line: 6,
      label: '必ず直す',
      text: 'Pumaを管理者の root で実行しています。アプリに不具合があると、サーバーのすべてのファイルを読み書きされるおそれがあります。デプロイ用のユーザー deploy で実行してください。',
    },
    {
      line: 7,
      label: '必ず直す',
      text: 'Capistranoでデプロイすると、Gemfileは /srv/gym/current の中に置かれます。このままでは Could not locate Gemfile というエラーで起動に失敗します。/srv/gym/current に変えてください。',
    },
    {
      line: 8,
      label: '必ず直す',
      text: '環境変数のファイルを指定する EnvironmentFile の行がありません。ターミナルで設定した環境変数は、systemdが起動するサービスには渡らないので、データベースに接続できません。',
    },
    {
      line: 9,
      label: 'よい点',
      text: '異常終了したときだけ、3秒待ってから再起動します。担当者が systemctl stop で停止したときは再起動しないので、作業の途中で勝手に起動することもありません。',
    },
    {
      line: 16,
      label: '必ず直す',
      text: '0.0.0.0 は、サーバーが持つすべてのIPアドレスで待ち受ける指定です。ファイアウォールで閉じていなければ、外部からNginxを経由せず、暗号化されていないHTTPでPumaに接続できます。Nginxは同じサーバーで動くので、127.0.0.1 にしてください。',
    },
    {
      line: 22,
      label: '必ず直す',
      text: 'public に置いたファイルは、URLを指定すれば誰でもダウンロードできます。秘密鍵が漏れると、このサーバーになりすまされます。証明書と同じ /etc/nginx/certs に置き、管理者だけが読める権限にしてください。',
    },
    {
      line: 30,
      label: '必ず直す',
      text: 'X-Forwarded-Proto の行がありません。RailsはHTTPで接続されたと判断し、申請を保存した後のリダイレクト先を http:// で始まるURLにします。proxy_set_header X-Forwarded-Proto $scheme; を追加してください。',
    },
  ],
}

export const source: RubyTask = {
  kind: 'ruby',
  file: 'lib/access_log.rb',
  start: `class AccessLog
  def self.source(line)
    return "転送の失敗" if line.include?("502")
    return "Nginx" if line.include?("404")

    "Rails"
  end
end`,
  spec: {
    file: 'spec/lib/access_log_spec.rb',
    code: `RSpec.describe AccessLog do
  it "転送していない404は、Nginxが返したと判定する" do
    line = "GET /assets/map.png 404 " +
           "upstream=- upstream_status=-"
    expect(AccessLog.source(line)).to eq("Nginx")
  end

  it "Pumaに転送した404は、Railsが返したと判定する" do
    line = "GET /courts/8 404 " +
           "upstream=127.0.0.1:9292 " +
           "upstream_status=404"
    expect(AccessLog.source(line)).to eq("Rails")
  end

  it "転送先に接続できなかった502を区別する" do
    line = "GET /courts/1 502 " +
           "upstream=127.0.0.1:9293 " +
           "upstream_status=502"
    expect(AccessLog.source(line))
      .to eq("転送の失敗")
  end

  it "申請番号に502が入っていても、間違えない" do
    line = "GET /requests/502 200 " +
           "upstream=127.0.0.1:9292 " +
           "upstream_status=200"
    expect(AccessLog.source(line)).to eq("Rails")
  end
end`,
  },
  answer: `class AccessLog
  def self.source(line)
    _method, _path, status, upstream = line.split(" ")
    return "Nginx" if upstream == "upstream=-"
    return "転送の失敗" if status == "502"

    "Rails"
  end
end`,
}
