import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const lines = `Nginx 7c1e09b2 POST /pickups 303 upstream=127.0.0.1:9292 upstream_status=303 rt=9.412 urt=9.408
Rails [7c1e09b2] Completed 303 See Other in 3127ms (ActiveRecord: 21.4ms (4 queries, 0 cached))`

export const breakdown: RubyTask = {
  kind: 'ruby',
  file: 'lib/breakdown.rb',
  start: `class Breakdown
  # nginx と rails には、ログの1行を渡す
  def initialize(nginx, rails)
    @rt = nginx[/ rt=(\\S+)/, 1].to_f
    @urt = nginx[/ urt=(\\S+)/, 1].to_f
    @completed = rails[/ in (\\d+)ms/, 1].to_i
  end

  def to_h
    {
      client: @rt - @urt,
      waiting: @urt - @completed,
      rails: @completed,
    }
  end

  def longest
    to_h.max_by { |_name, time| time }.first
  end
end`,
  spec: {
    file: 'spec/lib/breakdown_spec.rb',
    code: `RSpec.describe Breakdown do
  let(:nginx) do
    "POST /pickups 303 rt=9.412 urt=9.408"
  end
  let(:rails) do
    "Completed 303 See Other in 3127ms"
  end

  it "3つの区間に分け、ミリ秒の整数で返す" do
    result = Breakdown.new(nginx, rails)
    expect(result.to_h)
      .to eq(client: 4, waiting: 6281,
             rails: 3127)
  end

  it "一番長い区間を答える" do
    result = Breakdown.new(nginx, rails)
    expect(result.longest).to eq(:waiting)
  end

  it "urtのほうが長くても、負の時間を返さない" do
    line = "GET /pickups/8 200 rt=0.101 urt=0.102"
    log = "Completed 200 OK in 82ms"
    expect(Breakdown.new(line, log).to_h)
      .to eq(client: 0, waiting: 20, rails: 82)
  end

  it "Railsに転送していない画像も調べられる" do
    line =
      "GET /assets/map.png 200 rt=2.310 urt=-"
    expect(Breakdown.new(line, nil).to_h)
      .to eq(client: 2310, waiting: 0, rails: 0)
  end
end`,
  },
  answer: `class Breakdown
  # nginx と rails には、ログの1行を渡す
  def initialize(nginx, rails)
    @rt = milliseconds(nginx[/ rt=(\\S+)/, 1])
    @urt = milliseconds(nginx[/ urt=(\\S+)/, 1])
    @completed = rails ? rails[/ in (\\d+)ms/, 1].to_i : 0
  end

  def to_h
    {
      client: [@rt - @urt, 0].max,
      waiting: @urt - @completed,
      rails: @completed,
    }
  end

  def longest
    to_h.max_by { |_name, time| time }.first
  end

  private

  def milliseconds(seconds)
    (seconds.to_f * 1000).round
  end
end`,
}

export const change: ReviewTask = {
  kind: 'review',
  title: '朝の受付が遅い問題の対策',
  diff: `@@ config/puma.rb
-threads 5, 5
+threads 10, 10
 workers 2
 preload_app!
+
+# 住所の確認サービスとの接続を使い回す
+$address = TCPSocket.new("address.internal", 7000)
@@ config/database.yml
   max_connections: <%= ENV.fetch("RAILS_MAX_THREADS") { 5 } %>
   checkout_timeout: 5
@@ /etc/nginx/conf.d/pickup.conf
 server {
   listen 80;
+  access_log /var/log/nginx/access.log route;
+  proxy_buffering off;
+  proxy_read_timeout 120s;
+  client_max_body_size 100m;
 
   location / {
     proxy_pass http://127.0.0.1:9292;
   }
+
+  location /photos/ {
+    proxy_pass http://127.0.0.1:9292/;
+  }
 }`,
  notes: [
    {
      line: 2,
      label: '必ず直す',
      text: 'database.yml のプールの上限は、環境変数がなければ5本のままです。スレッドだけを10本にすると、同じワーカーの6件目からはDBのコネクションの空きを待ち、5秒を過ぎると500エラーになります。スレッドの数とプールの上限の両方で RAILS_MAX_THREADS を使い、合計がMySQLの上限に収まるかも計算してください。',
    },
    {
      line: 7,
      label: '必ず直す',
      text: 'マスタープロセスで作った接続は、forkした2つのワーカーに引き継がれます。1つの接続を同時に使うと、別の人の住所の確認結果を受け取るおそれがあります。before_worker_boot の中でワーカーごとに接続を作り、同じワーカーのスレッド同士でも共有しないようにしてください。',
    },
    {
      line: 14,
      label: 'よい点',
      text: 'リクエストIDと rt、urt を出力する書式を使っています。待ち時間の内訳を、リクエストごとに計算できるようになります。',
    },
    {
      line: 15,
      label: '必ず直す',
      text: 'サイト全体でバッファリングを無効にしています。回線の遅い人が受け取り終わるまでPumaのスレッドが空かなくなり、朝の待ち時間がさらに長くなります。この行は削除してください。',
    },
    {
      line: 16,
      label: '質問',
      text: 'ロードバランサーのタイムアウトは60秒のままですか。Nginxが先にタイムアウトしなくなるので、504を返すのはロードバランサーになり、Nginxのエラーログに原因が残りません。60秒より長く待つ処理があるなら、どの画面かを教えてください。',
    },
    {
      line: 17,
      label: '必ず直す',
      text: 'どのパスでも100MBまで受け付ける設定です。大きいデータを同時に何件も送られると、一時ファイルでディスクがいっぱいになります。写真を受け取るパスの location にだけ、必要な大きさを指定してください。',
    },
    {
      line: 24,
      label: '必ず直す',
      text: 'proxy_pass の末尾に / があるので、/photos/31 へのリクエストは /31 に変わってRailsに届き、404になります。転送先は location / と同じなので、この location は要りません。',
    },
  ],
}

