# frozen_string_literal: true

require "fileutils"
require "json"
require "open3"
require "rbconfig"
require "tmpdir"

HERE = __dir__
URL = "git@git.example.com:events.git"
GIT_BIN = File.dirname(ENV.fetch("PATH").split(":").map { |dir| "#{dir}/git" }.find { |file| File.executable?(file) })
SPECS = {}
AUTHORS = {
  deadline: ["締め切りの担当者", "deadline@example.test"],
  roster: ["名簿の担当者", "roster@example.test"],
}.freeze

# 共有リポジトリと2人分のローカルリポジトリを置く一時ディレクトリ。
# 作者、日時、設定を固定し、実行した人のgitの設定は使わない。
class World
  attr_reader :root

  def initialize(root = Dir.mktmpdir("merge-lab-"))
    @root = root
    at_exit { FileUtils.remove_entry(root) if File.exist?(root) }
  end

  # 今の状態を別の一時ディレクトリへ複製し、別の操作を試せるようにする。
  def copy
    Dir.mktmpdir("merge-lab-").then do |to|
      FileUtils.cp_r("#{root}/.", to, preserve: true)
      World.new(to)
    end
  end

  def dir(who) = who == :shared ? "#{root}/shared.git" : "#{root}/#{who}"

  # コマンドを実行し、出力と終了ステータスを返す。minute はコミットに記録する時刻（分）。
  def run(who, command, minute: 0, env: {}, chdir: dir(who))
    name, email = AUTHORS.fetch(who, AUTHORS[:roster])
    time = format("2027-06-01T%02d:%02d:00+0900", 9 + minute / 60, minute % 60)
    settings = {
      "init.defaultBranch" => "main", "user.useConfigOnly" => "true", "gc.auto" => "0", "log.decorate" => "short",
      "log.excludeDecoration" => "refs/remotes/origin/HEAD", "log.excludedecoration" => "refs/bisect/*",
      "url.#{root}/shared.git.insteadOf" => URL,
    }
    out, status = Open3.capture2e(
      {
        "PATH" => "#{GIT_BIN}:#{RbConfig::CONFIG["bindir"]}:/usr/bin:/bin", "HOME" => root, "TZ" => "Asia/Tokyo",
        "LANG" => "C.UTF-8", "GIT_CONFIG_GLOBAL" => "/dev/null", "GIT_CONFIG_SYSTEM" => "/dev/null",
        "GIT_CONFIG_COUNT" => settings.size.to_s, "GIT_TERMINAL_PROMPT" => "0", "GIT_PAGER" => "cat",
        "GIT_EDITOR" => "true", "GIT_AUTHOR_NAME" => name, "GIT_AUTHOR_EMAIL" => email, "GIT_AUTHOR_DATE" => time,
        "GIT_COMMITTER_NAME" => name, "GIT_COMMITTER_EMAIL" => email, "GIT_COMMITTER_DATE" => time,
        "BUNDLE_GEMFILE" => "#{HERE}/../Gemfile", "RUBYLIB" => "#{HERE}/support",
        "LAB_PORT" => ENV["LAB_PORT"], "LAB_PASSWORD" => ENV["LAB_PASSWORD"],
        **settings.each_with_index.flat_map { |(key, value), i| [["GIT_CONFIG_KEY_#{i}", key], ["GIT_CONFIG_VALUE_#{i}", value]] }.to_h,
        **env,
      },
      "bash", "-c", command, chdir:, unsetenv_others: true
    )
    [tidy(out), status.exitstatus]
  end

  # 記録しない準備のコマンド。失敗したら止める。
  def prepare(who, command, **options)
    out, code = run(who, command, **options)
    code.zero? ? out : abort("失敗しました　#{command}\n#{out}")
  end

  def edit(who, path, from, to)
    file = "#{dir(who)}/#{path}"
    text = File.read(file)
    abort "#{path} に対象の行が1つだけある状態にしてください　#{from}" unless text.scan(from).one?
    File.write(file, text.sub(from) { to })
  end

  # RSpecを実行し、ターミナルの出力と、テストごとの結果を返す。ファイルの内容が同じなら、前の結果を使う。
  def spec(who, command = "bundle exec rspec", chdir: dir(who))
    files = Dir.glob("{*.rb,**/*.rb,../*.rb}", base: chdir).uniq.sort.map { |path| [path, File.read("#{chdir}/#{path}")] }
    SPECS[[command, files]] ||= begin
      file = "#{root}/result.json"
      out, code = run(who, command, chdir:, env: {"SPEC_OPTS" => "--format progress --format json --out #{file}"})
      tests = JSON.parse(File.read(file)).fetch("examples").map do |e|
        {name: e["description"], passed: e["status"] == "passed", message: e.dig("exception", "message")&.strip}.compact
      end
      [out, code, tests]
    end
  end

  # git log --graph の出力と、どのブランチからもたどれないコミット。ghosts は比較のために残して表示するコミット。
  def history(who, ghosts = [])
    log = prepare(who, "git log --graph --oneline --decorate --all #{ghosts.join(" ")}")
    alive = prepare(who, "git rev-list --all --abbrev-commit").split
    lines = log.lines(chomp: true).map(&:rstrip)
    {log: lines, lost: lines.filter_map { |l| l[/^[|\\\/ ]*\*[|\\\/ ]* (\h{7}) /, 1] } - alive}
  end

  # コミットごとの作者と親
  def commits(who, ghosts = [])
    prepare(who, "git log --all --format='%h %ae %p' #{ghosts.join(" ")}").lines.to_h do |line|
      hash, email, *parents = line.split
      [hash, {by: AUTHORS.find { |_, author| author.last == email }.first, parents:}]
    end
  end

  private

  # 一時ディレクトリのパス、文字の色、gemや記録用のファイルを指す行、毎回変わる所要時間を取り除く。
  # SSHのURLは、gitが実際に表示する形（ユーザー名を省いた形）にする。
  def tidy(text)
    text.gsub("#{root}/shared.git", "git.example.com:events.git").gsub("#{root}/shared", "git.example.com:events")
      .gsub(%r{#{root}/(?:deadline|roster|ci)/}, "").gsub("#{root}/", "../")
      .gsub(/\e\[[\d;]*m/, "").gsub(%r{^\s*# (?:/|\S*merge/support/).*\n}, "").gsub(/^Finished in .*\n/, "")
      .gsub(/.*\r(?!\n)/, "").sub(/\A\n+/, "").rstrip
  end
end
