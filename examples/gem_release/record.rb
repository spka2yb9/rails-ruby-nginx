# frozen_string_literal: true

# 公開された直後のバージョンが、bundle update でどう選ばれるかを調べる。外部には接続しない。
require "fileutils"
require "json"
require "open3"
require "tmpdir"
require_relative "server"

HERE = __dir__
BUNDLE = %w[bundle _4.1.2_].freeze
OLD_BUNDLE = %w[bundle _2.6.9_].freeze # Ruby 3.4.8に付いているバージョン。待つ日数の設定がない
DAY = 24 * 60 * 60

def run(dir, *command, env: {})
  out, status = Open3.capture2e(env, *command, chdir: dir)
  [out, status.success?]
end

# 作るたびに中身が変わらないように、ファイルの日時を固定する。
def build(dir, out)
  run(dir, "gem", "build", "name_badge.gemspec", "--output", out, env: { "SOURCE_DATE_EPOCH" => "1811376000" })
    .then { |text, ok| ok or abort text }
  out
end

# 番号は1.4.0のまま、中身を「乗っ取り」の1.4.1と同じものに変えたgem。
def swap(work)
  dir = File.join(work, "swap")
  FileUtils.cp_r(File.join(HERE, "taken"), dir)
  spec = File.join(dir, "name_badge.gemspec")
  File.write(spec, File.read(spec).sub("1.4.1", "1.4.0"))
  build(dir, File.join(work, "swapped.gem"))
end

# インストールせずに2つのバージョンを取り出し、差分を調べる。
def unpack(work, files)
  dir = File.join(work, "unpack")
  FileUtils.mkdir_p(dir)
  server = GemServer.new
  server.publish("1.4.0", files["old"], Time.now)
  server.publish("1.4.1", files["taken"], Time.now)
  commands = %w[1.4.0 1.4.1].flat_map do |version|
    [["gem", "fetch", "name_badge", "-v", version, "--clear-sources", "--source", "#{server.url}/"], ["gem", "unpack", "name_badge-#{version}.gem"]]
  end
  env = { "LAB_MARK" => "#{dir}/mark", "HOME" => dir }
  output = commands.map do |command|
    text, ok = run(dir, *command, env:)
    ok or abort text
    text.gsub("#{dir}/", "").strip
  end
  diff, = run(dir, "git", "diff", "--no-index", "name_badge-1.4.0", "name_badge-1.4.1")
  stat, = run(dir, "git", "diff", "--no-index", "--stat", "name_badge-1.4.0", "name_badge-1.4.1")
  { output:, ran: File.exist?("#{dir}/mark"), stat: stat.lines(chomp: true), diff: diff.lines(chomp: true) }
ensure
  server&.stop
end

# 1.4.0を使っているアプリを用意し、ブロックの中で起きたことの後に、コマンドを1つ実行する。
def app(files, checksums: true, cooldown: nil, install: true, bundle: BUNDLE)
  Dir.mktmpdir do |dir|
    server = GemServer.new
    server.publish("1.4.0", files["old"], Time.now - (60 * DAY))
    gemfile = ->(options = "") { File.write("#{dir}/Gemfile", %(source "#{server.url}"#{options}\n\ngem "name_badge"\n)) }
    gemfile.()
    env = { "BUNDLE_APP_CONFIG" => "#{dir}/.bundle", "BUNDLE_USER_HOME" => "#{dir}/home", "BUNDLE_PATH" => "#{dir}/gems",
            "BUNDLE_LOCKFILE_CHECKSUMS" => checksums.to_s, "LAB_MARK" => "#{dir}/mark" }
    run(dir, *bundle, install ? "install" : "lock", env:).then { |text, ok| ok or abort text }
    gemfile.(", cooldown: #{cooldown}") if cooldown
    before = File.read("#{dir}/Gemfile.lock")
    command = yield server
    out, ok = run(dir, *bundle, *command, env:)
    html, = run(dir, *bundle, "exec", "ruby", "-rname_badge", "-e", 'puts NameBadge.html("<b>青木</b>")', env:)
    after = File.read("#{dir}/Gemfile.lock")
    clean = ->(text) { text.gsub(server.url, "https://gems.example.com").gsub(dir, "").lines(chomp: true) }
    { command: ["bundle", *command].join(" "), ok:, version: after[/name_badge \((.+)\)/, 1],
      ran: File.exist?("#{dir}/mark"), html: ok ? html.strip : nil, output: clean.(out),
      lock: { removed: clean.(before) - clean.(after), added: clean.(after) - clean.(before) } }
  ensure
    server&.stop
  end
end

result = Dir.mktmpdir do |work|
  files = %w[old taken fix].to_h { [_1, build(File.join(HERE, _1), File.join(work, "#{_1}.gem"))] }
  release = ->(name, age) { ->(server) { server.publish("1.4.1", files[name], Time.now - age) } }
  { "taken" => release.("taken", DAY), "fix" => release.("fix", DAY / 12) } => releases

  updates = releases.transform_values do |publish|
    { "none" => [nil, []], "wait" => [7, []], "now" => [7, %w[--cooldown 0]] }.transform_values do |cooldown, options|
      app(files, cooldown:) { publish.(_1); ["update", "name_badge", *options] }
    end
  end

  # 待つ日数を書いたGemfileを、設定を知らないBundlerで使う。
  old = app(files, cooldown: 7, bundle: OLD_BUNDLE) { releases["taken"].(_1); %w[update name_badge] }

  swapped_gem = swap(work)
  # 別のPCで、同じGemfile.lockからインストールする。配布サーバーの1.4.0は、違う中身に置き換わっている。
  swapped = [false, true].to_h do |checksums|
    [checksums, app(files, checksums:, install: false) { _1.publish("1.4.0", swapped_gem, Time.now - (60 * DAY)); ["install"] }]
  end
  versions = { ruby: RUBY_VERSION, rubygems: Gem::VERSION, bundler: run(work, *BUNDLE, "--version").first[/[\d.]+/],
               old_bundler: run(work, *OLD_BUNDLE, "--version").first[/[\d.]+/] }
  { versions:, updates:, old:, swapped:, unpack: unpack(work, files) }
end
puts JSON.pretty_generate(result)
