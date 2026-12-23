# frozen_string_literal: true

require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :events, :meeting_place, :string, null: false, default: "正門前"
  add_column :events, :belongings, :string, null: false, default: "懐中電灯"
  add_column :events, :booked_count, :integer, null: false, default: 0
  add_column :events, :lock_version, :integer, null: false, default: 0
end
Event.reset_column_information
require_relative "cancel"
require_relative "duo"

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  get "/events/:id/edit", to: "guides#edit"
  patch "/events/:id", to: "guides#update"
end

PASSWORD = SecureRandom.hex(20)
%w[ito aoki mori host].each.with_index(1) { |name, id| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
def db = ActiveRecord::Base.lease_connection

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING, mysql: db.select_value("SELECT VERSION()"),
        isolation: db.select_value("SELECT @@transaction_isolation"), cancels: [], edits: [], reads: [], orders: [], versions: [], seats: []}

RSpec.describe "競合を防ぐ方法を選ぶ", order: :defined do
  before do
    [Login, BookingChange, Reservation, Event].each(&:delete_all)
    Event.create!(id: 7, capacity: 3, booked_count: 2, organizer_id: 4, closes_at: 1.year.from_now)
    {1 => [1, "伊藤"], 2 => [2, "青木 葵"]}.each { |id, (account_id, name)| Reservation.create!(id:, event_id: 7, account_id:, name:) }
  end

  # read と condition は、Aがコミットするまで同じ順番で進む。どちらの処理も、先に予約を読み取っている。
  same = [%w[A SELECT], %w[B SELECT], %w[A UPDATE], ["B", "UPDATE", :wait], %w[A INSERT], %w[A COMMIT]]
  {
    "read" => [:cancel_after_read!, same + [%w[B INSERT], %w[B COMMIT]], 2],
    "condition" => [:cancel_if_confirmed!, same + [%w[B ROLLBACK]], 1],
    "lock" => [:cancel_with_lock!, [%w[A SELECT], %w[B SELECT], %w[A SELECT], ["B", "SELECT", :wait], %w[A UPDATE], %w[A INSERT], %w[A COMMIT], %w[B ROLLBACK]], 1],
  }.each do |way, (method, plan, changes)|
    it "本人と主催者が同じ予約をキャンセルする #{way}" do
      actors = {"A" => Account.find(2), "B" => Account.find(4)}
      duo = Duo.new(plan)
      results = duo.run(actors.to_h { |who, actor| [who, -> { Reservation.find(2).public_send(method, actor); "ok" }] })
      expect(results).to eq(["ok", changes == 2 ? "ok" : "Reservation::Conflict"])
      expect(BookingChange.where(reservation_id: 2).count).to eq(changes)
      data[:cancels] << {way:, results:, changes: BookingChange.order(:id).pluck(:actor_id, :action), log: duo.log}
    end
  end

  def client
    session = ActionDispatch::Integration::Session.new(MemberApp)
    session.https!
    session.get "/form"
    session.post "/login", params: {email: "host@example.test", password: PASSWORD, authenticity_token: session.response.body}
    expect(session.response.status).to eq(204)
    session.get "/form"
    [session, session.response.body]
  end

  [false, true].each do |sends_version|
    it "2つの画面でイベントの案内を編集する lock_versionを送信する=#{sends_version}" do
      phone, pc = client, client
      opened = [phone, pc].map { |session, _| session.get("/events/7/edit"); JSON.parse(session.response.body) }
      steps = [[phone, opened[0].merge("belongings" => "懐中電灯と上着")], [pc, opened[1].merge("meeting_place" => "東門")]].map do |(session, token), form|
        form = form.except("lock_version") unless sends_version
        sql = []
        seen = ->(*, payload) do
          next unless payload[:sql].start_with?("UPDATE")
          values = payload[:binds].map(&:value_for_database)
          sql << payload[:sql].delete("`").gsub("?") { db.quote(values.shift) }
        end
        ActiveSupport::Notifications.subscribed(seen, "sql.active_record") do
          session.patch "/events/7", params: {event: form, authenticity_token: token}
        end
        {form:, status: session.response.status, sql:, row: Event.find(7).slice(:meeting_place, :belongings, :lock_version)}
      end
      expect(steps.map { |s| s[:status] }).to eq([303, sends_version ? 409 : 303])
      expect(steps.last[:row]).to eq(sends_version ? {"meeting_place" => "正門前", "belongings" => "懐中電灯と上着", "lock_version" => 1} :
                                                     {"meeting_place" => "東門", "belongings" => "懐中電灯", "lock_version" => 2})
      data[:edits] << {sends_version:, opened: opened.first, steps:}
    end
  end

  it "最新と同じ内容でも、lock_versionが古ければ409を返す" do
    session, token = client
    Event.find(7).update!(belongings: "懐中電灯と上着")
    form = {meeting_place: "正門前", belongings: "懐中電灯と上着"}
    data[:same] = [0, 1].to_h do |lock_version|
      session.patch "/events/7", params: {event: {**form, lock_version:}, authenticity_token: token}
      [lock_version, session.response.status]
    end
    expect(data[:same]).to eq(0 => 409, 1 => 303)
    expect(Event.find(7).lock_version).to eq(1)
  end

  COUNT = "SELECT COUNT(*) FROM reservations WHERE event_id = 7 AND status = 'confirmed'"
  INSERT = "INSERT INTO reservations (event_id, account_id, name) VALUES (7, 3, '森')"

  # 予約を数えるAと、予約を追加するB。Aが最初に数えるタイミングと、分離レベルを変える。
  ["READ UNCOMMITTED", "READ COMMITTED", "REPEATABLE READ"].product([true, false]).each do |level, early|
    it "分離レベルと最初に数えるタイミングで、読み取る件数が変わる #{level} 追加より先に数える=#{early}" do
      a, b = Array.new(2) { ActiveRecord::Base.connection_pool.checkout }
      steps = []
      send = ->(who, conn, sql) { steps << {who:, sql:, value: sql.start_with?("SELECT") ? conn.select_value(sql) : (conn.execute(sql) && nil)} }
      a.execute("SET TRANSACTION ISOLATION LEVEL #{level}")
      send.("A", a, "BEGIN")
      send.("A", a, COUNT) if early
      send.("B", b, "BEGIN")
      send.("B", b, INSERT)
      send.("A", a, COUNT) if early
      send.("B", b, "COMMIT")
      send.("A", a, COUNT)
      send.("A", a, COUNT + " FOR UPDATE")
      send.("A", a, COUNT)
      send.("A", a, "COMMIT")
      send.("A", a, COUNT)
      expected = {"READ UNCOMMITTED" => [2, 3, 3, 3, 3, 3], "READ COMMITTED" => [2, 2, 3, 3, 3, 3], "REPEATABLE READ" => [2, 2, 2, 3, 2, 3]}[level]
      expected = [3, 3, 3, 3] unless early
      expect(steps.filter_map { |s| s[:value] }).to eq(expected)
      data[:reads] << {level:, early:, steps:}
    ensure
      [a, b].each { |c| c.execute("ROLLBACK"); ActiveRecord::Base.connection_pool.checkin(c) }
    end
  end

  it "SERIALIZABLEでは、予約を追加する処理が待つ" do
    a = ActiveRecord::Base.connection_pool.checkout
    a.execute("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE")
    a.execute("BEGIN")
    expect(a.select_value(COUNT)).to eq(2)
    b = Thread.new { ActiveRecord::Base.connection_pool.with_connection { |c| c.execute(INSERT) } }
    expect(b.join(0.5)).to be_nil
    expect(a.select_value(COUNT)).to eq(2)
    a.execute("COMMIT")
    expect(b.join(5)).to eq(b)
    expect(Reservation.count).to eq(3)
    data[:serializable] = {waited: true}
  ensure
    ActiveRecord::Base.connection_pool.checkin(a)
  end

  {"early" => [:book_after_reading!, 4], "first" => [:book_after_lock!, 3]}.each do |order, (method, booked)|
    it "会員を読み取るタイミングで、受け付ける予約の件数が変わる #{order}" do
      first = order == "early" ? [%w[B SELECT], ["B", "SELECT", :wait]] : [["B", "SELECT", :wait]]
      after = order == "early" ? [%w[B SELECT], %w[B INSERT], %w[B COMMIT]] : [%w[B SELECT], %w[B SELECT], %w[B ROLLBACK]]
      duo = Duo.new([*[%w[A SELECT]]*3, *first, %w[A INSERT], %w[A COMMIT], *after])
      results = duo.run({"A" => [1, "高橋"], "B" => [3, "森"]}.transform_values { |id, name| -> { Event.new({id: 7}).public_send(method, id, name); "ok" } })
      expect(Reservation.count).to eq(booked)
      expect(results).to eq(["ok", booked == 4 ? "ok" : "Reservation::Conflict"])
      data[:orders] << {order:, results:, booked:, log: duo.log}
    end
  end

  # 予約番号2の名前とステータスを順に更新し、最初にSELECTを実行したタイミングと読み取り方ごとに、返る内容を調べる。
  it "通常のSELECTは、最初のSELECTの時点の内容を返し続ける" do
    pool = ActiveRecord::Base.connection_pool
    row = "SELECT name, status FROM reservations WHERE id = 2"
    [true, false].each do |committed|
      Reservation.find(2).update!(name: "青木", status: "confirmed")
      readers = {}
      open = ->(at) do
        readers[at] = pool.checkout
        readers[at].execute("BEGIN")
        readers[at].select_value("SELECT COUNT(*) FROM reservations")
      end
      writer = pool.checkout
      open.(0)
      writer.execute("UPDATE reservations SET name = '青木 葵' WHERE id = 2")
      open.(1)
      writer.execute("BEGIN")
      writer.execute("UPDATE reservations SET status = 'cancelled' WHERE id = 2")
      writer.execute("COMMIT") if committed
      open.(2)
      readers.each do |at, conn|
        data[:versions] << {committed:, at:, lock: false, row: conn.select_rows(row).first, waited: false}
        locked = Thread.new { conn.select_rows(row + " FOR UPDATE").first }
        waited = locked.join(0.4).nil?
        writer.execute("COMMIT") if waited
        data[:versions] << {committed:, at:, lock: true, row: locked.value, waited:}
        conn.execute("COMMIT")
        next unless waited
        writer.execute("UPDATE reservations SET status = 'confirmed' WHERE id = 2")
        writer.execute("BEGIN")
        writer.execute("UPDATE reservations SET status = 'cancelled' WHERE id = 2")
      end
      writer.execute("ROLLBACK")
      [writer, *readers.values].each { |c| pool.checkin(c) }
    end
    old, renamed, cancelled = ["青木", "confirmed"], ["青木 葵", "confirmed"], ["青木 葵", "cancelled"]
    seen = data[:versions].group_by { |v| v[:committed] }
    expect(seen[true].map { |v| v[:row] }).to eq([old, cancelled, renamed, cancelled, cancelled, cancelled])
    expect(seen[true].map { |v| v[:waited] }).to eq([false]*6)
    expect(seen[false].map { |v| v[:row] }).to eq([old, cancelled, renamed, cancelled, renamed, cancelled])
    expect(seen[false].map { |v| v[:waited] }).to eq([false, true]*3)
  end

  # 最後の1席への申し込みを、booked_countの条件と、イベントのlock_versionで制御する。
  {
    "condition" => [:book_by_count!, [%w[A UPDATE], ["B", "UPDATE", :wait], %w[A INSERT], %w[A COMMIT], %w[B ROLLBACK]], "Reservation::Conflict"],
    "version" => [:book_with_version!, [%w[A SELECT], %w[B SELECT], %w[A UPDATE], ["B", "UPDATE", :wait], %w[A INSERT], %w[A COMMIT], %w[B ROLLBACK]], "ActiveRecord::StaleObjectError"],
  }.each do |way, (method, plan, error)|
    it "最後の1席に2人が申し込む #{way}" do
      jobs = {"A" => [1, "高橋"], "B" => [3, "森"]}.transform_values do |id, name|
        event, account = Event.find(7), Account.find(id)
        -> { event.public_send(method, account, name); "ok" }
      end
      duo = Duo.new(plan)
      results = duo.run(jobs)
      expect(results).to eq(["ok", error])
      expect(Reservation.count).to eq(3)
      data[:seats] << {way:, results:, booked: Reservation.count, log: duo.log}
    end
  end

  #region race
  it "本人と主催者が同時にキャンセルしても、変更履歴は1件になる" do
    actors = {"A" => Account.find(2), "B" => Account.find(4)}
    duo = Duo.new([%w[A SELECT], %w[B SELECT], %w[A SELECT], ["B", "SELECT", :wait],
                   %w[A UPDATE], %w[A INSERT], %w[A COMMIT], %w[B ROLLBACK]])

    results = duo.run(actors.transform_values do |actor|
      -> { Reservation.find(2).cancel_with_lock!(actor) && "ok" }
    end)

    expect(results).to eq(["ok", "Reservation::Conflict"])
    expect(BookingChange.where(reservation_id: 2).count).to eq(1)
  end
  #endregion

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data.slice(:cancels, :edits, :reads, :orders, :versions, :seats).transform_values(&:size) ==
                {cancels: 3, edits: 2, reads: 6, orders: 2, versions: 12, seats: 2} && data[:serializable] && data[:same]
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
  end
end
