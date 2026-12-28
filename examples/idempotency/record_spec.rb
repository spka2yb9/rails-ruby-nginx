# frozen_string_literal: true

require_relative "../notices/setup"
require_relative "relay"
require_relative "request_key"
require_relative "api_reservations_controller"
require_relative "delivery_service"
require_relative "../outbox/outbound_message"
OutboxTable.create
require_relative "dispatch"
require "active_support/testing/time_helpers"

MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw { post "/api/v1/events/:event_id/reservations", to: "api/v1/reservations#create" }
MemberApp.routes.finalize!

TOKEN = SecureRandom.hex(32)
prepare_booking
SITE = ApiClient.create!(name: "市民講座の案内サイト", token_digest: ApiClient.digest(TOKEN), organizer_id: 4)
API = WebServer.run(MemberApp)
WIRE = Relay.new(API)
SERVICE = FakeDelivery.new
DELIVERY = WebServer.run(SERVICE)
LINE = Relay.new(DELIVERY)
CLOSED = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }
PEOPLE = {"伊藤" => "ito@example.test", "青木 葵" => "aoki@example.test", "森" => "mori@example.test"}.freeze

data = {ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::PUMA_VERSION,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        cuts: [], resends: [], deliveries: [], retry: nil, dispatch: nil}

RSpec.describe "リトライによる二重処理を防ぐ", order: :defined do
  include ActiveSupport::Testing::TimeHelpers

  before { empty }

  def empty(capacity: 3)
    [RequestKey, OutboundMessage].each(&:delete_all)
    prepare_booking(capacity:)
    WIRE.cut = LINE.cut = nil
    SERVICE.reset
    DeliveryService.port = LINE.port
  end

  def seen
    response = yield
    body = JSON.parse(response.body)
    error = body["error"]
    ["HTTP #{response.code}", body["reservation"]&.values_at("id", "name", "status") || body["id"] || (error.is_a?(Hash) ? error["code"] : error)]
  rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, EOFError => e
    [e.class.name]
  end

  def apply(name, key: nil, port: WIRE.port)
    seen do
      Call.json(port, "post", "/api/v1/events/7/reservations", {reservation: {email: PEOPLE.fetch(name), name:}},
                Host: "www.example.com", Authorization: "Bearer #{TOKEN}", "Idempotency-Key": key)
    end
  end

  def rows = Reservation.order(:id).pluck(:id, :name, :status)

  # 送信側がタイムアウトした後も、予約サービスは処理を続けている。終わるまで待ってから件数を数える。
  def settled
    Timeout.timeout(10) { sleep 0.05 until yield }
  end

  it "申し込みの途中で接続を切断する" do
    {"none" => 1, "full" => 1, "closed" => 0, "before" => 0, "after" => 1, "slow" => 1}.each do |cut, count|
      empty(capacity: cut == "full" ? 1 : 3)
      Event.find(7).reserve!(Account.find(3), "森") if cut == "full"
      WIRE.cut = cut.to_sym if %w[before after slow].include?(cut)
      answer = apply("伊藤", port: cut == "closed" ? CLOSED : WIRE.port)
      settled { Reservation.count == count }
      data[:cuts] << {cut:, answer:, reservations: Reservation.where(name: "伊藤").count}
    end
    expect(data[:cuts].map { |c| [c[:cut], c[:answer].first, c[:reservations]] }).to eq(
      [["none", "HTTP 201", 1], ["full", "HTTP 409", 0], ["closed", "Errno::ECONNREFUSED", 0],
       ["before", "EOFError", 0], ["after", "EOFError", 1], ["slow", "Net::ReadTimeout", 1]]
    )
  end

  it "同じ申し込みを、キーなしと同じキーで2回送信する" do
    [nil, '"8e03978e-40d5-43e8-bc93-6894a57f9324"'].product(%w[lost cancelled changed full twice]).each do |key, scene|
      empty(capacity: scene == "full" ? 1 : 3)
      mori = Event.find(7).reserve!(Account.find(3), "森") if scene == "full"
      if scene == "twice"
        answers = 2.times.map { Thread.new { apply("伊藤", key:) } }.map(&:value).sort_by(&:to_s)
      else
        WIRE.cut = :after if scene == "lost"
        answers = [apply("伊藤", key:)]
        WIRE.cut = nil
        settled { Reservation.where(name: "伊藤").exists? } if scene == "lost"
        Reservation.last.change!(actor: Account.find(1), action: "cancelled") if scene == "cancelled"
        mori&.change!(actor: Account.find(3), action: "cancelled")
        answers << apply(scene == "changed" ? "青木 葵" : "伊藤", key:)
      end
      data[:resends] << {key: !key.nil?, scene:, answers:, rows: rows.reject { |r| r[1] == "森" }.map { |id, *rest| [id - (mori ? 1 : 0), *rest] },
                         keys: RequestKey.count}
    end
    table = data[:resends].to_h { |r| [[r[:key], r[:scene]], [r[:answers].map(&:first), r[:rows].size, r[:keys]]] }
    expect(table).to eq(
      [false, "lost"] => [["EOFError", "HTTP 409"], 1, 0], [false, "cancelled"] => [["HTTP 201", "HTTP 201"], 2, 0],
      [false, "changed"] => [["HTTP 201", "HTTP 201"], 2, 0], [false, "full"] => [["HTTP 409", "HTTP 201"], 1, 0],
      [false, "twice"] => [["HTTP 201", "HTTP 409"], 1, 0],
      [true, "lost"] => [["EOFError", "HTTP 201"], 1, 1], [true, "cancelled"] => [["HTTP 201", "HTTP 201"], 1, 1],
      [true, "changed"] => [["HTTP 201", "HTTP 422"], 1, 1], [true, "full"] => [["HTTP 409", "HTTP 201"], 1, 1],
      [true, "twice"] => [["HTTP 201", "HTTP 201"], 1, 1]
    )
  end

  it "担当ではないイベントと、会員がいないメールアドレスでは予約しない" do
    code = lambda do |email|
      Call.json(API, "post", "/api/v1/events/7/reservations", {reservation: {email:, name: "伊藤"}},
                Host: "www.example.com", Authorization: "Bearer #{TOKEN}", "Idempotency-Key": '"check"').code
    end
    expect(code["nobody@example.test"]).to eq("422")
    Event.find(7).update!(organizer_id: 3)
    expect(code["ito@example.test"]).to eq("404")
    expect([Reservation.count, RequestKey.count]).to eq([0, 0])
  end

  it "確認メールのリクエストが失敗した後の対応を比べる" do
    %w[closed after before refused].product(%w[blind keyed ask]).each do |scene, action|
      empty
      Account.find(1).update!(email: "ito@example.invalid") if scene == "refused"
      message = Event.find(7).reserve!(Account.find(1), "伊藤").outbound_messages.create!(kind: "confirmed")
      DeliveryService.port = CLOSED if scene == "closed"
      LINE.cut = scene.to_sym if %w[after before].include?(scene)
      message.dispatch
      settled { SERVICE.sent.size == 1 } if scene == "after"
      first = message.reload.state
      DeliveryService.port = LINE.port
      LINE.cut = nil
      answer = seen do
        response = action == "ask" ? DeliveryService.find(key: message.key) : DeliveryService.post(message, key: action == "keyed" ? message.key : nil)
        message.settle(response)
        response
      end
      data[:deliveries] << {scene:, action:, first:, answer:, state: message.reload.state, provider: message.provider_id, sent: SERVICE.sent.size}
    end
    table = data[:deliveries].to_h { |d| [[d[:scene], d[:action]], d.values_at(:first, :state, :sent)] }
    expect(table).to eq(
      %w[closed blind] => ["pending", "sent", 1], %w[closed keyed] => ["pending", "sent", 1], %w[closed ask] => ["pending", "pending", 0],
      %w[after blind] => ["unknown", "sent", 2], %w[after keyed] => ["unknown", "sent", 1], %w[after ask] => ["unknown", "sent", 1],
      %w[before blind] => ["unknown", "sent", 1], %w[before keyed] => ["unknown", "sent", 1], %w[before ask] => ["unknown", "pending", 0],
      %w[refused blind] => ["failed", "failed", 0], %w[refused keyed] => ["failed", "failed", 0], %w[refused ask] => ["failed", "pending", 0]
    )
  end

  it "リトライの間隔と上限を確認する" do
    log = StringIO.new
    Rails.logger, logger = Logger.new(log), Rails.logger
    ActiveJob::Base.queue_adapter = :test
    data[:jitter], ActiveJob::Base.retry_jitter = ActiveJob::Base.retry_jitter, 0
    ActionMailer::Base.smtp_settings = {address: "127.0.0.1", port: CLOSED, open_timeout: 1}
    reservation = Event.find(7).reserve!(Account.find(1), "伊藤")
    waits = []
    freeze_time do
      ConfirmationJob.perform_later(reservation.id)
      while (job = ActiveJob::Base.queue_adapter.enqueued_jobs.shift)
        waits << (job[:at] - Time.now.to_f).round if job[:at]
        ActiveJob::Base.execute(job.slice(*job.keys.grep(String)))
      end
    end
    data[:retry] = {waits:, log: log.string[/予約番号\d+の確認メールを送信できません.*/]}
    expect(data[:retry]).to eq(waits: [3, 18, 83, 258], log: "予約番号1の確認メールを送信できません Errno::ECONNREFUSED")

    DeliveryService.port = CLOSED
    message = reservation.outbound_messages.create!(kind: "confirmed")
    start = 1.second.from_now.change(usec: 0)
    tried = (0..400).select do |minute|
      travel_to(start + minute.minutes) { before = message.reload.attempts; DispatchMessagesJob.perform_now; message.reload.attempts > before }
    end
    data[:dispatch] = {tried:, state: message.state, attempts: message.attempts}
    expect(data[:dispatch]).to eq(tried: [0, 1, 6, 36, 156], state: "pending", attempts: 5)
    message.update!(attempts: 0)
    travel_to(Time.utc(2027, 8, 21, 11)) { DispatchMessagesJob.perform_now }
    expect(message.reload.attempts).to eq(0)
  ensure
    Rails.logger = logger
  end

  after(:all) do
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名かトークンが残っています" if text.include?(Socket.gethostname) || text.include?(TOKEN)
    File.write(File.join(__dir__, "records.json"), text)
  end
end
