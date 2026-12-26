# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "tmpdir"

Dir.chdir(__dir__)

# コマンドを実行し、出力を返す。gemの置き場所など、このマシンのパスが残っていたら止める。
def run(*command, dir: ".", fail: true)
  out, status = Open3.capture2e(*command, chdir: dir)
  raise "#{command.join(" ")}\n#{out}" if fail && !status.success?
  raise "パスが残っています\n#{out}" if out.include?(Dir.home) || out.include?(Dir.tmpdir)
  out
end

def rspec(*options, dir: ".")
  result = JSON.parse(run("bundle", "exec", "rspec", *options, "--format", "json", dir:, fail: false))
  failed = result["examples"].select { |e| e["status"] == "failed" }
  { total: result.dig("summary", "example_count"),
    failed: failed.map { |e| [e["description"], e.dig("exception", "class"), e.dig("exception", "message").strip.gsub(/\n{2,}/, "\n")] } }
end

gems = %w[rubocop rubocop-rails-omakase steep rbs activesupport]
records = { versions: { ruby: RUBY_VERSION, **gems.to_h { |name| [name.to_sym, Gem.loaded_specs.fetch(name).version.to_s] } } }
records[:fees] = %w[before added early_return table].to_h { |name| [name, rspec("-r", "./fees/#{name}.rb", "fee_spec.rb")] }

# 種類や項目を1つ増やしたときに変わる場所と行の数。どの書き方でも、同じ値になることを確認する。
LIST = <<~RUBY
  kinds = %w[general student child senior]
  rows = kinds.map do |kind|
    next KINDS[kind]&.then { |k| [k.label, k.price, k.document, (k.badge if k.respond_to?(:badge))] } if defined?(KINDS)
    [label(kind), price(kind), document(kind), (badge(kind) if respond_to?(:badge, true))] if label(kind)
  end
  p rows.compact
RUBY
records[:kinds] = %w[more_kinds more_items].to_h do |change|
  lists = %w[cases table classes].map { |way| run("ruby", "-r", "./kinds/#{change}/#{way}.rb", "-e", LIST) }
  raise lists.join if lists.uniq.size > 1
  counts = %w[cases table classes].to_h do |way|
    diff = run("git", "diff", "--no-index", "-U0", "kinds/#{way}.rb", "kinds/#{change}/#{way}.rb", fail: false)
    [way, { places: diff.scan(/^@@/).size, lines: diff.scan(/^\+(?!\+)/).size }]
  end
  [change, counts]
end
records[:delegate] = run("bundle", "exec", "ruby", "kinds/delegate.rb").lines(chomp: true)
records[:card] = run("ruby", "kinds/card.rb").lines(chomp: true)

RUBOCOP = %w[bundle exec rubocop --cache false].freeze
# RuboCopを実行した後の、出力、元のコードとの差分、テストの結果
def receipt(*steps, with: [])
  Dir.mktmpdir do |dir|
    FileUtils.cp_r("receipt", "#{dir}/a")
    FileUtils.cp_r("receipt", "#{dir}/b")
    with.each { |from| FileUtils.cp_r("#{from}/.", "#{dir}/b") }
    output = steps.map { |options| run(*RUBOCOP, *options, dir: "#{dir}/b", fail: false) }.last
    patch = run("git", "diff", "--no-index", "--no-prefix", "-U20", "a/app", "b/app", dir:, fail: false)
    { output:, patch:, spec: rspec(dir: "#{dir}/b"),
      **%w[.rubocop.yml .rubocop_todo.yml].filter_map { |f| [f.to_sym, File.read("#{dir}/b/#{f}")] if File.exist?("#{dir}/b/#{f}") }.to_h }
  end
end
records[:rubocop] = {
  check: receipt([]),
  safe: receipt(["-a"]),
  all: receipt(["-A"]),
  fixed: receipt([], with: ["receipt_fixed"]),
  todo: receipt(%w[--auto-gen-config --no-auto-gen-timestamp], [])
}

# 型を検査した出力と、同じコードを動かした結果。成功したときの出力の最後に付く絵文字は取り除く。
def types(*dirs, call:, prototype: false)
  Dir.mktmpdir do |dir|
    %w[Steepfile lib sig].each { |name| FileUtils.cp_r("types/#{name}", dir) }
    dirs.each { |from| FileUtils.cp_r("types/#{from}/.", dir) }
    File.write("#{dir}/sig/fees.rbs", run("bundle", "exec", "rbs", "prototype", "rb", "lib/fees.rb", dir:)) if prototype
    output = run("bundle", "exec", "steep", "check", "--jobs", "1", dir:, fail: false)
    files = Dir["#{dir}/lib/*.rb"].sort.flat_map { |f| ["-r", f] }
    script = "begin; p(#{call}); rescue => e; puts \"\#{e.class}: \#{e.message}\"; end"
    { output: output.gsub(/^(# Type checking files:|[.F]+)$/, "").gsub(/\p{Emoji_Presentation}/, "").squeeze("\n").strip,
      sig: File.read("#{dir}/sig/fees.rbs"), call:,
      result: run("ruby", *files, "-e", script).strip }
  end
end
unknown = 'FeeTable.new.total("シニア", 2)'
form = 'FeeForm.new.total({"name" => "一般", "people" => "3"})'
records[:steep] = {
  prototype: types(call: unknown, prototype: true),
  typed: types(call: unknown),
  handled: types("handled", call: unknown),
  form: types("handled", "form", call: form),
  converted: types("handled", "form", "converted", call: form)
}
# ハッシュの [ ] が返す nil も調べる設定（本文だけで触れる）
records[:strict] = types("handled", "form", "converted", "strict", call: form)
File.write("records.json", "#{JSON.pretty_generate(records)}\n")
