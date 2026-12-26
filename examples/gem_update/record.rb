# frozen_string_literal: true

# Railsの更新に付ける指定ごとに、バージョンが変わるgemを調べる。Gemfile.lockを書き換えるだけで、gemはインストールしない。
# rubygems.orgに公開されているバージョンを使うので、実行した日によって結果が変わる。
require "bundler"
require "json"
require "tmpdir"

examples = File.expand_path("..", __dir__)
gemfile = File.read("#{examples}/Gemfile").sub('gem "rails", "8.1.2"', 'gem "rails", "~> 8.1.2"')
def versions(dir)
  Bundler::LockfileParser.new(File.read("#{dir}/Gemfile.lock")).specs.to_h { |s| [s.name, s.version.to_s] }
end

total = nil
runs = ["", "rails", "rails --conservative"].map do |option|
  Dir.mktmpdir do |dir|
    File.write("#{dir}/Gemfile", gemfile)
    File.write("#{dir}/Gemfile.lock", File.read("#{examples}/Gemfile.lock"))
    before = versions(dir)
    total = before.size
    Bundler.with_unbundled_env { system("bundle", "lock", "--update", *option.split, chdir: dir, out: File::NULL, exception: true) }
    after = versions(dir)
    { option:, changed: before.filter_map { |name, from| [name, from, after[name]] if after[name] != from } }
  end
end
puts JSON.pretty_generate(date: Time.now.strftime("%Y-%m-%d"), bundler: Bundler::VERSION, total:, runs:)
