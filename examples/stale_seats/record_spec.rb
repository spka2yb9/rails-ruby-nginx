# frozen_string_literal: true

require_relative "setup"
require_relative "browser"
require_relative "gateway"

RECORDS = {}
RSpec.configure do |config|
  config.include ActiveSupport::Testing::TimeHelpers
  config.after { travel_back }
  config.after(:suite) do
    if RSpec.world.filtered_examples.values.flatten.all? { |e| e.execution_result.status == :passed }
      File.write("#{__dir__}/records.json", JSON.pretty_generate(RECORDS) + "\n")
    end
  end
end

# 予約が変わったときの処理を、ブロックの間だけ Reservation に加える。
def with_change(change)
  saved = Reservation.__callbacks.dup
  Reservation.class_exec(&change) if change
  yield
ensure
  Reservation.__callbacks = saved
end
def at(seconds) = travel_to(OPENS_AT + seconds)
def shown_in(body) = body[%r{<p class="seats">(.*?)</p>}, 1]
def label(count) = count.zero? ? "満員です" : "残り#{count}席"

WAYS = {timed: [Seats::Timed, nil], versioned: [Seats::Versioned, SeatChange::TOUCH], deleted: [Seats::Timed, SeatChange::AFTER]}.freeze

RSpec.describe "募集ページの残席" do
  it "ブラウザに保存したレスポンスの使い方によって、開き直した画面が変わる" do
    RECORDS[:pages] = %w[plain by_event by_seats for_minute].to_h do |way|
      [way, {same: false, booked: true}.transform_values do |booked|
        at(0)
        prepare_seats(299)
        browser = SmallBrowser.new
        [0, 20, 70].map do |second|
          at(10)
          book(2, "伊藤") if booked && second == 20
          at(second)
          answer, seen = watch { browser.open("/#{way}/events/12") }
          body = answer.delete(:body)
          answer.merge(at: second, queries: seen[:sql].size, rendered: seen[:rendered] > 0, shown: shown_in(body), actual: label(event.seats_left))
        end
      end]
    end
    second = RECORDS[:pages].transform_values { |r| r[:booked][1].values_at(:status, :shown) }
    expect(second).to eq("plain" => [200, "満員です"], "by_event" => [304, "残り1席"], "by_seats" => [200, "満員です"], "for_minute" => [nil, "残り1席"])
    expect(RECORDS[:pages].transform_values { |r| r[:same][1].values_at(:status, :rendered) }).to eq("plain" => [304, true], "by_event" => [304, false], "by_seats" => [304, false], "for_minute" => [nil, false])
    expect(RECORDS[:pages].values.map { |r| r[:booked][2][:shown] }).to eq(["満員です", "残り1席", "満員です", "満員です"])
  end

  it "共有キャッシュに保存した個人のページが、別の会員に返される" do
    prepare_seats(0)
    ACCOUNTS.first(2).each { |name, id| book(id, name) }
    pages = {"/shared/events/12" => "open", "/plain/ticket" => "private", "/shared/ticket" => "cookie", "/ignored/ticket" => "ignored"}
    with_nginx do |http|
      cookies = ACCOUNTS.first(2).map { |_, id| http.post("/login/#{id}", "")["set-cookie"][/\A[^;]+/] }
      RECORDS[:shared] = pages.map do |path, key|
        answers = cookies.map { |cookie| http.get(path, "Cookie" => cookie) }
        {key:, control: answers[0]["cache-control"], cookie: answers[0].key?("set-cookie"), saved: answers.map { |a| a["x-cache-status"] },
         names: answers.map { |a| a.body.force_encoding("UTF-8")[/<p>(.*?)さんの予約/, 1] }}
      end
    end
    expect(RECORDS[:shared].map { |r| [r[:saved][1], r[:names][1]] }).to eq([["HIT", nil], ["MISS", "青木 葵"], ["MISS", "青木 葵"], ["HIT", "伊藤"]])
  end

  it "古い残席数を表示する時間は、キーと有効期限の決め方によって変わる" do
    RECORDS[:keys] = WAYS.transform_values do |(mode, change)|
      at(0)
      prepare_seats(299)
      with_change(change) do
        [[0], [20, :book], [30], [70], [80, :cancel], [90]].map do |second, did|
          at(second)
          result, seen = watch do
            case did
            when :book then book(2, "伊藤")
            when :cancel then Reservation.confirmed.first.update!(status: "cancelled")
            else event.extend(mode).shown_seats
            end
          end
          entry = Rails.cache.send(:read_entry, "events/12/seats")
          {at: second, did:, shown: (result unless did), counted: did.nil? && seen[:sql].any? { |s| s.include?("COUNT(*)") },
           touched: seen[:sql].any? { |s| s.start_with?("UPDATE `events`") }, saved: entry&.value, version: entry&.version, left: event.seats_left}
        end
      end
    end
    shown = RECORDS[:keys].transform_values { |rows| rows.filter_map { |r| [r[:shown], r[:left]] unless r[:did] } }
    expect(shown).to eq(timed: [[1, 1], [1, 0], [0, 0], [0, 1]], versioned: [[1, 1], [0, 0], [0, 0], [1, 1]], deleted: [[1, 1], [0, 0], [0, 0], [1, 1]])
  end

  it "共有するフラグメントに会員の名前を含めると、次の会員に表示される" do
    prepare_seats(0)
    ACCOUNTS.first(2).each { |name, id| book(id, name) }
    RECORDS[:fragments] = %w[whole split].to_h do |way|
      names = ACCOUNTS.first(2).map do |_, id|
        http = ActionDispatch::Integration::Session.new(Rails.application)
        http.post("/login/#{id}")
        http.get("/#{way}/events/12/top")
        http.response.body[/<p>(.*?)さんの予約/, 1]
      end
      [way, names]
    end
    expect(RECORDS[:fragments]).to eq("whole" => %w[伊藤 伊藤], "split" => ["伊藤", "青木 葵"])
  end

  # 募集ページのリクエスト（page）と申し込み（booking）の実行順を固定し、キャッシュとDBの操作を順に記録する。
  def race(mode, hook)
    beats = []
    fired = false
    subscriber = ActiveSupport::Notifications.subscribe(/\Acache_(read|write|delete|generate)\.active_support\z|\Asql\.active_record\z/) do |name, _, _, _, p|
      who = Thread.current[:who] or next
      did = name[/cache_(\w+)/, 1]
      did ||= {/COUNT\(\*\) FROM `reservations` WHERE `reservations`.`event_id`/ => "count", /\AINSERT INTO `reservations`/ => "insert",
               /\AUPDATE `events`/ => "touch", /\ACOMMIT/ => "commit"}.find { |pattern, _| pattern.match?(p[:sql].to_s) }&.last
      did = nil if who == :booking && did == "count" # 予約の受付処理が定員を判定するSQL
      if did && did != "generate"
        entry = Rails.cache.send(:read_entry, "events/12/seats")
        beats << {who:, did:, hit: p[:hit], saved: entry&.value, left: Thread.new { event.seats_left }.value}.compact
      end
      if !fired && hook.first == [who, did]
        fired = true
        Thread.new { hook.last.call }.join
      end
    end
    yield
    beats
  ensure
    ActiveSupport::Notifications.unsubscribe(subscriber)
  end
  def open_page(mode)
    Thread.current[:who] = :page
    event.extend(mode).shown_seats
  end
  def apply
    Thread.current[:who] = :booking
    book(2, "伊藤")
  end

  it "キャッシュを削除した後に古い値が書き込まれ、次に開いた人に表示される" do
    cases = {
      after: [Seats::Timed, SeatChange::AFTER, [[:page, "generate"], -> { apply }], ->(mode) { open_page(mode) }],
      before: [Seats::Timed, SeatChange::BEFORE, [[:booking, "delete"], -> { open_page(Seats::Timed) }], ->(_) { apply }],
      versioned: [Seats::Versioned, SeatChange::TOUCH, [[:page, "generate"], -> { apply }], ->(mode) { open_page(mode) }]
    }
    RECORDS[:races] = cases.transform_values do |(mode, change, hook, first)|
      at(0)
      prepare_seats(299)
      with_change(change) do
        beats = race(mode, hook) { Thread.new { first.call(mode) }.join }
        later = [15, 70].map do |second|
          at(second)
          {at: second, shown: event.extend(mode).shown_seats, left: event.seats_left}
        end
        {beats:, later:}
      end
    end
    expect(RECORDS[:races].transform_values { |r| r[:later].map { |l| [l[:shown], l[:left]] } })
      .to eq(after: [[1, 0], [0, 0]], before: [[1, 0], [0, 0]], versioned: [[0, 0], [0, 0]])
  end

  it "キャッシュの残席数で受付を判定すると、定員を超えたり、空席があるのに満員になったりする" do
    RECORDS[:judges] = {over: [1, 300], refused: [0, 299]}.flat_map do |key, (saved, booked)|
      {table: BookingIntake, cache: CachedIntake}.map do |judge, intake|
        at(0)
        prepare_seats(booked)
        Rails.cache.write("events/12/seats", saved, expires_in: 1.minute)
        result = begin
          intake.call(event: event.extend(Seats::Timed), account: Account.find(4), name: "森", source: "web") && "booked"
        rescue Reservation::Conflict => e
          e.message
        end
        {key:, judge:, saved:, left: 300 - booked, result:, confirmed: event.reservations.confirmed.count}
      end
    end
    expect(RECORDS[:judges].map { |r| [r[:result], r[:confirmed]] }).to eq([["full", 300], ["booked", 301], ["booked", 300], ["full", 299]])
  end

  # 有効期限が切れた直後に20件のリクエストが届く。先頭の1件が計算している間に、残りの19件が届く。
  def rush(mode)
    started, finish = Queue.new, Queue.new
    page = Module.new do
      define_method(:seats_left) do
        left = super()
        Thread.current[:calculated] = true
        started << true
        finish.pop
        left
      end
    end
    requests = Array.new(20) do |i|
      Thread.new do
        sleep 0.01 until i.zero? || started.size.positive?
        target = event.extend(mode)
        target.singleton_class.prepend(page)
        shown = target.shown_seats
        started << true # 計算せずに終えたときも、残りのリクエストを開始する
        {shown:, calculated: !!Thread.current[:calculated]}
      end
    end
    sleep 0.05 until requests.all? { |t| !t.alive? || t[:calculated] }
    20.times { finish << true }
    requests.map(&:value)
  end

  it "有効期限が切れた瞬間に、同じ計算が重複する" do
    RECORDS[:rush] = {timed: Seats::Timed, raced: Seats::Raced, warmed: Seats::Warmed}.transform_values do |mode|
      at(0)
      prepare_seats(120)
      mode == Seats::Warmed ? event.extend(mode).refresh_seats : event.extend(mode).shown_seats
      at(30)
      Reservation.insert_all!(Array.new(85) { |i| {event_id: 12, account_id: i + 150, name: "参加者", created_at: Time.current} })
      if mode == Seats::Warmed
        at(60)
        event.extend(mode).refresh_seats
      end
      at(61)
      rows = rush(mode)
      after = event.extend(mode).shown_seats
      {rows:, after:, left: event.seats_left}
    end
    counts = RECORDS[:rush].transform_values { |r| [r[:rows].count { |x| x[:calculated] }, r[:rows].map { |x| x[:shown] }.tally, r[:after]] }
    expect(counts).to eq(timed: [20, {95 => 20}, 95], raced: [1, {95 => 1, 180 => 19}, 95], warmed: [0, {95 => 20}, 95])
  end

  # 募集ページを1回開き、かかった時間（0.2秒単位）、実行したSQLの本数、ログに出力したエラーを調べる。
  def visit(path = "/cached/events/12", **options)
    log = ENV.fetch("RAILS_LOG_FILE")
    from = File.size(log)
    http = ActionDispatch::Integration::Session.new(Rails.application)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    _, seen = watch { http.get(path, **options) }
    took = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
    errors = File.read(log, mode: "r", encoding: "UTF-8")[File.read(log, from, encoding: "UTF-8").size..].to_s.lines.grep(/cache_error/)
    {status: http.response.status, shown: shown_in(http.response.body), seconds: (took * 5).round / 5.0, queries: seen[:sql].size,
     errors: errors.map { |l| l[/cache_error .+/] }}
  end
  def redis(*command) = Rails.cache.redis.then { |c| c.call(*command) }
  def container(*command) = system("docker", *command, ENV.fetch("REDIS_CONTAINER"), out: IO::NULL, exception: true)

  it "キャッシュとジョブを同じRedisに保存すると、メモリの上限でジョブが失われる" do
    RECORDS[:evictions] = %w[allkeys-lru noeviction].to_h do |policy|
      redis("FLUSHALL")
      redis("CONFIG", "SET", "maxmemory", "0")
      10.times { |i| redis("RPUSH", "queue:default", %({"class":"ConfirmationJob","args":[#{i + 1}]})) }
      redis("CONFIG", "SET", "maxmemory-policy", policy)
      redis("CONFIG", "SET", "maxmemory", redis("INFO", "memory")[/used_memory:(\d+)/, 1].to_i + 3.megabytes)
      written = Array.new(8000) { |i| Rails.cache.write("page/#{i}", SecureRandom.alphanumeric(900)) }.count(true)
      jobs = redis("LLEN", "queue:default")
      refused = begin
        1000.times { |i| redis("RPUSH", "queue:default", %({"class":"ConfirmationJob","args":[#{i}],"queue":"default","retry":true})) } && nil
      rescue Redis::CommandError => e
        e.message[/\A[^(]+/].strip
      end
      [policy, {jobs:, kept: written == 8000, refused:}]
    end
    redis("CONFIG", "SET", "maxmemory", "0")
    redis("FLUSHALL")
    expect(RECORDS[:evictions].transform_values { |r| [r[:jobs], r[:kept], r[:refused].nil?] }).to eq("allkeys-lru" => [0, true, true], "noeviction" => [10, false, false])
  end

  it "Redisが停止しても残席数を計算して表示し、応答しないときはタイムアウトまで待つ" do
    prepare_seats(299)
    usual = Rails.cache
    config = EventsApp.config
    #region store
    config.cache_store = :redis_cache_store, {
      url: ENV.fetch("REDIS_URL"),
      connect_timeout: 0.2, read_timeout: 0.2, write_timeout: 0.2
    }
    #endregion
    short = ActiveSupport::Cache.lookup_store(*config.cache_store)
    limited = -> do
      http = ActionDispatch::Integration::Session.new(Rails.application)
      Array.new(8) { http.post("/limited") }.tally
    end
    # measure_app にはsidekiqのgemを入れていないので、別のプロセスでキューに入れる。
    enqueue = -> { IO.popen({"BUNDLE_GEMFILE" => "#{__dir__}/../notices/Gemfile", "RUBYOPT" => nil}, ["bundle", "exec", "ruby", "#{__dir__}/enqueue.rb"], &:read).strip }
    visit
    RECORDS[:outages] = {running: visit}
    RECORDS[:enqueue] = {running: enqueue.call}
    RECORDS[:limits] = {running: limited.call}
    container("pause")
    RECORDS[:outages][:silent] = visit
    Rails.cache = short
    RECORDS[:outages][:short] = visit
    Rails.cache = usual
    container("unpause")
    container("stop")
    visit
    RECORDS[:outages][:stopped] = visit
    RECORDS[:limits][:stopped] = limited.call
    RECORDS[:enqueue][:stopped] = enqueue.call
    expect(RECORDS[:outages].transform_values { |r| r.values_at(:status, :shown) }.values).to all(eq([200, "残り1席"]))
    expect(RECORDS[:outages].transform_values { |r| r[:queries] }).to eq(running: 1, silent: 2, short: 2, stopped: 2)
    expect(RECORDS[:limits]).to eq(running: {201 => 5, 429 => 3}, stopped: {201 => 8})
    expect(RECORDS[:enqueue]).to eq(running: "enqueued", stopped: "RedisClient::CannotConnectError")
    expect(RECORDS[:outages].transform_values { |r| r[:errors].size }).to eq(running: 0, silent: 2, short: 2, stopped: 2)
  end
end
