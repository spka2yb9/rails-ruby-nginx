# frozen_string_literal: true

# デプロイするバージョンの指定と、2つのデプロイが重なった場合を、一時ディレクトリへのデプロイで調べる。
require "fileutils"
require "json"
require "open3"
require "timeout"
require "tmpdir"

WORK = Dir.mktmpdir("pipeline-")
at_exit { FileUtils.rm_rf(WORK) }
FIXED = {"GIT_AUTHOR_DATE" => "2027-07-09T09:00:00+09:00", "GIT_COMMITTER_DATE" => "2027-07-09T09:00:00+09:00", "GIT_CONFIG_GLOBAL" => "/dev/null"}.freeze

def run(env, *command, chdir:)
  out, status = Open3.capture2e(env, *command, chdir:)
  status.success? ? out : abort("失敗しました　#{command.join(' ')}\n#{out}")
end
def git(*args, chdir: "#{WORK}/repository") = run(FIXED, "git", "-c", "user.name=lab", "-c", "user.email=lab@example.test", *args, chdir:).strip

# PRを1つマージするごとに、mainにコミットが1つ増える。
def merge(name)
  File.write("#{WORK}/repository/VERSION", name)
  git("add", "-A")
  git("commit", "-q", "-m", name)
  (@names ||= {})[git("rev-parse", "HEAD")] = name
  git("rev-parse", "HEAD")
end
def deploy(stage, branch = nil, gate: nil)
  sleep 1.1 # リリースの名前は秒までなので、前のデプロイと同じ名前にならないように待つ。
  env = {"LAB_REPOSITORY" => "#{WORK}/repository", "LAB_SERVERS" => "#{WORK}/servers", "BRANCH" => branch, "LAB_GATE" => gate}
  out = run(env, "bundle", "exec", "cap", stage, "deploy", chdir: "#{WORK}/capistrano")
  FileUtils.rm_f(out.scan(%r{/tmp/git-ssh-\h+\.sh}).uniq)
end
# サーバーで選ばれているリリースのコミットを、PRの番号に置き換えて返す。
def current(stage) = @names.fetch(File.read("#{WORK}/servers/#{stage}/current/REVISION").strip)

FileUtils.cp_r("#{__dir__}/capistrano", WORK)
FileUtils.mkdir_p("#{WORK}/repository")
git("init", "-q", "-b", "main")
merge("#213")
first = merge("#214")
deploy("staging")
data = {checked: current("staging")}
# ステージングで確認している間に、次のPRがマージされる。
second = merge("#215")
deploy("production")
data[:by_main] = current("production")
deploy("production", first)
data[:by_commit] = current("production")

# #214のデプロイの途中で、#215のデプロイを始める。#215が先に終わる。
gate = "#{WORK}/gate"
releases = "#{WORK}/servers/production/releases"
before = Dir.children(releases).size
slow = Thread.new { deploy("production", first, gate:) }
Timeout.timeout(20) { sleep 0.05 until Dir.children(releases).size > before }
deploy("production", second)
data[:overlap] = {fast: current("production")}
FileUtils.touch(gate)
slow.join
data[:overlap][:slow] = current("production")

# アクションのタグは、別のコミットに付け直せる。固定したSHAは変わらない。
git("tag", "v1", first)
data[:tag] = {before: @names.fetch(git("rev-parse", "v1^{commit}"))}
git("tag", "-f", "v1", second)
data[:tag][:after] = @names.fetch(git("rev-parse", "v1^{commit}"))
puts JSON.generate(data)
