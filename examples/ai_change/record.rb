# frozen_string_literal: true

# AIの出力に見立てた差分を、教材用のテンプレートから作る。生成AIは使わない。
require_relative "../booking_app/setup"
require_relative "../waitlist/migration"
require_relative "../intake/trial"
require_relative "../boundaries/apart"
require "action_view"
require "erb"
include ActiveSupport::Testing::TimeHelpers

ActiveRecord::Schema.define do
  add_column :events, :title, :string
  add_column :events, :starts_at, :datetime
end
AddWaitlist.new.migrate(:up)
ActiveRecord::Base.lease_connection.schema_cache.clear!
[Event, Reservation, OutboundMessage].each(&:reset_column_information)
RSpec.configure do |c|
  c.include ActiveSupport::Testing::TimeHelpers
  c.around { |example| ActiveRecord::Base.transaction { example.run; raise ActiveRecord::Rollback } }
  c.after { travel_back }
end
BookingApp.accounts(300)

# 依頼文に書く4つの項目。目的、守る条件、触ってよい範囲、確認の方法。
ITEMS = %i[purpose rule range check].freeze
ANSWERS = File.join(__dir__, "answers")
MERGED = %w[entry first both].map { |name| File.join(__dir__, "../design_review/changes/#{name}.diff") }
UNKNOWN_GEM = "rails-seat-badge"

def run(*command, chdir:, ok: [0])
  out, status = Open3.capture2e(*command, chdir:)
  raise out unless ok.include?(status.exitstatus)
  out
end

def answers(on)
  flags = ITEMS.to_h { |item| [item, on.include?(item)] }
  read = lambda do |name|
    File.read(File.join(ANSWERS, name)).then { |text| name.end_with?(".erb.erb", ".rb.erb") ? ERB.new(text, trim_mode: "-").result_with_hash(flags) : text }
  end
  files = {"app/views/host/events/index.html.erb" => read.("index.html.erb"),
           "app/helpers/events_helper.rb" => read.("events_helper.rb.erb"),
           "spec/helpers/events_helper_spec.rb" => read.("events_helper_spec.rb.erb")}
  files["app/helpers/reservations_helper.rb"] = read.("reservations_helper.rb") unless flags[:range]
  files
end

