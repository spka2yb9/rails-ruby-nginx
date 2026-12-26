# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "rbconfig"
require "tmpdir"

# Ubuntu 24.04のコンテナを1台のサーバーとして使う。cronとRubyは、このPCのものを読み取り専用で渡す。
# MySQLのコンテナとネットワークを共有するので、アプリからは127.0.0.1:3306に見える。
class Server
  APP = File.join(__dir__, "app")
  RELEASE = "/srv/events/releases/20270618090000"
  # Ubuntuのsystemdがサービスに渡すPATH。cron.serviceは -P を付けて起動するので、この値がコマンドに引き継がれる。
  SYSTEM_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin"
  LIBRARIES = "/usr/lib/x86_64-linux-gnu"
  STAGING = {RAILS_ENV: "staging", DB_NAME: "rails_lab_recording", DB_PASSWORD: ENV.fetch("LAB_PASSWORD")}.freeze

  SETUP = <<~SH
    set -e
    ls -d /opt/libraries/* > /etc/ld.so.conf.d/zz-lab.conf; ldconfig
    mkdir -p /opt/ruby /srv/events/shared/log /var/spool/cron/crontabs; ln -s "$RUBY/bin" /opt/ruby/bin
    ln -sf /usr/share/zoneinfo/Asia/Tokyo /etc/localtime
    userdel ubuntu 2>/dev/null || true; useradd -u "$OWNER" -m -s /bin/bash deploy; groupadd crontab
    chgrp crontab /var/spool/cron/crontabs; chmod 1730 /var/spool/cron/crontabs
    install -D -o root -g deploy -m 640 /lab/staging.env /etc/events/staging.env
    ln -s #{RELEASE} /srv/events/current; chown -R deploy /srv/events/shared
    touch /etc/crontab /lab/syslog
    /opt/ruby/bin/ruby -rsocket -e '
      log = Socket.new(:UNIX, :DGRAM).tap { _1.bind(Socket.sockaddr_un("/dev/log")) }
      File.chmod(0666, "/dev/log")
      File.open("/lab/syslog", "a") { |f| f.sync = true; loop { f.puts log.recv(4096) } }' &
    touch /lab/ready
    exec sleep infinity
  SH

  attr_reader :lab

  # network はMySQLのコンテナのID。省くと、ネットワークなしで起動する。
  def initialize(network: nil, env: {}, now: nil)
    @lab, @release = Dir.mktmpdir("lab-"), Dir.mktmpdir("release-")
    FileUtils.chmod(0o777, @lab)
    FileUtils.cp_r("#{APP}/.", @release)
    FileUtils.ln_s("/srv/events/shared/log", "#{@release}/log")
    File.write("#{@lab}/now", now) if now
    put("staging.env", lines(env))
    prefix = RbConfig::CONFIG["prefix"]
    mounts = {prefix => prefix, "/usr/share/zoneinfo" => "/usr/share/zoneinfo", "/usr/sbin/cron" => "/usr/sbin/cron",
              "/usr/bin/crontab" => "/usr/bin/crontab", "/etc/pam.d/cron" => "/etc/pam.d/cron", LIBRARIES => "/opt/libraries/system",
              **extra_libraries}
    @id = run("docker", "run", "--rm", "-d", "--label", "rails-lab=dev", "--network", network ? "container:#{network}" : "none",
              "-e", "RUBY=#{prefix}", "-e", "OWNER=#{Process.uid}", "-v", "#{@lab}:/lab", "-v", "#{@release}:#{RELEASE}",
              *mounts.flat_map { |from, to| ["-v", "#{from}:#{to}:ro"] }, "ubuntu:24.04", "bash", "-c", SETUP).strip
    wait("サーバーの起動") { File.exist?("#{@lab}/ready") }
  end

  # Rubyとmysql2が使うライブラリのうち、OSの標準の場所にないもの。
  def extra_libraries
    files = [RbConfig.ruby, Gem::Specification.find_by_name("mysql2").full_gem_path + "/lib/mysql2/mysql2.so"]
    paths = files.flat_map { |f| `ldd #{f}`.scan(%r{=> (/\S+)}).flatten }
    paths.reject { |p| p.start_with?("/usr/lib", "/lib", RbConfig::CONFIG["prefix"]) }.map { |p| File.dirname(File.realpath(p)) }
      .uniq.each_with_index.to_h { |dir, i| [dir, "/opt/libraries/extra#{i}"] }
  end

  # 担当者がSSHで接続したときのターミナル。環境変数はすでに読み込んである。
  def terminal(command)
    shell("set -a; . /etc/events/staging.env; PATH=/opt/ruby/bin:$PATH; cd /srv/events/current; #{command}")
  end

  # deploy ユーザーでコマンドを実行し、出力と終了ステータスを返す。
  def shell(command, env = {"PATH" => SYSTEM_PATH, "HOME" => "/home/deploy", "LANG" => "C.UTF-8"})
    out, status = Open3.capture2e("docker", "exec", "-u", "deploy", @id, "env", "-i", *env.map { |k, v| "#{k}=#{v}" }, "bash", "-c", command)
    {output: clean(out), status: status.exitstatus}
  end

  def crontab(lines) = root("crontab -u deploy -", lines.join("\n") + "\n")
  def start_cron = root("env -i LANG=C.UTF-8 PATH=#{SYSTEM_PATH} setsid /usr/sbin/cron -f -P >/dev/null 2>&1 &")
  def root(command, input = "") = run("docker", "exec", "-i", @id, "bash", "-c", command, stdin_data: input)
  # 環境変数のファイルを書き換える。中身は管理者（root）と、グループの deploy だけが読める。
  def env=(values)
    root("cat > /etc/events/staging.env", lines(values))
  end
  def put(name, text = "") = File.write("#{@lab}/#{name}", text)
  def read(name) = clean(File.read("#{@lab}/#{name}"))
  # 教材に載せる範囲の印は除く。エラーに出る行番号を、画面のコードと合わせるため。
  def release(path, text) = File.write("#{@release}/#{path}", text.lines.grep_v(/^\s*#(end)?region/).join)
  def lab?(name) = File.exist?("#{@lab}/#{name}")

  def kill = system("docker", "kill", @id, out: File::NULL, err: File::NULL)

  def close
    kill
    [@lab, @release].each { FileUtils.rm_rf(_1) }
  end

  def wait(what, limit: 90)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + limit
    until yield
      raise "#{what}を待ちましたが、#{limit}秒でタイムアウトしました" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline
      sleep 0.1
    end
  end

  private

  def lines(values) = values.map { |k, v| "#{k}=#{v}\n" }.join

  def run(*command, **options)
    out, status = Open3.capture2e(*command, **options)
    status.success? ? out : raise("失敗しました　#{command.first(3).join(' ')}\n#{out}")
  end

  def clean(text) = text.gsub(RbConfig::CONFIG["prefix"], "/opt/ruby").gsub(RELEASE, "/srv/events/current").rstrip
end
