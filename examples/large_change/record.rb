# frozen_string_literal: true

# 届いたプルリクエストをRSpecで調べ、実際のgitで分ける。
#   bash record.sh large_change

require_relative "../merge/world"

LAB = __dir__
GEMS = "#{LAB}/../notices/Gemfile"
# 分けた後のプルリクエスト。順番にマージする。分ける前のブランチから取り出すファイルと、直した後のファイルの場所。
UNITS = [
  {id: "table", branch: "survey-table", base: "main", title: "回答を保存するテーブルを追加する",
   paths: %w[db/migrate app/models/survey_answer.rb app/models/reservation.rb spec/models/survey_answer_spec.rb]},
  {id: "answer", branch: "survey-answers", base: "survey-table", title: "参加者が回答する画面を追加する",
   paths: %w[app/controllers/survey_answers_controller.rb app/views/survey_answers spec/requests/survey_answers_spec.rb]},
  {id: "mail", branch: "survey-mail", base: "survey-answers", title: "アンケートのメールを送る",
   paths: %w[app/mailers/survey_mailer.rb app/views/survey_mailer app/jobs/send_surveys_job.rb
             app/controllers/host/surveys_controller.rb app/views/host/rosters/show.html.erb spec/mailers/survey_mailer_spec.rb
             spec/jobs/send_surveys_job_spec.rb spec/requests/host_surveys_spec.rb]},
  {id: "summary", branch: "survey-summary", base: "survey-mail", title: "主催者が回答を見る画面を追加する",
   paths: %w[app/models/event.rb app/views/host/surveys]},
  {id: "layout", branch: "mail-layout", base: "main", title: "メールの共通レイアウトを変更する",
   paths: %w[app/views/layouts/mailer.html.erb]},
].freeze
# 比べるために、ファイルの種類で分けたもの。内容は届いたときのままにする。
LAYERS = {
  "models" => ["モデルを追加する", "db app/models"],
  "screens" => ["画面とメールを追加する", "app config"],
  "tests" => ["テストを追加する", "spec"],
}.freeze

class Repo < World
  def run(who, command, env: {}, **options)
    super(who, command, env: {"BUNDLE_GEMFILE" => GEMS, "RUBYLIB" => "#{LAB}/support", **env}, **options)
  end

  def copy
    Dir.mktmpdir("large-change-").then do |to|
      FileUtils.cp_r("#{root}/.", to, preserve: true)
      Repo.new(to)
    end
  end

  def git(command) = prepare(:app, command)
  def lay(name) = FileUtils.cp_r("#{LAB}/#{name}/.", dir(:app))
  def commit(message) = git("git add -A && git commit -qm '#{message}'")

  def files(range)
    git("git diff --numstat #{range}").lines.map do |line|
      added, removed, file = line.split
      {file:, added: added.to_i, removed: removed.to_i}
    end
  end

  # support のスペックを実行し、保存された値を返す。
  def measure(name)
    out = "#{root}/measured.json"
    prepare(:app, "bundle exec rspec #{LAB}/support/#{name}_spec.rb", env: {"LAB_OUT" => out})
    JSON.parse(File.read(out))
  end

  def merge(branch) = git("git merge -q --no-ff -m '#{branch} をマージする' #{branch}")

  # マージを取り消し、変わったファイルの数と、送ったメールのURLを開いた結果を返す。
  def revert(branch)
    copy.then do |repo|
      repo.git("git revert -m 1 --no-edit $(git log --merges --format=%h --grep='#{branch} をマージする')")
      {files: repo.files("HEAD~1 HEAD").size, status: repo.measure("open_link")}
    end
  end
end
def tests(result) = result.last
def passed(result) = result[1].zero? ? tests(result).size : abort("失敗したテストがあります\n#{result.first}")

repo = Repo.new
Dir.mkdir(repo.dir(:app))
repo.git("git init -q")
repo.lay("main")
repo.commit("イベントの名簿と予約の確認メール")
before = passed(repo.spec(:app))

# ---- 届いたプルリクエスト。作業した順にコミットしてある
repo.git("git switch -qc survey")
repo.lay("survey")
repo.git("git add app/models db config app/controllers app/views/survey_answers app/views/host/surveys app/views/layouts && git commit -qm 'アンケートを作成中'")
repo.git("git add app && git commit -qm '名簿のボタンとメールを追加'")
repo.commit("テストを追加")
own = repo.spec(:app)
passed(own)
check = "bundle exec rspec #{LAB}/checks/survey_checks_spec.rb"
arrived = {
  log: repo.git("git log --oneline --no-decorate main..survey").lines(chomp: true),
  stat: repo.git("git diff --stat=72 main...survey").lines(chomp: true),
  files: repo.files("main...survey"),
  tests: tests(own).map { it[:name] } - tests(repo.copy.tap { it.git("git switch -q main") }.spec(:app)).map { it[:name] },
  checks: tests(repo.spec(:app, check)),
  queries: repo.measure("count_queries"),
  revert: repo.copy.then { |copy| copy.git("git switch -q main") && copy.merge("survey") && copy.revert("survey") },
}