# 第99章でマージした変更を適用したアプリを a に、AIの差分を加えたアプリを b に作る。
def change(on)
  Dir.mktmpdir("ai-") do |dir|
    a, b = %w[a b].map { |name| File.join(dir, name) }
    FileUtils.cp_r(BookingApp::ROOT, a)
    FileUtils.cp_r(File.join(__dir__, "app"), a)
    MERGED.each { |patch| run("git", "apply", patch, chdir: a) }
    # 本文に載せる範囲のコメントは、差分に含めない。
    Dir[File.join(a, "**/*.rb")].each { |f| File.write(f, File.read(f).gsub(/^\s*#(end)?region.*\n/, "")) }
    FileUtils.cp_r(a, b)
    answers(on).each do |path, text|
      FileUtils.mkdir_p(File.dirname(File.join(b, path)))
      File.write(File.join(b, path), text)
    end
    patch = File.join(dir, "change.diff")
    File.write(patch, run("git", "diff", "--no-index", "--no-prefix", "a", "b", chdir: dir, ok: [1]))
    yield a, b, patch
  end
end

def in_app(dir)
  apart do
    Dir[File.join(dir, BookingApp::MODELS)].sort.each { |f| load f }
    result = nil
    ActiveRecord::Base.transaction { result = yield; raise ActiveRecord::Rollback }
    result
  end
end

def at(month, day, hour, min = 0) = Time.zone.local(2027, month, day, hour, min)

# 一覧のビューを表示し、行の文字と、発行したSQLの数を返す。
def page(dir)
  sql = 0
  counter = ->(event) { sql += 1 unless event.payload[:name].in?(%w[SCHEMA TRANSACTION]) }
  ActiveSupport::Notifications.subscribed(counter, "sql.active_record") do
    events = Event.where(organizer_id: 4).order(:starts_at)
    view = ActionView::Base.with_empty_template_cache.with_view_paths([File.join(dir, "app/views")], {events:})
    view.extend(EventsHelper) if defined?(EventsHelper)
    html = view.render(template: "host/events/index")
    {rows: Nokogiri::HTML5(html).css("li").map { |li| li.text.squish.split(/[ 　]/, 3) }, sql:}
  end.merge(sql:)
rescue ActionView::Template::Error => e
  {error: "#{e.cause.class}: #{e.cause.message}"}
end

# 8月13日の一覧と、8月16日に夜の天体観測会で席の案内を有効にした後の一覧
def events_on(day)
  list = {meteor: ["流星群の観測会", 300, 8, 12], night: ["夜の天体観測会", 3, 8, 21], moon: ["月の観測会", 3, 9, 18]}
         .transform_values do |title, capacity, month, date|
    Event.create!(title:, capacity:, organizer_id: 4, starts_at: at(month, date, 19), closes_at: at(month, date - 1, 18))
  end
  book = lambda do |event, ids, status = "confirmed"|
    Reservation.insert_all!(ids.map { |id| {event_id: event.id, account_id: id, name: "参加者#{id}", status:} })
  end
  book.(list[:meteor], 1..297)
  book.(list[:meteor], [298], "cancelled")
  book.(list[:night], [1, 5, 6])
  book.(list[:moon], [7, 8])
  book.(list[:moon], [9], "cancelled")
  return unless day == 16

  list[:night].update!(waitlist_enabled: true)
  [[2, "青木 葵"], [3, "森"]].each { |id, name| list[:night].waitlist_entries.create!(account_id: id, name:) }
end

changes = ITEMS.size.downto(0).flat_map { |n| ITEMS.combination(n).to_a }.reverse.map do |on|
  change(on) do |_, b, patch|
    own = Trial.run(base: b, spec: File.join(b, "spec/helpers/events_helper_spec.rb"), lib: BookingApp::MODELS)
    checks = Trial.run(base: b, spec: File.join(__dir__, "checks_spec.rb"), lib: BookingApp::MODELS)
    twenty = in_app(b) do
      travel_to(at(8, 13, 15))
      20.times { |n| Event.create!(title: "イベント#{n + 1}", capacity: 3, organizer_id: 4, starts_at: at(9, 18, 19), closes_at: at(9, 17, 18)) }
      page(b)
    end
    {on:, files: Trial.numstat(patch), helper: File.read(File.join(b, "app/helpers/events_helper.rb")), own:, checks:, sql: twenty[:sql]}
  end
end

# 1行だけの依頼文で作った差分と、4つの項目を書いた依頼文で作った差分のレビュー
reviews = {first: [], last: ITEMS}.transform_values do |on|
  change(on) do |a, b, patch|
    held = lambda do |dir|
      in_app(dir) do
        travel_to(at(8, 13, 14, 45))
        event = Event.create!(capacity: 3, organizer_id: 4, closes_at: at(8, 20, 18))
        Object.new.extend(ReservationsHelper).status_label(event.hold!(Account.find(1), "伊藤"))
      end
    end
    {
      patch: File.read(patch).gsub("diff --git b/", "diff --git a/"),
      pages: [13, 16].to_h { |day| [day, in_app(b) { travel_to(at(8, day, 15)); events_on(day); page(b) }] },
      labels: {before: held.(a), after: held.(b)},
      grep: run("git", "grep", "--no-index", "-n", "waitlist_count", chdir: b, ok: [0, 1]),
      methods: in_app(b) { %w[capacity reservations waitlist_enabled? waitlist_count].to_h { |m| [m, Event.new.respond_to?(m)] } }
    }
  end
end

# 1行の依頼文で作ったテストの double を、本物のクラスと比べる instance_double に変えたときのエラー
strict = change([]) do |_, b, _|
  spec = File.join(b, "spec/helpers/events_helper_spec.rb")
  File.write(spec, File.read(spec).sub("double(", "instance_double(Event, "))
  Trial.run(base: b, spec:, lib: BookingApp::MODELS).reject { |e| e[:passed] }.sole[:message]
end

# レビューに使ったAIの指摘を確かめる。指摘は教材で作った例で、ここでは起きる条件を作って実行する。
def label(dir, reservations: nil)
  in_app(dir) do
    travel_to(at(8, 13, 15))
    event = reservations && Event.create!(capacity: 3, organizer_id: 4, closes_at: at(8, 20, 18))
    reservations&.times { |n| event.reservations.create!(account_id: n + 1, name: "参加者#{n + 1}") }
    Object.new.extend(EventsHelper).seats_label(event)
  rescue NoMethodError => e
    e.message
  end
end
suggest = ->(dir, name) { FileUtils.cp(File.join(ANSWERS, name), File.join(dir, "app/helpers/events_helper.rb")) }
claims = {
  over: change([]) { |_, b, _| label(b, reservations: 4) },
  callers: change([]) { |_, b, _| run("git", "grep", "--no-index", "-n", "seats_label", "--", "app", chdir: b) },
  absent: change([]) { |_, b, _| label(b) },
  safe: change([]) { |_, b, _| suggest.(b, "safe_navigation.rb"); label(b) },
  style: change([]) do |_, b, _|
    suggest.(b, "if_elsif.rb")
    [File.join(b, "spec/helpers/events_helper_spec.rb"), File.join(__dir__, "checks_spec.rb")]
      .flat_map { |spec| Trial.run(base: b, spec:, lib: BookingApp::MODELS) }.map { |e| e[:passed] }
  end
}

gems = [UNKNOWN_GEM, "rspec-rails"].to_h do |name|
  [name, Bundler.with_unbundled_env { run("gem", "search", "--remote", "--exact", name, chdir: Dir.tmpdir) }.strip]
end

data = {**BookingApp::VERSIONS, changes:, reviews:, strict:, claims:, gems:}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts "#{changes.size}通りの差分と、2つのレビューを記録しました"
