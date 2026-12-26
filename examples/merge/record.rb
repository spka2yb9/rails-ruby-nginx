# frozen_string_literal: true

# 第19章のコマンドを、本物のgitとRSpecで実行する。
#   bash record.sh merge

require_relative "world"

EVENT = "app/models/event.rb"
RESERVATION = "app/models/reservation.rb"
HEADING = "app/views/rosters/_heading.html.erb"
EVENT_SPEC = "spec/models/event_spec.rb"
RESERVATION_SPEC = "spec/models/reservation_spec.rb"

# 1つの条件で、コマンドを順に実行した記録。リポジトリの状態は、変わったものだけを保存する。
class Scene
  attr_reader :frames, :ghosts, :commits

  def initialize(world, *views)
    @world, @views, @ghosts, @commits, @frames, @seen = world, views, Hash.new { |h, k| h[k] = [] }, {}, [], {}
    add({})
  end

  def step(who, command, **options, &extra)
    out, code = @world.run(who, command, **options)
    add({who:, cmd: command, out:, code:, **(extra ? extra.call(out) : {})})
    out
  end

  def spec(who, command = "bundle exec rspec", **options)
    out, code, tests = @world.spec(who, command, **options)
    add({who:, cmd: command, out:, code:, tests:})
  end

  def add(frame)
    now = @views.to_h { |who| [who, @world.history(who, @ghosts[who])] }
    @views.each { |who| @commits.merge!(@world.commits(who, @ghosts[who])) }
    @frames << {**frame, repos: now.reject { |who, state| @seen[who] == state }}
    @seen = now
  end
end

# IDS は、本文から参照するコミットの名前とハッシュ値
SCENES, CHECKS, COMMITS, IDS = {}, {}, {}, {}
def scene(name, world, *views)
  recorded = Scene.new(world, *views)
  yield recorded
  COMMITS.merge!(recorded.commits)
  SCENES[name] = recorded.frames
end
def commit_id(world, who, name = "HEAD") = world.prepare(who, "git rev-parse --short #{name}")

