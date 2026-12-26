# frozen_string_literal: true

require "fileutils"
require "open3"
require "tmpdir"

# 記録用のモジュール。コードを一時ディレクトリにコピーし、diffを順に適用してから、
# 別のプロセスでRSpecを実行する。
module Trial
  module_function

  # diffから、変更したファイルごとの行数を数える。
  def numstat(patch)
    out, status = Open3.capture2e("git", "apply", "--numstat", patch, chdir: Dir.tmpdir)
    raise out unless status.success?
    out.lines.map { |l| added, removed, file = l.split; {file:, added: added.to_i, removed: removed.to_i} }
  end

  def run(base:, spec:, patches: [], tags: [], lib: "*.rb")
    Dir.mktmpdir("trial-") do |dir|
      FileUtils.cp_r(File.join(base, "."), dir)
      patches.each do |patch|
        out, status = Open3.capture2e("git", "apply", patch, chdir: dir)
        raise "#{patch} を適用できません\n#{out}" unless status.success?
      end
      result = File.join(dir, "result.json")
      child = fork do
        $VERBOSE = nil
        RSpec.clear_examples
        Dir[File.join(dir, lib)].sort.each { |f| load f }
        yield dir if block_given?
        code = RSpec::Core::Runner.run([spec, "--format", "json", "--out", result, *tags.flat_map { |t| ["--tag", t] }])
        exit!(code)
      end
      Process.wait(child)
      JSON.parse(File.read(result)).fetch("examples").map do |e|
        {name: e["description"], group: e["full_description"].delete_suffix(e["description"]).strip,
         passed: e["status"] == "passed", message: e.dig("exception", "message")&.strip&.squeeze("\n")}
      end
    end
  end
end
