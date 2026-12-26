# frozen_string_literal: true

# 3つのgemの公開情報をまとめ、予約サービスのGemfileに1つ加えたときの変化を調べる。
require "fileutils"
require "json"
require "open3"
require "time"
require "tmpdir"

HERE = __dir__
EXAMPLES = File.expand_path("..", HERE)
API = ENV.fetch("API")

def api(name, kind) = JSON.parse(File.read("#{API}/#{name}.#{kind}.json"))

# 2009年7月25日は、以前の配布サイトのバージョンをRubyGems.orgにまとめて登録した日。
# RubyGems.orgの画面（app/models/version.rb の authored_at）と同じように、この日のバージョンは作成日を使う。
IMPORTED = "2009-07-25"
def published(version)
  created, built = version.values_at("created_at", "built_at").map { _1[0, 10] }
  created == IMPORTED && built <= IMPORTED ? built : created
end

def candidate(name)
  gem, versions, owners = %w[gem versions owners].map { api(name, _1) }
  stable = versions.reject { _1["prerelease"] }
  { name:, version: gem["version"], released: gem["version_created_at"][0, 10], versions: stable.size,
    years: stable.map { published(_1)[0, 4] }.tally.sort.to_h, downloads: gem["downloads"],
    dependencies: gem["dependencies"]["runtime"].map { "#{_1["name"]} #{_1["requirements"]}" },
    licenses: gem["licenses"].to_a, owners: owners.size, mfa_required: gem["mfa_required"] == true || gem["metadata"]["rubygems_mfa_required"] == "true" }
end

def sh(dir, *command)
  Bundler.with_unbundled_env { Open3.capture2e(*command, chdir: dir) }
end

def specs(dir)
  Bundler::LockfileParser.new(File.read("#{dir}/Gemfile.lock")).specs.to_h { |s| [s.name, s.version.to_s] }
end

# 予約サービスのGemfileに1行加え、増えたgemと、ライセンスの照合の結果を返す。
def add(line, dir_name = nil)
  Dir.mktmpdir do |dir|
    FileUtils.cp("#{EXAMPLES}/Gemfile.lock", dir)
    FileUtils.cp("#{HERE}/licenses.rb", dir)
    FileUtils.cp_r("#{HERE}/#{dir_name}", dir) if dir_name
    File.write("#{dir}/Gemfile", [File.read("#{EXAMPLES}/Gemfile"), line].compact.join("\n"))
    before = specs(dir)
    text, status = sh(dir, "bundle", "lock", "--local")
    abort text unless status.success?
    after = specs(dir)
    out, status = sh(dir, "bundle", "exec", "ruby", "-e", "$stdout.sync = true; load 'licenses.rb'")
    { added: after.except(*before.keys).map { |name, version| "#{name} #{version}" },
      changed: before.select { |name, version| after[name] != version }.keys, output: out.lines(chomp: true), ok: status.success? }
  end
end

def size(name)
  files = Dir["#{Gem::Specification.find_by_name(name).full_gem_path}/lib/**/*.rb"]
  { name:, files: files.size, lines: files.sum { File.foreach(_1).count } }
end

licenses, = sh(EXAMPLES, "bundle", "exec", "ruby", "-rjson", "-e",
               'puts JSON.generate(Bundler.load.specs.reject { _1.name == "bundler" }.map(&:licenses))')
result = {
  checked: "2026-12-25",
  candidates: %w[icalendar ri_cal vpim ice_cube].map { candidate(_1) },
  size: %w[icalendar ice_cube].map { size(_1) },
  licenses: JSON.parse(licenses).tally.sort_by { |names, count| [-count, names] }.map { |names, count| { names:, count: } },
  check: {
    now: add(nil), icalendar: add('gem "icalendar", "2.14.0"'),
    event_badge: add('gem "event_badge", path: "event_badge"', "event_badge"),
    event_feed: add('gem "event_feed", path: "event_feed"', "event_feed")
  }
}
puts JSON.pretty_generate(result)