# ファイルの中の、コメントに word を含むメソッドだけを抜き出す
def excerpt(world, who, path = EVENT, word = "印刷")
  File.read("#{world.dir(who)}/#{path}")[/^  # [^\n]*#{word}[^\n]*\n.*?^  end$/m].lines(chomp: true)
end
def files(world, who, *picks) = {files: picks.map { |path, word| {path:, lines: excerpt(world, who, path, word)} }}

# ---- 2つのコミットがある main
start = World.new
Dir.mkdir(start.dir(:deadline))
FileUtils.cp_r("#{HERE}/repo/.", start.dir(:deadline))
start.prepare(:deadline, "git init -q && git add . && git commit -qm '名簿の印刷を始める18時に変更を締め切る'", minute: 1)
start.edit(:deadline, EVENT, "    reservations.confirmed.order(:id)\n  end\n", <<~'RUBY'.gsub(/^(?=.)/, "  ").then { "    reservations.confirmed.order(:id)\n  end\n\n#{_1}" })
  # 名簿の画面に「印刷」ボタンを表示するか
  def roster_printable?
    reservations.any?
  end
RUBY
start.prepare(:deadline, "git commit -qam '名簿の画面に印刷ボタンを追加する'", minute: 2)

IDS[:button] = commit_id(start, :deadline)
CHECKS[:printable] = excerpt(start, :deadline)

deadline_change = lambda do |world|
  world.edit(:deadline, EVENT, "    reservations.any?\n", "    !open_for_changes? && reservations.any?\n")
  world.edit(:deadline, EVENT_SPEC, "(event.closes_at)).to eq(false)\n  end\n", <<~'RUBY'.then { "(event.closes_at)).to eq(false)\n  end\n\n#{_1.gsub(/^(?=.)/, "  ")}" })
    it "18時になるまで印刷ボタンを表示しない" do
      travel_to(event.closes_at - 1) { expect(event.roster_printable?).to eq(false) }
      travel_to(event.closes_at) { expect(event.roster_printable?).to eq(true) }
    end
  RUBY
end

# ---- 0　ブランチとマージ
readme = "echo 'テストは bundle exec rspec で実行します。' >> README.md && git commit -qam 'READMEにテストの実行方法を書く'"
merged = nil
{ff: nil, moved: "git merge readme", no_ff: nil}.each do |name, other|
  world = start.copy
  world.prepare(:deadline, "git switch -qc readme && #{readme} && git switch -q main", minute: 3) if other
  scene(name, world, :deadline) do |s|
    s.step(:deadline, "git log --oneline#{" main" if other}")
    s.step(:deadline, "git switch -c print-deadline")
    deadline_change.(world)
    s.step(:deadline, "git diff #{EVENT}")
    s.step(:deadline, "git commit -am '18時まで印刷ボタンを隠す'", minute: 5)
    s.step(:deadline, "git switch main")
    s.step(:deadline, other) if other
    s.step(:deadline, "git merge #{"--no-ff " if name == :no_ff}print-deadline", minute: 6)
    s.step(:deadline, "git log --oneline --graph")
  end
  merged = world if name == :ff
  next unless other

  # マージコミットを取り消した後に、同じブランチをもう一度マージする
  undo = world.copy
  undo.prepare(:deadline, "git revert -m 1 HEAD", minute: 7)
  gone = !File.read("#{undo.dir(:deadline)}/#{EVENT}").include?("!open_for_changes?")
  CHECKS[:revert_merge] = {gone:, again: undo.prepare(:deadline, "git merge print-deadline")}
  undo.prepare(:deadline, "git revert HEAD", minute: 8)
  CHECKS[:revert_merge][:back] = File.read("#{undo.dir(:deadline)}/#{EVENT}").include?("!open_for_changes?")
  # スカッシュマージでは、元のコミットは main からたどれない
  squash = world.copy
  squash.prepare(:deadline, "git reset -q --hard HEAD~1")
  squash.prepare(:deadline, "git merge --squash print-deadline && git commit -qm '18時まで印刷ボタンを隠す'", minute: 8)
  CHECKS[:squash] = {
    parents: squash.prepare(:deadline, "git log -1 --format=%p").split.size,
    delete: squash.run(:deadline, "git branch -d print-deadline").first,
  }
end

# ---- 1　コンフリクトの解消
conflict = merged.copy
conflict.prepare(:deadline, "git clone -q . ../roster && cd ../roster && git remote remove origin")
conflict.prepare(:roster, "git switch -qc print-confirmed HEAD~1")
conflict.edit(:roster, EVENT, "    reservations.any?\n", "    reservations.confirmed.any?\n")
conflict.edit(:roster, EVENT_SPEC, "to eq([2])\n  end\n", <<~'RUBY'.then { "to eq([2])\n  end\n\n#{_1.gsub(/^(?=.)/, "  ")}" })
  it "全員がキャンセルしたら印刷ボタンを表示しない" do
    event.reservations.update_all(status: "cancelled")
    travel_to(event.closes_at) { expect(event.roster_printable?).to eq(false) }
  end
RUBY
conflict.prepare(:roster, "git commit -qam '全員がキャンセルしたら印刷ボタンを隠す'", minute: 9)
IDS[:after_deadline] = commit_id(conflict, :roster, "main")
IDS[:confirmed] = commit_id(conflict, :roster)

ours, theirs = "    reservations.confirmed.any?\n", "    !open_for_changes? && reservations.any?\n"
united = nil
{
  ours:, theirs:, both: ours + theirs, combined: "    !open_for_changes? && reservations.confirmed.any?\n",
}.each do |name, line|
  world = conflict.copy
  scene(name, world, :roster) do |s|
    s.frames.first.merge!(files(world, :roster, [EVENT, "印刷"]))
    s.step(:roster, "git merge main", minute: 10) { files(world, :roster, [EVENT, "印刷"]) }
    s.step(:roster, "git status")
    s.step(:roster, "git log --merge --oneline")
    text = File.read("#{world.dir(:roster)}/#{EVENT}")
    File.write("#{world.dir(:roster)}/#{EVENT}", text.sub(/^<{7}.*^>{7}.*?\n/m) { line })
    s.add({who: :roster, edited: EVENT, **files(world, :roster, [EVENT, "印刷"])})
    s.spec(:roster)
    s.step(:roster, "git add #{EVENT}")
    s.step(:roster, "git commit", minute: 12)
    s.step(:roster, "git log --oneline --graph")
  end
  united = world if name == :combined
end
# マーカーを残したままでもコミットできるか、中止すると元に戻るか、リベースではどちらが上になるか
world = conflict.copy
world.run(:roster, "git merge main", minute: 10)
CHECKS[:markers] = {check: world.run(:roster, "git diff --check").first}
before = commit_id(world, :roster)
world.prepare(:roster, "git merge --abort")
CHECKS[:abort] = {
  same: before == commit_id(world, :roster), status: world.prepare(:roster, "git status --short"),
  file: excerpt(world, :roster),
}
world.run(:roster, "git merge main && true", minute: 10)
CHECKS[:markers][:commit] = world.run(:roster, "git add #{EVENT} && git commit", minute: 12).first
CHECKS[:markers][:test] = world.spec(:roster).then { |out, code, _| {out:, code:} }
world = conflict.copy
world.run(:roster, "git rebase main", minute: 10)
CHECKS[:rebase_sides] = excerpt(world, :roster)

# ---- コンフリクトしないのに壊れる例
shared = united.copy
shared.prepare(:roster, "git switch -q main && git merge -q print-confirmed && git branch -q -d print-confirmed")
shared.prepare(:roster, "git init -q --bare ../shared.git && git remote add origin #{URL} && git push -q -u origin main")
FileUtils.rm_rf(shared.dir(:deadline))
shared.prepare(:roster, "git clone -q #{URL} ../deadline")
shared.prepare(:roster, "git switch -qc change-button")
shared.edit(:roster, RESERVATION, %({ where(status: "confirmed") }\n), <<~'RUBY'.then { %({ where(status: "confirmed") }\n\n#{_1.gsub(/^(?=.)/, "  ")}) })
  # 予約の画面に「名前を変更」ボタンを表示するか
  def changeable?
    event.open_for_changes? && status == "confirmed"
  end
RUBY
File.write("#{shared.dir(:roster)}/#{RESERVATION_SPEC}", <<~'RUBY')
  require "rails_helper"

  RSpec.describe Reservation do
    let(:reservation) { Reservation.find(1) }

    it "18時になったら変更ボタンを表示しない" do
      closes_at = reservation.event.closes_at
      travel_to(closes_at - 1) { expect(reservation.changeable?).to eq(true) }
      travel_to(closes_at) { expect(reservation.changeable?).to eq(false) }
    end
  end
RUBY
shared.prepare(:roster, "git add . && git commit -qm '変更ボタンの条件を追加する'", minute: 14)
shared.prepare(:roster, "git switch -q main && git merge -q change-button && git push -q && git branch -q -d change-button")
shared.prepare(:deadline, "git switch -qc rename")
shared.edit(:deadline, EVENT, "def open_for_changes?", "def accepting_changes?")
shared.edit(:deadline, EVENT, "!open_for_changes?", "!accepting_changes?")
shared.edit(:deadline, EVENT_SPEC, "event.open_for_changes?", "event.accepting_changes?")
shared.prepare(:deadline, "git commit -qam '判定メソッドの名前を変える'", minute: 15)
shared.prepare(:deadline, "git switch -q main && git pull -q && git switch -q rename")

world = shared.copy
world.prepare(:deadline, "git remote remove origin")
world.prepare(:deadline, "git switch -q main")
CHECKS[:main_only] = world.spec(:deadline).last
world.prepare(:deadline, "git switch -q rename")
CHECKS[:rename_only] = world.spec(:deadline).last
CHECKS[:renamed] = {
  rename: world.prepare(:deadline, "git show --format= --unified=0 rename -- #{EVENT}"),
  caller: world.prepare(:deadline, "git show --format= main -- #{RESERVATION}"),
}
scene(:renamed, world, :deadline) do |s|
  s.frames.first.merge!(files(world, :deadline, [EVENT, "締め切りより前"]))
  s.step(:deadline, "git merge main", minute: 16) do
    files(world, :deadline, [EVENT, "締め切りより前"], [RESERVATION, "変更"])
  end
  s.spec(:deadline)
end

# ---- 2　リベースとpush
old = IDS[:renamed] = commit_id(shared, :deadline)
scene(:take_merge, shared.copy, :deadline) do |s|
  s.step(:deadline, "git merge main", minute: 16)
  s.step(:deadline, "git log --oneline --graph")
end
world = shared.copy
scene(:take_rebase, world, :deadline) do |s|
  s.ghosts[:deadline] << old
  s.step(:deadline, "git rebase main", minute: 17)
  s.step(:deadline, "git log --oneline --graph")
end
CHECKS[:grep] = world.prepare(:deadline, "git grep 'open_for_changes?'")
world.prepare(:deadline, "git push -q -u origin rename")
world.prepare(:roster, "git fetch -q && git switch -q rename")
rebased = IDS[:rebased] = commit_id(world, :deadline)

scene(:fixup, world, :deadline) do |s|
  world.edit(:deadline, RESERVATION, "event.open_for_changes?", "event.accepting_changes?")
  s.step(:deadline, "git diff")
  s.step(:deadline, "git commit -a --fixup #{rebased}", minute: 20)
  s.ghosts[:deadline] << commit_id(world, :deadline)
  # エディタに表示される一覧を、そのまま保存して閉じる。説明のコメント行は記録しない。
  s.step(:deadline, "git rebase -i --autosquash main", minute: 21, env: {"GIT_SEQUENCE_EDITOR" => "grep -v '^#' "})
  IDS[:squashed] = commit_id(world, :deadline)
  s.step(:deadline, "git log --oneline main..rename")
  s.spec(:deadline)
  s.step(:deadline, "git status")
end
# 自分しかpushしていなければ、まとめ直したブランチをpushできる
CHECKS[:own_force] = world.copy.run(:deadline, "git push --force-with-lease --force-if-includes").first
world.edit(:roster, RESERVATION_SPEC, "travel_to(closes_at) { expect(reservation.changeable?).to eq(false) }\n  end\n", <<~'RUBY'.then { "travel_to(closes_at) { expect(reservation.changeable?).to eq(false) }\n  end\n\n#{_1.gsub(/^(?=.)/, "  ")}" })
  it "キャンセル済みの予約には変更ボタンを表示しない" do
    reservation.update!(status: "cancelled")
    travel_to(reservation.event.closes_at - 1) { expect(reservation.changeable?).to eq(false) }
  end
RUBY
world.prepare(:roster, "git commit -qam '変更ボタンをテストする' && git push -q", minute: 18)
tip = IDS[:colleague] = commit_id(world, :roster)

# 共有リポジトリの rename を新しく取得し、CIと同じようにテストする
ci = lambda do |s, at|
  at.prepare(:shared, "rm -rf ../ci && git clone -q --branch rename #{URL} ../ci")
  s.spec(:shared, chdir: "#{at.root}/ci")
end
taken = nil
%i[force lease fetched take].each do |name|
  at = world.copy
  scene(name, at, :deadline, :shared, :roster) do |s|
    s.step(:deadline, "git push")
    case name
    when :force
      s.ghosts[:shared] << tip
      s.step(:deadline, "git push --force")
      ci.(s, at)
      s.ghosts[:roster] << tip
      s.step(:roster, "git pull --rebase", minute: 25)
      s.step(:roster, "git cherry-pick #{tip}", minute: 26)
      s.step(:roster, "git push")
      ci.(s, at)
    when :lease
      s.step(:deadline, "git push --force-with-lease")
    when :fetched
      s.step(:deadline, "git fetch")
      explicit = at.copy
      CHECKS[:explicit_lease] = explicit.run(:deadline, "git push --force-with-lease=rename:#{rebased}").first
      s.ghosts[:shared] << tip
      s.ghosts[:deadline] << tip
      s.step(:deadline, "git push --force-with-lease --force-if-includes")
      s.step(:deadline, "git push --force-with-lease")
      ci.(s, at)
      CHECKS[:remote_reflog] = at.prepare(:deadline, "git reflog show origin/rename")
    when :take
      s.step(:deadline, "git fetch")
      s.step(:deadline, "git log --oneline rename..origin/rename")
      s.step(:deadline, "git cherry-pick origin/rename", minute: 24)
      s.step(:deadline, "git push --force-with-lease")
      ci.(s, at)
      taken = at
    end
  end
end
# 拒否された後に、表示された案内どおり git pull した場合
at = world.copy
CHECKS[:pull] = {plain: at.run(:deadline, "git pull").first}
CHECKS[:pull][:merge] = at.run(:deadline, "git pull --no-rebase", minute: 26).first
CHECKS[:pull][:log] = at.prepare(:deadline, "git log --oneline --no-merges main..rename").lines(chomp: true)
at = world.copy
at.prepare(:deadline, "git pull -q --rebase", minute: 26)
CHECKS[:pull][:rebase] = at.prepare(:deadline, "git log --oneline main..rename").lines(chomp: true)
# 書き換えた後のブランチを、同僚が取り込む場合
at = taken.copy
CHECKS[:colleague] = {pull: at.run(:roster, "git pull --rebase", minute: 27).first,
                      log: at.prepare(:roster, "git log --oneline main..rename").lines(chomp: true)}

# ---- 3　取り消しと復旧
done = taken.copy
done.prepare(:deadline, "git switch -q main && git merge -q rename && git push -q && git branch -q -d rename && git push -q origin --delete rename")
target = commit_id(done, :deadline, "HEAD~1")
IDS[:picked] = commit_id(done, :deadline)
CHECKS[:shared_commit] = {id: target, branches: done.prepare(:deadline, "git branch -r --contains #{target}").lines.map(&:strip)}
scene(:revert, done, :deadline) do |s|
  s.step(:deadline, "git log --oneline -3")
  s.step(:deadline, "git revert #{target}", minute: 30)
  s.spec(:deadline)
  s.step(:deadline, "git push")
end

done.prepare(:roster, "git switch -q main && git pull -q --prune && git branch -q -D rename && git switch -qc heading")
note = ->(world, line) { File.write("#{world.dir(:roster)}/#{HEADING}", "#{line}\n", mode: "a") }
note.(done, "<p>予約番号の順に並んでいます。</p>")
done.prepare(:roster, "git commit -qam '名簿の見出しに並び順を書く'", minute: 32)
own = IDS[:heading] = commit_id(done, :roster)
CHECKS[:own_commit] = {id: own, branches: done.prepare(:roster, "git branch -r --contains #{own}").lines.map(&:strip)}
areas = lambda do |world|
  {head: "git show HEAD:#{HEADING}", index: "git show :#{HEADING}", file: "cat #{HEADING}"}
    .transform_values { |command| world.prepare(:roster, command).lines(chomp: true) }
end
{soft: "git reset --soft HEAD~1", mixed: "git reset HEAD~1", hard: "git reset --hard HEAD~1"}.each do |name, command|
  world = done.copy
  note.(world, "<p>印刷は18時からできます。</p>")
  world.prepare(:roster, "git remote remove origin")
  look = ->(_) { {areas: areas.(world)} }
  scene(name, world, :roster) do |s|
    s.frames.first[:areas] = areas.(world)
    s.ghosts[:roster] << own
    s.step(:roster, "git status --short", &look)
    s.step(:roster, command, &look)
    s.step(:roster, "git status --short", &look)
    if name == :hard
      s.step(:roster, "git reflog -3", &look)
      s.step(:roster, "git reset --hard HEAD@{1}", &look)
    else
      s.step(:roster, "git commit -am '名簿の見出しに説明を書く'", minute: 35, &look)
    end
  end
end

# main で直接コミットした場合に、新しいブランチへ移す
wrong = done.copy
wrong.prepare(:roster, "git switch -q main && echo '名簿は受付で使います。' >> README.md && git commit -qam 'READMEに名簿の使い方を書く'", minute: 38)
moved = commit_id(wrong, :roster)
wrong.prepare(:roster, "git switch -qc readme-roster && git switch -q main && git reset -q --hard origin/main")
CHECKS[:wrong_branch] = {
  kept: commit_id(wrong, :roster, "readme-roster") == moved,
  main: wrong.prepare(:roster, "git rev-list --count origin/main..main"),
}

# ---- 4　原因のコミットの特定
last = done
last.prepare(:roster, "git switch -q main && git merge -q heading && git branch -q -d heading")
good = IDS[:reverted] = commit_id(last, :roster, "HEAD~1")
save = ->(message, minute) { last.prepare(:roster, "git add . && git commit -qm '#{message}'", minute:) }
File.write("#{last.dir(:roster)}/README.md", "名簿は、締め切りの18時を過ぎてから印刷します。\n", mode: "a")
save.("READMEに印刷の手順を書く", 40)
note.(last, "<p>印刷は18時からできます。</p>")
save.("印刷できる時刻を見出しに書く", 41)
last.edit(:roster, EVENT, "    reservations.confirmed.order(:id)\n", "    reservations\n      .confirmed\n      .order(:id\n")
save.("名簿の検索条件を整理する（途中）", 42)
IDS[:broken] = commit_id(last, :roster)
last.edit(:roster, EVENT, ".order(:id\n", ".order(:id)\n")
save.("名簿の検索条件を整理する", 43)
last.edit(:roster, EVENT, ".order(:id)\n", ".order(:updated_at)\n")
File.write("#{last.dir(:roster)}/app/views/rosters/_reservation.html.erb", "<td><%= l reservation.updated_at %></td>\n", mode: "a")
save.("名簿に変更日時を表示する", 44)
cause = IDS[:cause] = commit_id(last, :roster)
FileUtils.mkdir_p("#{last.dir(:roster)}/app/assets/stylesheets")
File.write("#{last.dir(:roster)}/app/assets/stylesheets/print.css", "@page { margin: 15mm; }\n")
save.("名簿の余白を広げる", 45)
File.write("#{last.dir(:roster)}/app/assets/stylesheets/print.css", "body { font-size: 12pt; }\n", mode: "a")
save.("印刷する文字を大きくする", 46)
last.prepare(:roster, "git remote remove origin")
FileUtils.cp("#{HERE}/roster_order_spec.rb", last.root)

{plain: "bundle exec rspec", skip: "bundle exec rspec --error-exit-code 125"}.each do |name, command|
  world = last.copy
  scene(name, world, :roster) do |s|
    s.step(:roster, "git log --oneline #{good}..main")
    s.spec(:roster, "bundle exec rspec ../roster_order_spec.rb")
    s.step(:roster, "git bisect start main #{good}")
    s.step(:roster, "git bisect run #{command} ../roster_order_spec.rb") do
      {bisect: world.prepare(:roster, "git bisect log")}
    end
    s.step(:roster, "git bisect reset")
  end
end
CHECKS[:bisect] = {show: last.prepare(:roster, "git show --format=%s #{cause}"),
                   existing: last.spec(:roster).last}

# 過去のコミットには、後から書いたテストのファイルがない
CHECKS[:missing_spec] = last.run(:roster, "bundle exec rspec spec/models/roster_order_spec.rb").then do |out, code|
  {error: out[/LoadError:\s*(.+)/, 1], summary: out.lines.last, code:}
end
CHECKS[:adjacent] = last.copy.then do |at|
  at.prepare(:roster, "git bisect start #{commit_id(last, :roster, "main~3")} #{IDS[:broken]}~1")
  at.run(:roster, "git bisect skip").first
end
# 並び順だけを元に戻し、テストをリポジトリに追加する
CHECKS[:fixed] = last.copy.then do |at|
  at.edit(:roster, EVENT, ".order(:updated_at)\n", ".order(:id)\n")
  at.prepare(:roster, "cp ../roster_order_spec.rb spec/models/ && rm ../roster_order_spec.rb && git add .")
  at.prepare(:roster, "git commit -qm '名簿を予約番号の順に戻す'", minute: 50)
  at.spec(:roster).last
end

# ---- コマンドで作り直すファイルのコンフリクト
# 第6章と同じアプリで、2つのブランチにマイグレーションを1つずつ追加する。
app = World.new
FileUtils.cp_r("#{HERE}/../first_commands/app", app.dir(:roster))
FileUtils.chmod("+x", "#{app.dir(:roster)}/bin/rails")
File.write("#{app.dir(:roster)}/.gitignore", "/log\n/tmp\n")
rails = lambda do |command|
  app.prepare(:roster, "bin/rails #{command}", env: {"BUNDLE_GEMFILE" => "#{HERE}/../flaky/Gemfile", "RUBYLIB" => nil})
end
rails.("runner 'db = ActiveRecord::Base.lease_connection; db.tables.each { db.drop_table(it, force: :cascade) }'")
rails.("db:migrate")
app.prepare(:roster, "git init -q && git add . && git commit -qm 'イベントのテーブルを作る' && git branch venue", minute: 1)
[["venue", "venue", 20270602090000], ["main", "note", 20270601090000]].each do |branch, column, number|
  app.prepare(:roster, "git switch -q #{branch}")
  File.write("#{app.dir(:roster)}/db/migrate/#{number}_add_#{column}_to_events.rb", <<~RUBY)
    class Add#{column.capitalize}ToEvents < ActiveRecord::Migration[8.1]
      def change
        add_column :events, :#{column}, :string
      end
    end
  RUBY
  rails.("db:migrate")
  app.prepare(:roster, "git add . && git commit -qm '#{column} を追加する'", minute: 2)
  # もう1つのブランチは、このマイグレーションを適用していないデータベースで作業する。
  rails.("db:rollback")
  app.prepare(:roster, "git checkout -q .")
end
app.prepare(:roster, "git switch -q venue")
rails.("db:migrate")
CHECKS[:schema] = {merge: app.run(:roster, "git merge main", minute: 3).first,
                   conflict: File.read("#{app.dir(:roster)}/db/schema.rb")[/^<{7}.*^>{7}.*?$/m]}
app.prepare(:roster, "git checkout main -- db/schema.rb")
rails.("db:migrate")
CHECKS[:schema][:diff] = app.prepare(:roster, "git diff --unified=0 main -- db/schema.rb")

# Gemfile.lock をどちらのブランチの内容にしてから作り直すかで、main で更新したgemのバージョンが変わる。
lock = World.new
Dir.mkdir(lock.dir(:roster))
gemfile = "#{lock.dir(:roster)}/Gemfile"
plain = {"BUNDLE_GEMFILE" => nil, "RUBYLIB" => nil}
bundle = ->(command) { lock.prepare(:roster, "bundle #{command} --local", env: plain) }
[%(gem "rake", "13.2.1"\n), %(gem "rake"\n)].each do |line|
  File.write(gemfile, %(source "https://rubygems.org"\n\n#{line}))
  bundle.("lock")
end
lock.prepare(:roster, "git init -q && git add . && git commit -qm 'rake を追加する' && git switch -qc bcrypt", minute: 1)
File.write(gemfile, %(gem "bcrypt"\n), mode: "a")
bundle.("lock")
lock.prepare(:roster, "git commit -qam 'bcrypt を追加する' && git switch -q main", minute: 2)
bundle.("update rake")
lock.prepare(:roster, "git commit -qam 'rake を更新する' && git switch -q bcrypt", minute: 3)
lock.run(:roster, "git merge main")
CHECKS[:lock] = {error: lock.run(:roster, "bundle install --local", env: plain).first}
CHECKS[:lock][:rake] = %w[bcrypt main].to_h do |side|
  lock.prepare(:roster, "git checkout -q #{side} -- Gemfile.lock")
  bundle.("install")
  [side, File.read("#{gemfile}.lock")[/ rake \(([\d.]+)\)/, 1]]
end

ruby = last.prepare(:roster, "ruby -e 'print RUBY_VERSION'")
gems = last.prepare(:roster, %(bundle exec ruby -e 'require "active_record"; require "rspec/core"; print ActiveRecord.version, " ", RSpec::Core::Version::STRING'))
versions = {git: last.prepare(:roster, "git version")[/[\d.]+/], ruby:}.merge(%i[active_record rspec].zip(gems.split).to_h)
File.write("#{HERE}/records.json", "#{JSON.pretty_generate({versions:, scenes: SCENES, commits: COMMITS, ids: IDS, checks: CHECKS})}\n")
puts "#{SCENES.size}個の条件、#{SCENES.values.sum(&:size)}ステップを記録しました。"
