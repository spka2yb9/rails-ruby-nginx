# frozen_string_literal: true

# 架空のgem label_printer の2つのバージョンで、同じ名札のデータを作る。上書きの有無と、バージョンの確認の有無も変える。
require "bundler"
require "fileutils"
require "json"
require "open3"
require "tmpdir"

HERE = __dir__
FILE = "config/initializers/label_printer.rb"
OVERRIDE, GUARD = %w[override guard].map { |name| File.read(File.join(HERE, "#{name}.rb")) }
PRINT = <<~RUBY
  require "bundler/setup"
  require "label_printer"
  load "#{FILE}" if File.exist?("#{FILE}")
  puts LabelPrinter::Label.new("19:00\\u301C21:00").to_data.encode("UTF-8")
RUBY
SEARCH = "git grep -nE '\\b(prepend|class_eval)\\b|^ *(class|module) (Active|Action|Rails)' config lib"

def app(version, initializer)
  Dir.mktmpdir("override-") do |dir|
    FileUtils.mkdir_p(File.join(dir, "config/initializers"))
    FileUtils.mkdir_p(File.join(dir, "lib"))
    File.write(File.join(dir, "Gemfile"), %(source "https://rubygems.org"\ngem "label_printer", path: "#{HERE}/label_printer/#{version}"\n))
    File.write(File.join(dir, FILE), initializer) if initializer
    Bundler.with_unbundled_env { yield dir, {"BUNDLE_GEMFILE" => File.join(dir, "Gemfile")} }
  end
end

runs = %w[1.4.0 1.5.0].product([["none", nil], ["override", OVERRIDE], ["guarded", GUARD + OVERRIDE]]).map do |version, (code, initializer)|
  app(version, initializer) do |dir, env|
    out, err, status = Open3.capture3(env, "ruby", "-e", PRINT, chdir: dir)
    {version:, code:, ok: status.success?, printed: out.strip, error: err.lines.first.to_s[/: (.*)\n/, 1]}
  end
end

found = app("1.4.0", OVERRIDE) do |dir, env|
  _, status = Open3.capture2e(env, "git init -q . && git add config", chdir: dir)
  raise "gitの準備に失敗しました" unless status.success?
  Open3.capture2e(env, SEARCH, chdir: dir).first.strip
end

# 不具合の報告に付けるプログラムを実行する。gemは一時ディレクトリにインストールし、rubygems.orgには接続しない
reproduced = Dir.mktmpdir("override-") do |home|
  env = {"GEM_HOME" => home, "GEM_PATH" => home}
  Bundler.with_unbundled_env do
    out, status = Open3.capture2e(env, "gem build -q -o #{home}/label_printer.gem label_printer.gemspec && gem install -q --local --no-document #{home}/label_printer.gem", chdir: "#{HERE}/label_printer/1.4.0")
    raise out unless status.success?
    Open3.capture2e(env, "ruby", "#{HERE}/reproduce.rb").first.strip
  end
end

data = {ruby: RUBY_VERSION, search: SEARCH, found:, runs:, reproduced:}
puts JSON.pretty_generate(data)
File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
