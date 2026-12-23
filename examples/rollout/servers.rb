# frozen_string_literal: true

require "date"
require "fileutils"
require "json"
require "net/http"
require "open3"
require "shellwords"
require "socket"
require "tmpdir"

# Linuxのnamespaceでファイル、プロセス、ホスト名を分離した環境を作り、サーバーの代わりに使う。
# /srv は環境ごとに別のディレクトリになる。ネットワークは分離せず、127.0.10.x を1台ずつ割り当てる。
module Lab
  HERE = __dir__
  WORK = Dir.mktmpdir("rollout-lab-")
  PASS = %w[LAB_PORT LAB_PASSWORD REDIS_URL].freeze
  @servers, @containers = [], []

  module_function

  def servers = @servers

  def run(*command, **options)
    out, status = Open3.capture2e(*command, **options)
    status.success? ? out : abort("失敗しました　#{command.join(' ')}\n#{out}")
  end

  # 進捗をターミナルに出力する。records.json には保存しない。
  def lap(what)
    @began ||= Process.clock_gettime(Process::CLOCK_MONOTONIC)
    warn format("%5.1f秒　%s", Process.clock_gettime(Process::CLOCK_MONOTONIC) - @began, what)
  end

  def wait(what, limit: 25)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + limit
    until (value = yield)
      stuck(what, limit) if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline
      sleep 0.03
    end
    value
  end

  def stuck(what, limit)
    logs = Dir["#{WORK}/*/srv/{puma,sidekiq,orders}.log"].map { |f| "== #{f}\n#{File.readlines(f).last(ENV.fetch("LAB_TAIL", 12).to_i).join}" }
    warn(@redis.keys("*").sort.map { |k| "#{k} #{@redis.type(k)} #{@redis.type(k) == 'list' ? @redis.lrange(k, 0, -1) : ''}" }) if @redis
    @servers.each { |s| warn s.sh("ps aux | tail -n +3; ls -R /srv/gates") }
    abort "#{logs.join}#{limit}秒でタイムアウトしました　#{what}"
  end

  def redis
    require "redis"
    @redis ||= begin
      id = run("docker", "run", "--rm", "-d", "--label", "rails-lab=rollout", "-p", "127.0.0.1::6379", "redis:8").strip
      @containers << id
      port = run("docker", "port", id, "6379/tcp")[/\d+$/]
      ENV["REDIS_URL"] = "redis://127.0.0.1:#{port}/0"
      client = Redis.new(url: ENV["REDIS_URL"])
      wait("Redis") { client.ping rescue nil }
      client
    end
  end

  # バージョンごとに1コミットずつ積んだリポジトリを作り、バージョン名とコミットハッシュの対応を返す。
  def repository(versions)
    source = "#{WORK}/repository"
    FileUtils.mkdir_p(source)
    fixed = {"GIT_AUTHOR_DATE" => "2026-12-20T09:00:00+09:00", "GIT_COMMITTER_DATE" => "2026-12-20T09:00:00+09:00",
             "GIT_CONFIG_GLOBAL" => "/dev/null"}
    git = ->(*args) { run(fixed, "git", "-c", "user.name=lab", "-c", "user.email=lab@example.test", *args, chdir: source) }
    git.("init", "-q", "-b", "main")
    versions.to_h do |name|
      FileUtils.cp_r(name == versions.first ? "#{HERE}/app/." : "#{HERE}/versions/#{name}/.", source)
      git.("add", "-A")
      git.("commit", "-q", "-m", name)
      git.("tag", name)
      [name, git.("rev-parse", "HEAD").strip]
    end
  end

  # ローカルからCapistranoを実行し、出力と終了コードを返す。
  # ブロックを渡すと、deploy.rb を書き換えてから実行する。extra は production.rb に追加するサーバーの設定。
  def cap(*tasks, extra: "", **env)
    local = "#{WORK}/local"
    FileUtils.rm_rf(local)
    FileUtils.cp_r("#{HERE}/capistrano", local)
    config = File.read("#{local}/config/deploy.rb")
    config = yield(config) if block_given?
    File.write("#{local}/config/deploy/production.rb", extra, mode: "a")
    File.write("#{local}/config/deploy.rb", config + "\nload \"#{HERE}/backend.rb\"\n")
    @servers.each(&:script)
    out, status = Open3.capture2e({"LAB_WORK" => WORK, "COLUMNS" => "200", "BUNDLE_GEMFILE" => "#{HERE}/Gemfile", "USER" => "tanto",
                                   **env.transform_keys(&:to_s)},
                                  "bundle", "exec", "cap", "production", *tasks, chdir: local)
    lap("cap #{tasks.join(' ')}　終了コード #{status.exitstatus}")
    FileUtils.rm_f(out.scan(%r{/tmp/git-ssh-\h+\.sh}).uniq)
    [out, status.exitstatus]
  end

  # Capistranoの出力を、タスク、コマンド、実行したユーザーとサーバーに分ける。実行時間は保存しない。
  def read_log(out)
    tasks = []
    out.gsub(/git-ssh-\h+/, "git-ssh-events").each_line(chomp: true) do |line|
      case line
      when /\A {6}(?:INFO )?(\D.*)/ then tasks.last[:note] = [*tasks.last[:note], $1]
      when /\A\d\d:\d\d ([\w:]+)\z/ then tasks << {task: $1, steps: []}
      when /\A {4}([✔✘]) (\d\d) (\S+)/ then step(tasks, $2)[:hosts] |= [$1 == "✔" ? $3 : "#{$3} 失敗"]
      when /\A {6}(\d\d) (.*)/
        found = step(tasks, $1)
        found[:command] ? found[:output] |= [$2] : found[:command] = $2
      end
    end
    # 3台で並列に実行したログは順番が毎回変わるので、ソートする。
    tasks.each do |t|
      t[:note]&.sort!
      t[:steps].each { |s| s[:hosts].sort! }
    end
  end

  def step(tasks, number)
    steps = tasks.last[:steps]
    steps.find { |s| s[:number] == number } || {number:, command: nil, hosts: [], output: []}.tap { steps << _1 }
  end

  # リリースの日時を6月28日から1日ずつの値に、コミットハッシュをバージョン名に置き換えて保存する。
  def save(file, data, revisions)
    text = JSON.pretty_generate(data)
    revisions.each { |name, sha| text = text.gsub(sha, name) }
    text.scan(/releases?[ \/](\d{14})/).flatten.uniq.sort.each_with_index do |old, i|
      text = text.gsub(old, (Date.new(2027, 6, 28) + i).strftime("%Y%m%d100000"))
    end
    abort "記録に残してはいけない値が含まれています" if text.match?(/#{Regexp.escape(WORK)}|#{ENV.fetch('LAB_PASSWORD')}|#{Regexp.escape(Dir.home)}/)
    File.write(file, text + "\n")
  end

  # nginx:1.30.6 のイメージから、実行ファイルと必要なライブラリだけを取り出す。
  def nginx
    @nginx ||= begin
      lib = "/usr/lib/x86_64-linux-gnu"
      files = %w[ld-linux-x86-64.so.2 libc.so.6 libcrypt.so.1 libpcre2-8.so.0 libssl.so.3 libcrypto.so.3 libz.so.1].map { |f| "#{lib}/#{f}" }
      files += %w[/usr/sbin/nginx /etc/nginx/mime.types]
      FileUtils.mkdir_p("#{WORK}/nginx")
      system("docker run --rm --entrypoint tar nginx:1.30.6 -chf - #{files.join(' ')} 2>/dev/null | tar -xf - -C #{WORK}/nginx") or abort "nginx"
      "#{WORK}/nginx#{lib}/ld-linux-x86-64.so.2 --library-path #{WORK}/nginx#{lib} #{WORK}/nginx/usr/sbin/nginx"
    end
  end

  def close
    @servers.each(&:close)
    @containers.each { |id| system("docker", "stop", id, out: File::NULL) }
    FileUtils.rm_rf(WORK)
  end
  # 途中で失敗しても、ほかのスレッドを止めてから後処理を実行する。
  at_exit do
    (Thread.list - [Thread.current]).each(&:kill)
    close
  end

  class Server
    attr_reader :name, :ip, :root

    def initialize(name, number)
      @name, @ip, @root = name, "127.0.10.#{number}", "#{WORK}/#{name}"
      FileUtils.mkdir_p(%W[#{root}/srv/events #{root}/srv/gates])
      File.write("#{root}/address", ip)
      File.write("#{root}/passwd", "deploy:x:1001:1001::/srv:/bin/bash\n")
      setup = "mount --bind #{root}/srv /srv && mount --bind #{root}/passwd /etc/passwd && mount -t proc proc /proc && " \
              "hostname #{name} && exec sleep infinity"
      @unshare = spawn("unshare", "-U", "--map-user=1001", "--map-group=1001", "--keep-caps", "-m", "-u", "-p", "-f",
                       "--kill-child", "bash", "-c", setup)
      @holder = Lab.wait("#{name}の起動") do
        child = File.read("/proc/#{@unshare}/task/#{@unshare}/children").to_i
        child if child.positive? && File.read("/proc/#{child}/comm").strip == "sleep"
      rescue Errno::ENOENT
        nil
      end
      Lab.servers << self
    end

    # 分離した環境の中で実行するコマンド。ここで渡す環境変数は、本番環境なら環境ファイルから読み込む。
    def wrap(command)
      keep = PASS.filter_map { |k| "#{k}=#{ENV[k]}" if ENV[k] }
      ["nsenter", "-t", @holder.to_s, "-U", "-m", "-u", "-p", "--preserve-credentials", "--wd=/", "env", "-i",
       "PATH=#{ENV['PATH']}", "HOME=/srv", "LANG=C.UTF-8", "BIND_ADDRESS=#{ip}", "RAILS_ENV=production",
       "SECRET_KEY_BASE_DUMMY=1", "GIT_CONFIG_COUNT=2",
       "GIT_CONFIG_KEY_0=url.#{WORK}/repository/.git.insteadOf", "GIT_CONFIG_VALUE_0=git@git.example.com:events.git",
       "GIT_CONFIG_KEY_1=safe.directory", "GIT_CONFIG_VALUE_1=*",
       *keep, "bash", "-c", command]
    end

    # backend.rb がSSHの代わりに使うスクリプト。
    def script
      File.write("#{WORK}/on-#{name}", "#!/bin/bash\nexec #{Shellwords.join(wrap('')[..-2])} \"$1\"\n", perm: 0o700)
    end

    def sh(command) = Lab.run(*wrap(command)).strip

    def path(name) = "#{root}/srv/#{name}"

    # プロセスを起動し、ホスト側のPIDを返す。
    def start(command, log)
      spawn(*wrap("exec #{command}"), out: [path(log), "a"], err: %i[child out], pgroup: true)
    end

    # Pumaの各ワーカーが動いているリリース。
    def worker_dirs = stats["worker_status"].map { |w| sh("readlink /proc/#{w['pid']}/cwd")[/\d{14}.*/] }
    def current = sh("readlink /srv/events/current")[/\d{14}/]

    # このサーバーのNginxを、8080番ポートで起動する。
    def nginx(server)
      configure_nginx(server)
      start("#{Lab.nginx} -p /srv/nginx/ -c nginx.conf -e logs/error.log -g 'daemon off;'", "nginx.log")
      Lab.wait("#{name}のNginx") { TCPSocket.new(ip, 8080).close || true rescue nil }
    end

    def configure_nginx(server)
      FileUtils.mkdir_p(%W[#{path("nginx/logs")} #{path("nginx/tmp")}])
      types = "#{WORK}/nginx/etc/nginx/mime.types"
      temps = %w[client_body proxy fastcgi uwsgi scgi].map { |t| "#{t}_temp_path tmp/#{t};" }.join(" ")
      Lab.nginx
      File.write(path("nginx/nginx.conf"), <<~CONF)
        pid logs/nginx.pid;
        events { worker_connections 128; }
        http {
        include #{types}; #{temps}
        access_log off;
        #{server.gsub("127.0.0.1", ip)}
        }
      CONF
    end

    # 設定をリロードする。古いワーカーは、処理中のリクエストを終えてから停止する。
    def reload_nginx(server)
      worker = -> { sh("pgrep -P $(cat /srv/nginx/logs/nginx.pid) || true").split }
      before = worker.()
      configure_nginx(server)
      sh("kill -HUP $(cat /srv/nginx/logs/nginx.pid)")
      Lab.wait("Nginxのリロード") { (worker.() - before).any? }
      # マスタープロセスは新しいワーカーを起動した0.1秒後に、古いワーカーに終了を指示する。
      sleep 0.4
    end

    # Sidekiqが終了したら、current から起動し直す。本番環境ではsystemdが起動し直す。
    def sidekiq(timeout: 25, concurrency: 5)
      command = "bundle exec sidekiq -c #{concurrency} -q default -q mailers -t #{timeout}"
      loop_ = "while [ -e /srv/gates/run ]; do cd /srv/events/current && #{command}; done"
      FileUtils.touch(path("gates/run"))
      start("bash -c #{loop_.shellescape}", "sidekiq.log")
    end

    def signal_sidekiq(signal) = sh("pkill -#{signal} -f '^sidekiq 7'")

    def stop_sidekiq
      FileUtils.rm_f(path("gates/run"))
      signal_sidekiq("KILL")
      Lab.wait("Sidekiqの終了") { sh("pgrep -c -f '^sidekiq 7' || true") == "0" }
    end

    # 前回の呼び出し以降に増えたログを、日時とIDを除いて返す。
    def sidekiq_log
      lines = File.exist?(path("sidekiq.log")) ? File.readlines(path("sidekiq.log"), chomp: true) : []
      fresh = lines.drop(@seen.to_i)
      @seen = lines.size
      fresh.filter_map { |l| l[/ (?:INFO|WARN|ERROR): (.*)/, 1]&.gsub(/ \(Job ID: [^)]+\)| in [\d.]+ms/, "") }
    end

    def puma
      pid = start("bundle exec --gemfile=/srv/events/current/Gemfile puma -C /srv/events/current/config/puma.rb", "puma.log")
      Lab.wait("#{name}のPuma") { stats&.fetch("booted_workers") == 2 }
      pid
    end

    def stop_puma(signal = "TERM")
      sh("pkill -#{signal} -f '^puma 7'")
      Lab.wait("#{name}のPumaの終了") { sh("pgrep -c -f '^puma' || true") == "0" }
    end

    # pumactl stats と同じ内容を、コントロールサーバーのソケットから取得する。
    def stats
      UNIXSocket.open(path("events/shared/control.sock")) do |s|
        s.write("GET /stats HTTP/1.0\r\n\r\n")
        JSON.parse(s.read.split("\r\n\r\n", 2).last)
      end
    rescue SystemCallError, JSON::ParserError
      nil
    end

    def request(method, target, port: 9292, body: nil, read: 15, headers: {})
      # ブラウザと同じAcceptヘッダーを付け、HTMLのリクエストにする。
      headers = {"Accept" => "text/html,application/xhtml+xml;q=0.9", "Connection" => "close", **headers}
      Net::HTTP.start(ip, port, read_timeout: read, open_timeout: 3, max_retries: 0) do |http|
        kind = method == :post ? Net::HTTP::Post : Net::HTTP::Get
        http.request(kind.new(target, headers).tap { |r| r.set_form_data(body) if body })
      end
    end

    # gate を作ると、アプリは Recording.wait の位置で止まり、pass を呼ぶまで待つ。
    def gate(name) = FileUtils.mkdir_p(path("gates/#{name}"))
    def ungate(name) = FileUtils.rm_rf(path("gates/#{name}"))
    def pass(name) = FileUtils.touch(path("gates/#{name}/#{format('%.6f', Process.clock_gettime(Process::CLOCK_MONOTONIC))}"))
    def reached?(name) = File.exist?(path("gates/#{name}.waiting"))

    def close
      Process.kill(:KILL, @holder)
      Process.wait(@unshare)
    rescue SystemCallError
      nil
    end
  end
end
