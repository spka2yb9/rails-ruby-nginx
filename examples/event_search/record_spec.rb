# frozen_string_literal: true

require_relative "setup"
require_relative "../intake/trial"
HERE = __dir__

def file(*path) = File.join(HERE, *path)

# ブロックの中で発行されたSQLと、MySQLから受け取った行数を返す。SQLの日時は日本時間に直す。
def queries(skip: /accounts|logins|SHOW|^(BEGIN|COMMIT)/)
  sql = []
  reader = lambda do |*, payload|
    next if payload[:name] == "SCHEMA" || skip.match?(payload[:sql])

    text = payload[:sql].delete("`").squish.gsub(/'(\d{4}-\d\d-\d\d(?: \d\d:\d\d:\d\d)?)'/) { "'#{Time.find_zone("UTC").parse($1).in_time_zone.strftime("%Y-%m-%d %H:%M")}'" }
    sql << {sql: text, rows: payload[:row_count]}
  end
  value = ActiveSupport::Notifications.subscribed(reader, "sql.active_record") { yield }
  [value, sql]
end

def caught
  yield
rescue StandardError => e
  e = e.cause if e.is_a?(ActionView::Template::Error)
  {class: e.class.name, message: e.message.delete("`").sub(/ \(rails_lab_recording\..*/m, "").squish}
end

# 主催者としてログインし、一覧の画面を開く。
def desk
  ActionDispatch::Integration::Session.new(MemberApp).tap do |session|
    session.https!
    session.get "/form"
    session.post "/login", params: {email: "host@example.com", password: PASSWORD, authenticity_token: session.response.body}
  end
end

def shown(html) = Nokogiri::HTML5(html).css("li").map { _1["id"].delete_prefix("event_").to_i }

def load_ways(dir, names)
  names.to_h { |name| [name, yield(file(dir, "#{name}.rb"))] }
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()"),
        events: EVENTS.map { |id, title, kind, at, capacity, owner| {id:, title:, kind:, starts_at: at, capacity:, other: owner != 4} },
        guides: GUIDES.map { |id, name| {id:, name:} }, assigned: ASSIGNED.transform_values { |ids| ids.map { |id| GUIDES[id - 1][1] } }}

