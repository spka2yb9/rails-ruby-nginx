# frozen_string_literal: true

require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :events, :called_off_at, :datetime
  add_column :booking_changes, :reason, :string
end
Event.reset_column_information
BookingChange.reset_column_information
require_relative "event"
require_relative "notice"
ActiveRecord::Base.partial_inserts = false

%w[ito aoki mori host].each.with_index(1) do |name, id|
  Account.create!(id:, email: "#{name}@example.test", password: SecureRandom.hex(20))
end
STEPS = JSON.parse(File.read(File.join(__dir__, "steps.json")))
def db = ActiveRecord::Base.lease_connection

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
        mysql: db.select_value("SELECT VERSION()"), stops: [], orders: [], ways: [], nested: [], scopes: [], notices: []}

RSpec.describe "関連する更新を1つのトランザクションにまとめる", order: :defined do
  let(:host) { Account.find(4) }

  before { prepare }

  def prepare(blank: nil)
    [BookingChange, Reservation, Event].each(&:delete_all)
    db.execute("ALTER TABLE booking_changes AUTO_INCREMENT = 1")
    Event.create!(id: 7, capacity: 3, organizer_id: 4, closes_at: 1.year.from_now)
    %w[伊藤 青木\ 葵 森].each.with_index(1) do |name, id|
      ticket = Reservation.create!(id:, event_id: 7, account_id: id, name:)
      ticket.update_columns(name: "") if id == blank
    end
  end

  def use(kind)
    $VERBOSE, was = nil, $VERBOSE
    load File.join(__dir__, "#{kind}.rb")
  ensure
    $VERBOSE = was
  end

  # 発行されたSQLを、完了した順に渡す。時刻は実行するたびに変わるので、固定の値に置き換える。
  def listen(job)
    seen = ->(*, payload) do
      next if payload[:name] == "SCHEMA" || !payload[:sql].match?(/\A(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|UPDATE|INSERT|SELECT)/)
      values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
      sql = payload[:sql].delete("`").gsub("?") { db.quote(values.shift) }
      job.call(sql.gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-08-01 09:00:00'"))
    end
    ActiveSupport::Notifications.subscribed(seen, "sql.active_record") { yield }
  end

  def state
    {status: Reservation.find(3).status, changes: BookingChange.order(:id).pluck(:reservation_id, :action, :reason)}
  end

  # 子プロセスでキャンセルの処理を進め、stop 番目のSQLが終わったところで強制終了する。
  def stop_after(stop, reason)
    from, to = IO.pipe
    child = fork do
      from.close
      count = 0
      step = ->(sql) do
        next unless (count += 1) == stop
        raw = db.raw_connection
        inner = {status: raw.query("SELECT status FROM reservations WHERE id = 3", as: :array).first.first,
                 changes: raw.query("SELECT reservation_id, action, reason FROM booking_changes ORDER BY id", as: :array).to_a}
        to.write(JSON.generate(sql:, inner:))
        to.close
        Process.kill(:KILL, Process.pid)
        sleep
      end
      ticket, account = Reservation.find(3), Account.find(4)
      listen(step) { ticket.cancel_by_host!(account, reason) }
      exit!(0)
    rescue ActiveRecord::RecordInvalid => e
      to.write(JSON.generate(error: e.message))
      to.close
      exit!(1)
    rescue Exception => e # 子プロセスがRSpecの続きを実行しないようにする
      warn e.full_message
      exit!(2)
    end
    to.close
    result = from.read
    Process.wait(child)
    [$?.signaled?, result.empty? ? {} : JSON.parse(result, symbolize_names: true)]
  end

  %w[loose together].product(["電話で連絡", ""]).each do |kind, reason|
    it "SQLが1つ終わるたびに中断する #{kind} 理由=#{reason.inspect}" do
      use(kind)
      steps = []
      (1..).each do |stop|
        prepare
        killed, result = stop_after(stop, reason)
        unless killed
          data[:stops] << {kind:, reason:, steps:, error: result[:error], finished: state}
          break
        end
        steps << {**result, left: state}
      end
      verbs = steps.map { |s| s[:sql][/\A\w+/] }
      full = %w[BEGIN UPDATE INSERT COMMIT]
      expected = {["loose", true] => %w[BEGIN UPDATE COMMIT BEGIN INSERT COMMIT], ["loose", false] => %w[BEGIN UPDATE COMMIT],
                  ["together", true] => full, ["together", false] => %w[BEGIN UPDATE ROLLBACK]}
      expect(verbs).to eq(expected.fetch([kind, reason.present?]))
      left = steps.map { |s| [s[:left][:status], s[:left][:changes].size] }
      changed = ["cancelled", 0]
      kept = ["confirmed", 0]
      expect(left).to eq({["loose", true] => [kept, kept, changed, changed, changed, ["cancelled", 1]], ["loose", false] => [kept, kept, changed],
                          ["together", true] => [kept, kept, kept, ["cancelled", 1]], ["together", false] => [kept]*3}.fetch([kind, reason.present?]))
    end
  end

  it "SQLを順番に実行し、残る行を調べる" do
    config = ActiveRecord::Base.connection_db_config.configuration_hash.slice(:host, :port, :username, :password, :database)
    STEPS["orders"].each do |order|
      client = Mysql2::Client.new(**config, encoding: "utf8mb4")
      STEPS["table"].split(";").each { |sql| client.query(sql.sub("CREATE TABLE", "CREATE TEMPORARY TABLE")) unless sql.strip.empty? }
      results = order.map do |key|
        client.query(STEPS["sql"][key])
        true
      rescue Mysql2::Error
        false
      end
      client.query("ROLLBACK")
      data[:orders] << {order:, results:, status: client.query("SELECT status FROM reservations WHERE id = 3").first["status"],
                        changes: client.query("SELECT COUNT(*) AS n FROM booking_changes").first["n"]}
    ensure
      client&.close
    end
    expect(data[:orders].map { |o| [o[:status], o[:changes]] }).to eq(
      [["cancelled", 0], ["cancelled", 1], ["confirmed", 0], ["cancelled", 0], ["confirmed", 0], ["cancelled", 1], ["confirmed", 0], ["cancelled", 0],
       ["cancelled", 0]]
    )
  end

  WAYS = {
    outside: <<~RUBY,
      begin
        ticket.transaction do
          ticket.update!(status: "cancelled")
          ticket.changes_log.create!(change)
        end
      rescue ActiveRecord::RecordInvalid
        :invalid
      end
    RUBY
    inside: <<~RUBY,
      ticket.transaction do
        ticket.update!(status: "cancelled")
        ticket.changes_log.create!(change)
      rescue ActiveRecord::RecordInvalid
        :invalid
      end
    RUBY
    quiet: <<~RUBY,
      ticket.transaction do
        ticket.update!(status: "cancelled")
        ticket.changes_log.create(change)
      end
    RUBY
    rollback: <<~RUBY
      ticket.transaction do
        ticket.update!(status: "cancelled")
        saved = ticket.changes_log.create(change)
        raise ActiveRecord::Rollback if saved.new_record?
      end
    RUBY
  }.freeze

  it "例外を rescue する場所によって、コミットかロールバックかが変わる" do
    WAYS.each do |way, code|
      prepare
      ticket = Reservation.find(3)
      change = {action: "cancelled", actor: host, reason: ""}
      sql = []
      listen(->(s) { sql << s }) { binding.eval(code) }
      data[:ways] << {way:, code:, sql:, ruby: ticket.status, row: Reservation.find(3).status, changes: BookingChange.count}
    end
    expect(data[:ways].map { |w| [w[:sql].last, w[:ruby], w[:row], w[:changes]] }).to eq(
      [["ROLLBACK", "cancelled", "confirmed", 0], ["COMMIT", "cancelled", "cancelled", 0],
       ["COMMIT", "cancelled", "cancelled", 0], ["ROLLBACK", "cancelled", "confirmed", 0]]
    )
  end

  it "requires_new を付けると、内側だけをロールバックできる" do
    [false, true].each do |requires_new|
      prepare
      sql = []
      listen(->(s) { sql << s }) do
        Reservation.transaction do
          Reservation.find(1).update!(status: "cancelled")
          Reservation.transaction(requires_new:) do
            Reservation.find(3).update!(status: "cancelled")
            raise ActiveRecord::Rollback
          end
        end
      end
      data[:nested] << {requires_new:, sql: sql.reject { |s| s.start_with?("SELECT") }, rows: Reservation.order(:id).pluck(:id, :status)}
    end
    expect(data[:nested].map { |n| n[:rows].map(&:last) }).to eq([%w[cancelled confirmed cancelled], %w[cancelled confirmed confirmed]])
  end

  %w[each whole].product([nil, 1, 2, 3]).each do |scope, blank|
    it "イベントを中止する #{scope} 名前のない予約=#{blank.inspect}" do
      use("together")
      prepare(blank:)
      call = scope == "each" ? :call_off_one_by_one! : :call_off!
      attempt = lambda do
        sql, error = [], nil
        listen(->(s) { sql << s }) do
          Event.find(7).public_send(call, host, "悪天候のため")
        rescue ActiveRecord::RecordInvalid => e
          error = e.message
        end
        logged = BookingChange.group(:reservation_id).count
        {error:, sql: sql.reject { |s| s.include?("FROM accounts") || s.include?("FROM events") }, called_off: Event.find(7).called_off_at.present?,
         tickets: Reservation.order(:id).map { |t| {id: t.id, name: t.name, status: t.status, changes: logged.fetch(t.id, 0)} }}
      end
      first = attempt.call
      again = nil
      if blank
        Reservation.find(blank).update!(name: "電話受付の参加者")
        again = attempt.call
        expect(again).to include(error: nil, called_off: true)
        expect(again[:tickets].map { |t| t.values_at(:status, :changes) }).to eq([["cancelled", 1]]*3)
      end
      done = blank ? (scope == "each" ? blank - 1 : 0) : 3
      expect(first[:tickets].count { |t| t[:status] == "cancelled" }).to eq(done)
      expect(first[:called_off]).to eq(blank.nil? || scope == "each")
      data[:scopes] << {scope:, blank:, first:, again:}
    end
  end

  {"saving" => SavingReservation, "committed" => CommittedReservation}.each do |timing, model|
    %w[ok blank down outer].each do |result|
      it "通知メールを送るタイミング #{timing} #{result}" do
        use("together")
        Notice.reset
        Notice.down = result == "down"
        log, error = [], nil
        allow(Notice).to receive(:cancelled).and_wrap_original do |original, ticket|
          log << {kind: "notice", name: ticket.name, sent: !Notice.down}
          original.call(ticket)
        end
        listen(->(s) { log << {kind: "sql", sql: s} }) do
          ticket = model.find(3)
          if result == "outer"
            Reservation.transaction do
              ticket.cancel_by_host!(host, "悪天候のため")
              raise ActiveRecord::RecordInvalid.new(Reservation.new), "2人目のキャンセルに失敗"
            end
          else
            ticket.cancel_by_host!(host, result == "blank" ? "" : "電話で連絡")
          end
        rescue ActiveRecord::RecordInvalid, Notice::Down => e
          error = e.message
        end
        log.reject! { |e| e[:sql]&.start_with?("SELECT") }
        data[:notices] << {timing:, result:, log:, error:, sent: Notice.sent, **state}
        early = timing == "saving"
        expect([Notice.sent.size, state[:status], state[:changes].size]).to eq(
          {"ok" => [1, "cancelled", 1], "blank" => [early ? 1 : 0, "confirmed", 0],
           "down" => early ? [0, "confirmed", 0] : [0, "cancelled", 1], "outer" => [early ? 1 : 0, "confirmed", 0]}.fetch(result)
        )
      end
    end
  end

  #region rollback
  it "理由が空なら、予約も変更履歴も変わらない" do
    ticket = Reservation.find(3)

    expect { ticket.cancel_by_host!(host, "") }.to raise_error(ActiveRecord::RecordInvalid)

    expect(ticket.reload.status).to eq("confirmed")
    expect(ticket.changes_log).to be_empty
  end
  #endregion

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data.slice(:stops, :orders, :ways, :nested, :scopes, :notices).transform_values(&:size) ==
                {stops: 4, orders: 9, ways: 4, nested: 2, scopes: 8, notices: 8}
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
  end
end
