# frozen_string_literal: true

require_relative "../member_setup"
require_relative "booking"
require_relative "migrations"
ActiveRecord::Migration.verbose = false
# Rails 8.1のデフォルトの設定と同じく、INSERTにすべてのカラムを書く。
ActiveRecord::Base.partial_inserts = false

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  post "/checked/:event_id", to: "checked_bookings#create"
  post "/booked/:event_id", to: "bookings#create"
end

PASSWORD = SecureRandom.hex(20)
{1 => "ito", 2 => "aoki", 4 => "host"}.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
Event.create!(id: 7, capacity: 10, organizer_id: 4, closes_at: 1.year.from_now)
TRIAL = JSON.parse(File.read(File.join(__dir__, "steps.json")))
COLUMNS = %w[event_id account_id name status confirmed_account_id]

def db = ActiveRecord::Base.lease_connection

# 別々の接続で動く2つのリクエストを、決めた順番で進めながらSQLを記録する。
class Race
  attr_reader :log

  def initialize(together:, blocked: false)
    @together, @blocked = together, blocked
    @log, @mutex, @tick = [], Mutex.new, 0
    @seen = Hash.new { |h, k| h[k] = Concurrent::Event.new }
    %w[A B].product(%w[SELECT INSERT COMMIT]).each { |key| @seen[key] }
    @seen["B INSERT開始"]
  end

  def run(jobs)
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") do
      threads = jobs.map do |who, job|
        wait(["A", "SELECT"]) if @together && who == "B"
        thread = Thread.new do
          Thread.current.thread_variable_set(:who, who)
          job.call
        ensure
          ActiveRecord::Base.connection_handler.clear_active_connections!
        end
        thread.join unless @together
        thread
      end
      threads.map(&:value)
    end
  end

  def start(_, id, payload)
    who, verb = watch(payload)
    return unless who
    # Bは、AがINSERTするまで次のSQLへ進まない。コミットもAの後にそろえる。
    wait(["A", "INSERT"]) if @together && who == "B" && @seen[["B", "SELECT"]].set?
    wait(["A", "COMMIT"]) if @together && who == "B" && verb == "COMMIT"
    @mutex.synchronize { @log << {who:, sql: fill(payload), start: @tick += 1, id: [id, payload.object_id]} }
    @seen["B INSERT開始"].set if [who, verb] == %w[B INSERT]
  end

  def finish(_, id, payload)
    who, verb = watch(payload)
    return unless who
    @mutex.synchronize do
      entry = @log.reverse.find { |e| e[:who] == who && !e[:finish] }
      entry.merge!(finish: @tick += 1, error: payload[:exception]&.last)
    end
    @seen[[who, verb]].set
    return unless @together && who == "A"
    wait(["B", "SELECT"]) if verb == "SELECT"
    return unless verb == "INSERT"
    wait("B INSERT開始")
    # ユニーク制約がある場合、BのINSERTはAのコミットを待つ。待ち始めてからコミットする。
    @blocked ? sleep(0.4) : wait(["B", "INSERT"])
  end

  def entries = @log.sort_by { |e| e[:start] }.map { |e| e.except(:id) }

  private

  def wait(key) = @seen.fetch(key).wait(10) || raise("#{key} を待ったまま10秒たちました")

  def watch(payload)
    who = Thread.current.thread_variable_get(:who) or return
    return if payload[:name] == "SCHEMA"
    verb = payload[:sql][/\A\w+/]
    return unless %w[BEGIN COMMIT ROLLBACK].include?(verb) || payload[:sql].match?(/(FROM|INTO) `reservations`/)
    [who, verb]
  end

  def fill(payload)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
  end
end

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
        mysql: db.select_value("SELECT VERSION()"), lookups: [], keys: [], races: [], repair: {}}

