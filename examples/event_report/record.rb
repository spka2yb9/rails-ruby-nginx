# frozen_string_literal: true

require "coverage"
require "fileutils"
require "open3"
require "tmpdir"
require_relative "setup"

HERE = __dir__
REPORT = "app/models/event_report.rb"
SPEC = "spec/models/event_report_spec.rb"

def sh(*command, chdir:, env: {})
  out, status = Open3.capture2e(env, *command, chdir:)
  raise "#{command.join(' ')}\n#{out}" unless status.success?
  out
end

# 前任の担当者が残したコミット。日付と作者を固定し、毎回同じコミットハッシュにする。
COMMITS = [
  ["2027-05-11", "開催レポートを追加する", "参加予定の人数と、用意する資料の部数を表示する。"],
  ["2027-05-25", "定員に対する率の小数点以下を切り捨てる",
   "定員200人の講演会で予約が199人のときに「定員の100%」と表示され、\n主催者が電話の問い合わせに満席と答えていた。"],
  ["2027-06-08", "イベント8では率を表示しない", nil],
  ["2027-06-15", "今日の申し込みの件数を表示する", nil],
  ["2027-06-22", "締め切り後のキャンセルを別に数える",
   "資料は前日の18時に印刷会社へ注文する。\nその後のキャンセルは注文から減らせないので、部数に含める。"],
  ["2027-07-02", "仮予約の人の資料を用意しない", "資料が2部余ったと連絡があった。"]
].freeze

# 履歴を作り、gitで調べた結果を返す。
def history
  Dir.mktmpdir("history-") do |dir|
    sh("git", "init", "-q", "-b", "main", ".", chdir: dir)
    COMMITS.each.with_index(1) do |(date, subject, body), number|
      sh("git", "apply", File.join(HERE, "history", "#{number}.diff"), chdir: dir)
      sh("git", "add", "-A", chdir: dir)
      who = {"NAME" => "maintainer", "EMAIL" => "maintainer@example.test", "DATE" => "#{date}T10:00:00+0900"}
      env = who.flat_map { |k, v| [["GIT_AUTHOR_#{k}", v], ["GIT_COMMITTER_#{k}", v]] }.to_h
      sh("git", "commit", "-q", *[subject, body].compact.flat_map { |m| ["-m", m] }, chdir: dir, env:)
    end
    raise "履歴の最後が、今のファイルと違います" unless File.read(File.join(dir, REPORT)) == File.read(File.join(HERE, REPORT))
    git = ->(*args) { sh("git", "-c", "core.abbrev=7", *args, chdir: dir).chomp }
    {log: git["log", "--oneline", "--", REPORT],
     search: git["log", "-S.floor", "--oneline", "--", REPORT],
     blame: git["blame", "-s", "--abbrev=6", REPORT].lines.map(&:chomp),
     commits: git["log", "--reverse", "--format=%h"].lines.map(&:chomp).zip(COMMITS).map { |hash, (date, subject, body)| {hash:, date:, subject:, body:} }}
  end
end

# コードとテストを一時ディレクトリにコピーし、差分を適用する。
def workspace(patches = [])
  Dir.mktmpdir("report-") do |dir|
    %w[app spec].each { |d| FileUtils.cp_r(File.join(HERE, d), dir) }
    patches.each { |name| sh("git", "apply", File.join(HERE, "steps", "#{name}.diff"), chdir: dir) }
    yield dir
  end
end

def rewrite(file, before, after)
  code = File.read(file)
  raise "書き換える行が見つかりません #{before}" unless code.scan(before).size == 1
  File.write(file, code.sub(before) { after })
end

# 別のプロセスでRSpecを実行し、結果と、実行された行を返す。
def run(patches: [], tags: [], change: nil, spec: nil)
  workspace(patches) do |dir|
    file = File.join(dir, REPORT)
    rewrite(file, *change) if change
    rewrite(File.join(dir, SPEC), *spec) if spec
    result = File.join(dir, "result.json")
    from, to = IO.pipe
    child = fork do
      from.close
      Coverage.start(lines: true, branches: true)
      load file
      code = RSpec::Core::Runner.run([File.join(dir, SPEC), "--format", "json", "--out", result, *tags.flat_map { |t| ["--tag", t] }])
      to.write(JSON.generate(Coverage.result.fetch(file)))
      to.close
      exit!(code)
    end
    to.close
    coverage = JSON.parse(from.read)
    Process.wait(child)
    examples = JSON.parse(File.read(result)).fetch("examples").map do |e|
      {name: e["description"], passed: e["status"] == "passed", message: e.dig("exception", "message")&.strip}
    end
    lines = coverage["lines"].each.with_index(1).reject { |count, _| count.nil? }
    branches = coverage["branches"].values.flat_map(&:values)
    {examples:, ran: lines.reject { |count, _| count.zero? }.map(&:last), missed: lines.select { |count, _| count.zero? }.map(&:last),
     branches: [branches.count(&:positive?), branches.size]}
  end
end

LEVELS = {"typical" => %w[typical], "kinds" => %w[typical kinds], "edges" => %w[typical kinds edges]}.freeze
MISTAKES = {
  "held" => [' unless r.status == "held"', ""],
  "eight" => ["if @event.id != 8", "if true"],
  "round" => [".floor", ".round"],
  "exact" => [">= @event.closes_at", "> @event.closes_at"],
  "today" => ['where("DATE(created_at) = ?", Date.current)', "where(created_at: Date.current.all_day)"]
}.freeze
STEPS = [
  ["1_name", []], ["2_count", %w[1_name]], ["3_count", %w[1_name]], ["4_held", %w[1_name 3_count]],
  ["5_copies", %w[1_name 3_count 4_held]], ["6_today", %w[1_name 3_count 4_held 5_copies]], ["rewrite", []]
].freeze

data = {**VERSIONS, git: sh("git", "--version", chdir: HERE)[/\d+\.\d+/], **history}
# 期待値が分からないまま実行し、失敗のメッセージから今の出力を読み取る。
data[:unknown] = run(tags: %w[typical], spec: [/eq\(\["参加予定 2人.*?\]\)/, "eq(:unknown)"]).dig(:examples, 0, :message)
data[:levels] = LEVELS.map { |level, tags| {level:, **run(tags:)} }
data[:mistakes] = MISTAKES.map do |mistake, change|
  {mistake:, found: LEVELS.select { |_, tags| run(tags:, change:)[:examples].any? { |e| !e[:passed] } }.keys}
end
data[:steps] = STEPS.map { |step, before| {step:, examples: run(patches: [*before, step])[:examples]} }

# 6つの手順が終わった後のコード。
workspace(%w[1_name 3_count 4_held 5_copies 6_today]) { |dir| FileUtils.cp(File.join(dir, REPORT), File.join(HERE, "final.rb")) }
File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts data[:steps].map { |s| "#{s[:step]} 失敗#{s[:examples].count { |e| !e[:passed] }}件" }