# ---- ファイルの種類で分ける
count = before
layers = repo.copy.then do |copy|
  copy.git("git switch -q main")
  rows = LAYERS.map do |id, (title, paths)|
    copy.git("git switch -qc #{id} && git restore --source=survey -- #{paths}")
    copy.commit(title)
    copy.git("git switch -q main") && copy.merge(id)
    total = passed(copy.spec(:app))
    {id:, title:, files: copy.files("HEAD~1 HEAD"), tests: total - count}.tap { count = total }
  end
  rows[1][:revert] = copy.revert("screens")
  rows
end

# ---- 使える単位で分ける。実際に入力するコマンドと出力も残す
shown = {}
units = UNITS.map do |unit|
  steps = ["git switch -c #{unit[:branch]} #{unit[:base]}", "git restore --source=survey -- #{unit[:paths].join(" ")}"]
  steps << "git status --short" if unit[:id] == "table"
  shown[unit[:id]] = steps.map { |cmd| {cmd:, out: repo.git(cmd).lines(chomp: true)} }
  if unit[:id] == "answer"
    out = repo.git("printf 's\\ny\\nn\\n' | git restore --source=survey -p config/routes.rb")
    # 端末で実行したときのように、答えた文字を質問の後に表示する。
    answers = %w[s y n]
    typed = out.gsub(/\]\?(?: |\z)/) { "]? #{answers.shift}\n" }
    shown["pick"] = [{cmd: "git restore --source=survey -p config/routes.rb", out: typed.lines(chomp: true)}]
  end
  repo.lay("split/#{unit[:id]}") if Dir.exist?("#{LAB}/split/#{unit[:id]}")
  repo.commit(unit[:title])
  base = repo.copy.tap { it.git("git switch -q --detach #{unit[:base]}") }
  {**unit.slice(:id, :title, :branch, :base), files: repo.files("#{unit[:base]} #{unit[:branch]}"),
   tests: passed(repo.spec(:app)) - passed(base.spec(:app))}
end

# ---- 1つ目を直した後に、後ろの2つのブランチを直した内容の後へ移す
stack = repo.copy.then do |copy|
  copy.git("git switch -q survey-table")
  copy.git("printf '\\n' >> app/models/survey_answer.rb && git commit -qam 'レビューの指摘を直す'")
  copy.git("git switch -q survey-mail")
  ["git rebase --update-refs survey-table", "git log --oneline --decorate-refs=refs/heads main..survey-mail"].map do |cmd|
    {cmd:, out: copy.git("#{cmd} 2>&1").lines(chomp: true)}
  end
end

# ---- 1つ目のコミットをまとめてマージしたとき（Squash and merge）の、2つ目のブランチ
squash = repo.copy.then do |copy|
  copy.git("git switch -q main && git merge -q --squash survey-table && git commit -qm '回答を保存するテーブルを追加する（#1）'")
  log = "git log --oneline --no-decorate main..survey-answers"
  [log, "git rebase --onto main survey-table survey-answers", log].map do |cmd|
    {cmd:, out: copy.git("#{cmd} 2>&1").lines(chomp: true)}
  end
end

# ---- すべてマージした main
repo.git("git switch -q main")
UNITS.each { repo.merge(it[:branch]) }
merged = {
  tests: passed(repo.spec(:app)) - before,
  checks: tests(repo.spec(:app, check)),
  queries: repo.measure("count_queries"),
  revert: repo.revert("survey-summary"),
  left: repo.git("git diff --stat=72 main survey").lines(chomp: true),
}
File.write("#{LAB}/records.json", JSON.pretty_generate({
  versions: {ruby: RUBY_VERSION, git: repo.git("git --version")[/[\d.]+/]}, arrived:, layers:, units:, shown:, stack:, squash:, merged:
}) + "\n")
puts "届いたテスト #{arrived[:tests].size}件、足したテストの失敗 #{arrived[:checks].count { !it[:passed] }}件 → #{merged[:checks].count { !it[:passed] }}件"
puts "SQL #{arrived[:queries].size}本 → #{merged[:queries].size}本"
puts "取り消した後に開いたURL #{arrived[:revert]} #{layers[1][:revert]} → #{merged[:revert]}"