RSpec.describe "条件を組み合わせて検索・集計する", order: :defined do
  after(:all) { File.write(file("records.json"), JSON.pretty_generate(data) + "\n") }

  it "入力を検索条件にする5つの書き方を、同じ入力で比べる" do
    inputs = {
      kind: {q: "星", kind: "", from: "", to: ""},
      to: {q: "", kind: "", from: "2027-08-01", to: "2027-08-22"},
      percent: {q: "90%", kind: "", from: "", to: ""}
    }
    wanted = {
      kind: ->(e) { e.title.include?("星") },
      to: ->(e) { ("2027-08-01".."2027-08-22").cover?(e.starts_at.to_date.iso8601) },
      percent: ->(e) { e.title.include?("90%") }
    }
    seed
    mine = Event.where(organizer_id: 4).order(:starts_at).to_a
    runs = load_ways("conditions", %w[raw present next_day zoned escaped]) do |path|
      load path
      EventsController.view_paths = [file("views")]
      session = desk
      inputs.transform_values do |params|
        status, sql = queries { session.get("/events", params:) }
        {status:, shown: shown(session.response.body), sql: sql.first[:sql]}
      end
    end
    load file("conditions/zoned.rb")
    session = desk
    session.get "/events", params: inputs[:kind]
    page = Nokogiri::HTML5(session.response.body)
    data[:conditions] = {
      inputs:, wanted: wanted.transform_values { |check| mine.select(&check).map(&:id) }, runs:,
      form: {method: page.at("form")["method"], url: session.request.fullpath, token: page.css("[name=authenticity_token]").size},
      dates: ["2027-02-30", "あした"].to_h { |to| [to, {zoned: to.in_time_zone, screen: caught { session.get("/events", params: {to:}) }, cast: ActiveModel::Type::Date.new.cast(to)}] }
    }
    expect(runs["escaped"].transform_values { _1[:shown] }).to eq data[:conditions][:wanted]
  end

  it "並び順の入力を order に渡した結果を調べる" do
    seed
    load file("conditions/sorted.rb")
    [EventsController, SortedController].each { _1.view_paths = [file("views")] }
    MemberApp.routes.draw do
      get "/form", to: "logins#form"
      post "/login", to: "logins#create"
      get "/events", to: "events#index", as: :events
      get "/sorted", to: "sorted#index"
    end
    session = desk
    run = lambda do |path, sort|
      started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      error = caught { session.get(path, params: {sort:}); nil }
      seconds = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).round(1)
      error ? {error:} : {shown: shown(session.response.body), waited: seconds >= 0.7}
    end
    inputs = ["starts_at desc", "organizer_id", "prefecture", "SLEEP(0.1)", "IF(1=1, title, id)"]
    data[:sorts] = {total: Event.where(organizer_id: 4).count,
                    raw: inputs.to_h { [_1, run.("/events", _1)] },
                    listed: ["late", *inputs].to_h { [_1, run.("/sorted", _1)] }}
  end

  it "イベント名か解説員の名前に一致するイベントを探す" do
    seed
    words = %w[天体 三浦]
    mine = Event.where(organizer_id: 4).order(:id).to_a
    data[:guided] = {
      wanted: words.to_h { |w| [w, mine.select { |e| e.title.include?(w) || e.guides.any? { |g| g.name.include?(w) } }.map(&:id)] },
      runs: load_ways("guides", %w[joined incompatible everyone own]) do |path|
        load path
        words.to_h do |word|
          result, sql = queries { caught { with_keyword(Account.find(4).hosted_events, word).order(:id).ids } }
          [word, result.is_a?(Hash) ? {error: result} : {shown: result, sql: sql.first[:sql]}]
        end
      end
    }
    events = Account.find(4).hosted_events
    found = events.left_joins(:guides).where("events.title LIKE :p OR guides.name LIKE :p", p: "%天体%").distinct
    data[:guided][:distinct] = {shown: found.order(:id).ids, by_guide: caught { found.order("guides.name").to_a }}
  end

  it "関連する行がないレコードを探す3つの書き方を比べる" do
    ask = lambda do |codes, name|
      codes.to_h do |code|
        found, sql = queries { eval(code).order(:id).to_a } # rubocop:disable Security/Eval
        [code, {found: found.map(&name), sql: sql.first[:sql]}]
      end
    end
    guides = ["Guide.where.not(id: ScheduleItem.select(:guide_id))",
              "Guide.where.missing(:schedule_items)",
              "Guide.where(\"NOT EXISTS (SELECT 1 FROM schedule_items WHERE schedule_items.guide_id = guides.id)\")"]
    events = ["Event.where.missing(:reservations)",
              "Event.where.missing(:confirmed_reservations)",
              "Event.where(\"NOT EXISTS (SELECT 1 FROM reservations WHERE reservations.event_id = events.id AND reservations.status = 'confirmed')\")"]
    items = [["19:00", "受付と説明"], ["19:30", "月の観察"], ["20:15", "星座の話"]]
    data[:missing] = {
      guides: {undecided: nil, decided: 3}.transform_values { |desk|
        seed
        items.zip([desk, 2, 1]) { |(time, title), guide_id| ScheduleItem.create!(event_id: 7, starts_at: "2027-08-21 #{time}", title:, guide_id:) }
        {items: items.map(&:last).zip([desk, 2, 1].map { |id| id && GUIDES[id - 1][1] }), ways: ask.(guides, :name)}
      },
      events: {cancelled: true, never: false}.transform_values { |booked|
        seed(events: EVENTS.select { |id,| [7, 9, 21].include?(id) })
        [1, 2].each { book(7, _1) }
        book(9, 3, "cancelled") if booked
        {reservations: Reservation.order(:id).map { |r| [r.event_id, r.name, r.status] }, ways: ask.(events, :id)}
      }
    }
    seed
    ScheduleItem.create!(event_id: 7, starts_at: "2027-08-21 19:00", title: "受付と説明")
    [[2, "月の観察"], [1, "星座の話"]].each { |guide_id, title| ScheduleItem.create!(event_id: 7, starts_at: "2027-08-21 20:00", title:, guide_id:) }
    found, sql = queries { Guide.where.not(id: ScheduleItem.pluck(:guide_id)).order(:id).map(&:name) }
    data[:missing][:plucked] = {found:, sql: sql.map { _1[:sql] }}
    data[:nulls] = ["3 IN (1, 2)", "3 NOT IN (1, 2)", "3 = NULL", "3 IN (1, 2, NULL)", "3 NOT IN (1, 2, NULL)", "1 NOT IN (1, 2, NULL)"]
      .to_h { |expression| [expression, DB.select_value("SELECT #{expression}")] }
    data[:associated] = {
      joined: Event.where(organizer_id: 4).where.associated(:guide_assignments).order(:id).ids,
      once: Event.where(organizer_id: 4).where(id: GuideAssignment.select(:event_id)).order(:id).ids
    }
  end

  it "残席のあるイベントを探す3つの書き方を、件数と一覧で比べる" do
    many = (101..160).map { |id| [id, "観測会#{id}", "venue", "2027-09-01 19:00", 3, 4] }
    seed(events: many)
    Reservation.insert_all!(many.flat_map { |id,| NAMES.keys.first(id % 4).map { |account_id| {event_id: id, account_id:, name: NAMES[account_id]} } })
    uses = {"count" => ->(found) { found.count }, "limit(20)" => ->(found) { found.limit(20).to_a.size }}
    data[:vacancies] = {
      events: many.size, reservations: Reservation.count, vacant: many.count { |id,| id % 4 < 3 },
      runs: load_ways("vacancies", %w[ruby having subquery]) do |path|
        load path
        uses.transform_values do |use|
          value, sql = queries { caught { use.(vacant(Account.find(4).hosted_events)) } }
          error = value if value.is_a?(Hash) && value[:class]
          {**(error ? {error:} : {value:}), sql:}
        end
      end,
      # 定員のカラムを参照しなければ例外にはならず、イベントごとの件数が返る。
      grouped: Account.find(4).hosted_events.left_joins(:confirmed_reservations).group(:id).having("COUNT(reservations.id) < 3").count.first(3).to_h
    }
  end

  it "検索のクラスを使った画面で、入力した内容が残るかを調べる" do
    seed
    [1, 2, 3].each { book(7, _1) }
    load file("search/event_search.rb")
    load file("search/events_controller.rb")
    EventsController.view_paths = [file("search/views")]
    MemberApp.routes.draw do
      get "/form", to: "logins#form"
      post "/login", to: "logins#create"
      resources :events, only: :index
    end
    session = desk
    session.get "/events"
    first = {status: session.response.status, shown: shown(session.response.body)}
    _, sql = queries { session.get "/events", params: {q: "三浦", kind: "venue", from: "2027-08-01", to: "2027-08-31", vacant: "0", sort: "late"} }
    page = Nokogiri::HTML5(session.response.body)
    data[:screen] = {
      first:, shown: shown(session.response.body), sql: sql.map { _1[:sql] },
      fields: page.css("form [name]").map { |f| [f["name"], f.name == "select" ? f.at("[selected]")&.text : f["value"]] },
      strict: caught { ActionController::Parameters.new({}).expect(event_search: [:q]) }[:class],
      bad_date: EventSearch.new(to: "2027-02-30").to, date: {date: Event.where(starts_at: Date.new(2027, 8, 1)..), zoned: Event.where(starts_at: Date.new(2027, 8, 1).in_time_zone..)}.transform_values { _1.to_sql[/>= '([^']+)'/, 1] },
      vacant: EventSearch.new(vacant: "1").results(Account.find(4).hosted_events).ids
    }
  end

  it "検索条件を1つずつ削除し、テストが失敗するかを調べる" do
    lines = {"kind" => /^    events = events\.where\(kind:.*\n/, "to" => /^    events = events\.where\(starts_at: \.\.\..*\n/, "vacant" => /^    events = events\.vacant.*\n/}
    source = File.read(file("search/event_search.rb"))
    Dir.mktmpdir("search-") do |dir|
      run = lambda do |code, spec|
        File.write(File.join(dir, "event_search.rb"), code)
        FileUtils.cp(file("search", spec), dir)
        Trial.run(base: dir, spec: File.join(dir, spec), lib: "event_search.rb") { RSpec.clear_examples }
             .map { |e| {name: e[:name], passed: e[:passed]} }
      end
      data[:mutations] = {
        lines: lines.transform_values { |line| source[line].strip },
        runs: %w[matches_only_spec.rb event_search_spec.rb].to_h { |spec|
          [spec, {"none" => run.(source, spec), **lines.transform_values { |line| run.(source.sub(line, ""), spec) }}]
        }
      }
    end
  end

  it "日ごとの件数、累計、イベントごとの最新の予約を、Railsから集計する" do
    seed(events: EVENTS.select { |id,| [7, 9, 12].include?(id) })
    [[7, 1, "2027-07-05 12:05"], [12, 3, "2027-07-05 21:40"], [7, 2, "2027-07-06 08:20"], [9, 1, "2027-07-06 13:00"],
     [12, 2, "2027-07-06 19:10"], [7, 3, "2027-07-08 11:30"], [9, 2, "2027-07-08 11:30"], [9, 3, "2027-07-08 11:30"]]
      .each { |event_id, account_id, at| book(event_id, account_id, "confirmed", Time.zone.parse(at)) }
    load file("reports/reports.rb")
    counts, daily = queries { daily_counts }
    running, sums = queries { running_counts.map { [_1.day.iso8601, _1.total, _1.running.to_i] } }
    latest, picked = queries { latest_reservations.map { [_1.event_id, _1.name, _1.created_at.utc.to_fs(:db)] } }
    text = ->(list) { list.first[:sql] }
    data[:reports] = {
      reservations: Reservation.order(:id).map { [_1.id, _1.event_id, _1.name, _1.created_at.utc.to_fs(:db)] },
      utc: Reservation.group("DATE(created_at)").order("DATE(created_at)").count.map { |day, n| [day.iso8601, n] },
      daily: counts.map { |day, n| [day.iso8601, n] }, running:, latest:,
      filled: daily_counts_between(Date.new(2027, 7, 5), Date.new(2027, 7, 8)).map { |day, n| [day.iso8601, n] },
      numbered: DB.select_rows(File.read(file("reports/numbered.sql"))).map { |event_id, name, at, position| [event_id, name, at.to_fs(:db), position] },
      sql: {daily: text.(daily), running: text.(sums), latest: text.(picked)},
      where: caught { Reservation.select(:event_id, "ROW_NUMBER() OVER (ORDER BY id) AS position").where("ROW_NUMBER() OVER (ORDER BY id) = 1").to_a },
      grouped: caught { Reservation.select(:event_id, :name, "MAX(created_at)").group(:event_id).to_a }
    }
    # この確認を外すと、エラーにならずに、どれかの行の名前が返る。
    DB.execute("SET SESSION sql_mode = REPLACE(@@sql_mode, 'ONLY_FULL_GROUP_BY', '')")
    data[:reports][:loose] = Reservation.group(:event_id).order(:event_id).pluck(:event_id, :name, Arel.sql("MAX(created_at)")).map { |id, name, at| [id, name, at.to_fs(:db)] }
    DB.execute("SET SESSION sql_mode = CONCAT(@@sql_mode, ',ONLY_FULL_GROUP_BY')")
    # 1つのイベントだけ予約が多いときに、MySQLから受け取る行数を比べる。
    Account.insert_all!((1001..1300).map { |id| {id:, email: "a#{id}@example.com", password_digest: "x"} })
    Reservation.insert_all!((1001..1300).map { |id| {event_id: 12, account_id: id, name: "参加者#{id}"} })
    load file("reports/event.rb")
    names, loaded = queries { Event.includes(:latest_reservation).order(:id).map { _1.latest_reservation.name } }
    _, one = queries { latest_reservations.to_a }
    data[:preload] = {reservations: Reservation.count, names:, sql: loaded, latest: {rows: one.sum { _1[:rows] }}}
  end
end