RSpec.describe "二重予約を防ぐ", order: :defined do
  it "インデックスの有無で、読む行数を比べる" do
    kinds = {none: [], event: [:event_id], both: [:event_id, :account_id]}
    pairs = (1..100).to_a.product((1..100).to_a).shuffle(random: Random.new(1))
    kinds.each do |kind, columns|
      table = "lookup_#{kind}"
      db.create_table(table) { |t| t.bigint :event_id, null: false; t.bigint :account_id, null: false; t.string :name, null: false }
      db.add_index(table, columns, unique: kind == :both, name: "index_#{kind}") if columns.any?
      pairs.each_slice(2000) do |part|
        db.execute("INSERT INTO #{table} (event_id, account_id, name) VALUES " + part.map { |e, a| "(#{e}, #{a}, '参加者#{a}')" }.join(","))
      end
      db.execute("ANALYZE TABLE #{table}").to_a
      {both: "event_id = 7 AND account_id = 42", event: "event_id = 7", account: "account_id = 42"}.each do |query, where|
        plan = db.select_value("EXPLAIN ANALYZE SELECT * FROM #{table} WHERE #{where}")
        leaf = plan.lines.last.strip
        data[:lookups] << {index: kind, query:, where:, found: db.select_value("SELECT COUNT(*) FROM #{table} WHERE #{where}"),
                           read: Float(leaf[/actual time=\S+ rows=(\S+)/, 1]).to_i, access: leaf[/-> (.*?)(?: on |  \()/, 1]}
      end
      db.drop_table(table)
    end
    reads = data[:lookups].to_h { |l| [l.values_at(:index, :query), l[:read]] }
    expect(reads).to eq({[:none, :both] => 10000, [:none, :event] => 10000, [:none, :account] => 10000,
                         [:event, :both] => 100, [:event, :event] => 100, [:event, :account] => 10000,
                         [:both, :both] => 1, [:both, :event] => 100, [:both, :account] => 10000})
  end

  it "ユニークにするカラムの32通りで、同じ操作を試す" do
    (0..COLUMNS.size).flat_map { |n| COLUMNS.combination(n).to_a }.each do |columns|
      db.execute(TRIAL["table"].sub("CREATE TABLE", "CREATE TEMPORARY TABLE"))
      db.execute("CREATE UNIQUE INDEX one_booking ON reservations (#{columns.join(", ")})") if columns.any?
      results = TRIAL["steps"].map do |step|
        db.execute(step["sql"])
        true
      rescue ActiveRecord::RecordNotUnique
        false
      end
      data[:keys] << {columns:, results:, rows: db.select_rows("SELECT id, status FROM reservations ORDER BY id")}
    ensure
      db.execute("DROP TEMPORARY TABLE IF EXISTS reservations")
    end
    expected = TRIAL["steps"].map { |s| s["expected"] }
    # account_id と status は、予約中なら confirmed_account_id から決まるので、加えても結果は変わらない。
    enough = %w[event_id confirmed_account_id]
    expect(data[:keys].select { |k| k[:results] == expected }.map { |k| k[:columns].sort })
      .to match_array([enough, enough+%w[account_id], enough+%w[status], enough+%w[account_id status]].map(&:sort))
  end

  def client
    session = ActionDispatch::Integration::Session.new(MemberApp)
    session.https!
    session.get "/form"
    session.post "/login", params: {email: "aoki@example.test", password: PASSWORD, authenticity_token: session.response.body}
    expect(session.response.status).to eq(204)
    session.get "/form"
    [session, session.response.body]
  end

  def compete(path, together:, blocked: false)
    db.execute("DELETE FROM reservations")
    db.execute("ALTER TABLE reservations AUTO_INCREMENT = 1")
    race = Race.new(together:, blocked:)
    jobs = %w[A B].to_h do |who|
      session, token = client
      [who, -> { session.post path, params: {reservation: {name: "青木 葵"}, authenticity_token: token}; session.response }]
    end
    responses = race.run(jobs)
    {together:, responses: responses.map { |r| {status: r.status, path: r.location && URI(r.location).path} },
     rows: Reservation.order(:id).pluck(:id, :account_id, :name, :status), log: race.entries}
  end

  [false, true].each do |together|
    it "バリデーションだけで受け付ける 同時=#{together}" do
      load File.join(__dir__, "validation.rb")
      race = compete("/checked/7", together:)
      expect(race[:responses].map { |r| r[:status] }).to eq([303, together ? 303 : 422])
      expect(race[:rows].size).to eq(together ? 2 : 1)
      data[:races] << {guard: "validation", **race}
    ensure
      Reservation.clear_validators!
      Reservation.validates :name, presence: true
    end
  end

  it "重複があるテーブルにユニーク制約を追加する" do
    db.execute("DELETE FROM reservations")
    [[1, 2, "青木 葵", "confirmed"], [2, 2, "青木 葵", "confirmed"], [3, 1, "伊藤", "confirmed"]].each do |id, account_id, name, status|
      Reservation.create!(id:, event_id: 7, account_id:, name:, status:)
    end
    failure = ->(migration) do
      migration.new.migrate(:up)
      nil
    rescue ActiveRecord::StatementInvalid => e
      {klass: e.class.name, message: e.message}
    end
    data[:repair][:combined] = failure.call(CombinedChange)
    expect(db.column_exists?(:reservations, :confirmed_account_id)).to eq(true)
    data[:repair][:again] = failure.call(CombinedChange)
    db.remove_column(:reservations, :confirmed_account_id)

    expect(failure.call(AddConfirmedAccountIdToReservations)).to be_nil
    data[:repair][:index] = failure.call(AddUniqueBookingToReservations)
    data[:repair][:duplicates] = Reservation.confirmed.group(:event_id, :account_id).having("COUNT(*) > 1").count.to_a
    expect(data[:repair][:duplicates]).to eq([[[7, 2], 2]])
    Reservation.find(2).update!(status: "cancelled")
    expect(failure.call(AddUniqueBookingToReservations)).to be_nil
    expect { Event.find(7).reservations.create!(account_id: 2, name: "青木 葵") }.to raise_error(ActiveRecord::RecordNotUnique)
    Reservation.reset_column_information
    expect(Reservation.order(:id).pluck(:id, :confirmed_account_id)).to eq([[1, 2], [2, nil], [3, 1]])
  end

  [false, true].each do |together|
    it "ユニーク制約があるときに受け付ける 同時=#{together}" do
      race = compete("/booked/7", together:, blocked: true)
      expect(race[:responses]).to eq([{status: 303, path: "/reservations/1"}]*2)
      expect(race[:rows].size).to eq(1)
      data[:races] << {guard: "index", **race}
    end
  end

  #region race
  it "同じ会員の申し込みが同時に届いても、予約は1件になる" do
    race = compete("/booked/7", together: true, blocked: true)
    expect(race[:responses].map { |r| r[:path] }).to eq(["/reservations/1"] * 2)
    expect(Reservation.confirmed.where(event_id: 7, account_id: 2).count).to eq(1)
  end
  #endregion

  it "外側のトランザクションの中で、重複した予約を検索する" do
    db.execute("DELETE FROM reservations")
    event, account = Event.find(7), Account.find(2)
    Reservation.transaction do
      expect(event.find_booking(account)).to be_nil
      Thread.new { Reservation.create!(id: 50, event_id: 7, account_id: 2, name: "青木 葵") ; ActiveRecord::Base.connection_handler.clear_active_connections! }.join
      expect { Reservation.transaction(requires_new: true) { event.reservations.create!(account:, name: "青木 葵") } }.to raise_error(ActiveRecord::RecordNotUnique)
      data[:nested] = {plain: event.find_booking(account)&.id, locked: event.reservations.confirmed.lock.find_by(account:)&.id}
    end
    expect(data[:nested]).to eq(plain: nil, locked: 50)
  end

  it "create_or_find_by! で同じ結果になる" do
    db.execute("DELETE FROM reservations")
    tickets = 2.times.map { Event.find(7).reservations.create_or_find_by!(account_id: 2, status: "confirmed") { |r| r.name = "青木 葵" } }
    expect(tickets.map(&:id).uniq.size).to eq(1)
    skipped = Event.find(7).reservations.create!(account_id: 1, name: "伊藤").id - tickets.first.id
    data[:skipped] = skipped
    expect(skipped).to eq(2)
  end

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data[:lookups].size == 9 && data[:keys].size == 32 && data[:races].size == 4 && data[:nested] && data[:skipped]
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data)+"\n")
  end
end