export const budget: RubyTask = {
  kind: 'ruby',
  file: 'lib/connection_budget.rb',
  start: `class ConnectionBudget
  # limit: MySQLの上限
  # reserved: 作業と監視のために残しておく本数
  def initialize(limit:, reserved:, roles:)
    @limit = limit
    @reserved = reserved
    @roles = roles
  end

  def total
    @roles.sum { |role| role.servers * role.threads }
  end

  def problems
    []
  end
end`,
  support: {
    file: 'lib/role.rb',
    code: `# 同じ設定で動くサーバーのまとまり
Role = Data.define(
  :name, :servers, :processes, :threads, :pool
)`,
  },
  spec: {
    file: 'spec/lib/connection_budget_spec.rb',
    code: `RSpec.describe ConnectionBudget do
  let(:web) do
    Role.new(name: "web", servers: 2,
             processes: 2, threads: 5, pool: 5)
  end
  let(:job) do
    Role.new(name: "job", servers: 1,
             processes: 1, threads: 5, pool: 5)
  end

  def budget(*roles)
    ConnectionBudget.new(limit: 60, reserved: 10,
                         roles: roles)
  end

  it "全プロセスのプールと、残す本数を合計する" do
    expect(budget(web, job).total).to eq(35)
  end

  it "問題がなければ、空の配列を返す" do
    expect(budget(web, job).problems).to eq([])
  end

  it "プールがスレッドより少ないことを知らせる" do
    wide = web.with(threads: 10)
    text = "web: スレッド10本に対し、プールは5本です"
    expect(budget(wide, job).problems)
      .to eq([text])
  end

  it "合計がMySQLの上限を超えることを知らせる" do
    more = web.with(servers: 4,
                    threads: 10, pool: 10)
    expect(budget(more, job).problems)
      .to eq(["合計95本で、上限の60本を超えます"])
  end
end`,
  },
  answer: `class ConnectionBudget
  # limit: MySQLの上限
  # reserved: 作業と監視のために残しておく本数
  def initialize(limit:, reserved:, roles:)
    @limit = limit
    @reserved = reserved
    @roles = roles
  end

  def total
    @reserved + @roles.sum { |role| role.servers * role.processes * role.pool }
  end

  def problems
    short = @roles.select { |role| role.pool < role.threads }
    messages = short.map do |role|
      "#{role.name}: スレッド#{role.threads}本に対し、プールは#{role.pool}本です"
    end
    messages << "合計#{total}本で、上限の#{@limit}本を超えます" if total > @limit
    messages
  end
end`,
}

export const records = `08:31:10  app01のPuma（pumactl stats）
          worker 0  max_threads 5  pool_capacity 0  backlog 9
          worker 1  max_threads 5  pool_capacity 0  backlog 8
08:31:12  Nginxのアクセスログ
          7c1e09b2 POST /pickups 303 rt=9.412 urt=9.408
08:31:12  Railsのログ
          [7c1e09b2] Completed 303 See Other in 3127ms
          (ActiveRecord: 21.4ms (4 queries, 0 cached))
08:31:15  app01のコネクションプール（worker 0）
          size 5  busy 5  idle 0  waiting 0
08:31:15  MySQL
          実行中のSQL 0件  LOCK WAIT 0件
08:31:15  app01のCPU使用率
          12%
08:32:00  住所の確認サービスのレスポンスタイム（1分間の平均）
          2.9秒（昼間は0.3秒）`

export const register = `Pickup.transaction do
  pickup.save!
  # 住所の確認サービスに問い合わせる
  district = AddressCheck.district(pickup.address)
  pickup.update!(district: district)
end`
