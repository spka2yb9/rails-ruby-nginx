# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "tmpdir"

data = {}
Dir.mktmpdir do |dir|
  FileUtils.cp_r(File.join(__dir__, "app"), dir)
  app = File.join(dir, "app")
  common = {"RAILS_ENV" => "development", "DB_PORT" => nil, "MEMBER_SERVICE_URL" => nil}
  # 会員サービスのURLは、手順書に載せた例と同じ値を使う
  sample = File.readlines(File.join(app, "config/env.sample")).grep(/=/).to_h { |line| line.strip.split("=", 2) }
  run = lambda do |env, *command|
    out, status = Open3.capture2e(common.merge(env), *command, chdir: app)
    # スタックトレースの行は、PCのディレクトリの名前を含むので残さない。所要時間は毎回変わるので伏せる
    lines = out.gsub(/\d+\.\d{4}s/, "（秒）").lines.map(&:strip).reject { |line| line.empty? || line.include?(dir) || line.include?("/gems/") }
    {ok: status.success?, lines:}
  end

  bin = File.expand_path("~/.rbenv/versions/3.3.0/bin")
  data[:ruby] = Bundler.with_unbundled_env { run.call({"PATH" => "#{bin}:/usr/bin:/bin"}, "bundle", "install", "--local") }
  prepare = %w[ruby bin/rails db:prepare]
  data[:env] = run.call({}, *prepare)
  # ほかの処理のMySQLに接続しないように、3306番で何も待ち受けていないネットワークの中で実行する
  data[:mysql] = run.call(sample, "unshare", "-Urn", "sh", "-c", 'ip link set lo up; exec "$@"', "sh", *prepare)
  database = {"DB_PORT" => ENV.fetch("LAB_PORT"), "DB_PASSWORD" => ENV.fetch("LAB_PASSWORD")}
  data[:done] = run.call(sample.merge(database), *prepare)
  data[:tables] = run.call(sample.merge(database), "ruby", "bin/rails", "runner", "puts ActiveRecord::Base.connection.tables.sort")
end
raise data.inspect unless data.values.map { |step| step[:ok] } == [false, false, false, true, true]
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts JSON.pretty_generate(data)
