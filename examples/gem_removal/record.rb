# frozen_string_literal: true

# Draperを使うアプリからgemを消す2つの手順と、同じ画面の5通りの書き方を記録する。
require "bundler"
require "json"
require "open3"
require "tmpdir"

HERE = __dir__
PATH_TO_GEMS = ENV["BUNDLE_PATH"]
EXTRA = { "before" => "draper", "draper" => "draper", "active_decorator" => "active_decorator", "view_component" => "view_component" }.freeze

def app(dir, kind)
  out, err, status = Open3.capture3(*["bundle", "exec", "ruby", "#{HERE}/app.rb", dir, kind, EXTRA[File.basename(dir)]].compact)
  status.success? or abort err
  { result: JSON.parse(out.lines.last), error: err[/(?:NoMethodError|NameError) .*$/] }
end

def search(pattern, state = "before")
  out, = Open3.capture2("git", "grep", "--no-index", "-inE", pattern, "--", ".", chdir: "#{HERE}/#{state}")
  out.lines(chomp: true)
end

# gemを1つ加えた、または何も加えないGemfileで、Gemfile.lockに書かれるgemの名前。
def locked(*lines)
  Bundler.with_unbundled_env do
    Dir.mktmpdir do |dir|
      File.write("#{dir}/Gemfile", ['source "https://rubygems.org"', 'gem "rails", "8.1.2"', 'gem "mysql2", "0.5.7"', 'gem "json", "~> 2.9"', *lines].join("\n"))
      out, status = Open3.capture2e({ "BUNDLE_PATH" => PATH_TO_GEMS, "BUNDLE_GEMFILE" => "#{dir}/Gemfile" }.compact, "bundle", "lock", "--local", chdir: dir)
      status.success? or abort out
      Bundler::LockfileParser.new(File.read("#{dir}/Gemfile.lock")).specs.map(&:name)
    end
  end
end

base = locked
versions = { "draper" => "4.0.6", "active_decorator" => "1.6.1", "view_component" => "4.25.0" }
added = versions.to_h { |name, version| [name, locked(%(gem "#{name}", "#{version}")) - base] }
ways = %w[helper card draper active_decorator view_component].to_h do |way|
  files = Dir["#{HERE}/ways/#{way}/app/**/*.*"].reject { _1.include?("/controllers/") || _1.include?("/views/") }.sort
  [way, { files: files.map { _1.delete_prefix("#{HERE}/ways/#{way}/") }, lines: files.sum { File.foreach(_1).count },
          gems: added.fetch(way, []), page: app("ways/#{way}", "page")[:result] }]
end
result = {
  versions: { ruby: RUBY_VERSION, rails: "8.1.2", **versions },
  searches: { "draper" => search("draper"), "draper|decorat" => search("draper|decorat") },
  states: %w[before hasty done].to_h { |state| [state, { **app(state, "spec"), left: search("draper|decorat", state) }] },
  removed: added["draper"], total: base.size, ways:
}
# 用意したアプリが壊れていれば、記録せずに止める。
passed = result[:states].transform_values { |state| state[:result].map { _1["ok"] } }
passed == { "before" => [true] * 3, "hasty" => [true, false, false], "done" => [true] * 3 } or abort passed.inspect
pages = ways.values.map { _1[:page]["html"] }
pages.uniq.size == 1 && pages.first.include?("伊藤 さん（双眼鏡A、9月4日まで）") or abort pages.inspect
puts JSON.pretty_generate(result)
