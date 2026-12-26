# frozen_string_literal: true

require_relative "../notices/setup"
require_relative "minato_server"
require_relative "tables"
require_relative "../outbox/outbound_message"
OutboxTable.create
PaymentTables.create
require_relative "app"
require "active_support/testing/time_helpers"
require "open3"

API_KEY = SecureRandom.hex(24)
MemberApp.credentials = ActiveSupport::OrderedOptions.new.merge!(minato_api_key: API_KEY, minato_webhook_secret: FakeMinato::SECRET)
MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  post "/draft/minato", to: "webhooks/draft#create"
  post "/webhooks/minato", to: "webhooks/minato#create"
end
MemberApp.routes.finalize!
ActiveJob::Base.queue_adapter = :inline
ActionMailer::Base.delivery_method = :test

API = WebServer.run(MemberApp)
SERVICE = FakeMinato.new
MINATO = WebServer.run(SERVICE)
LINE = Relay.new(MINATO)
NOON = Time.utc(2027, 6, 20, 3)

data = {ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::PUMA_VERSION, rspec: RSpec::Core::Version::STRING, webmock: Gem.loaded_specs["webmock"].version.to_s,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        orders: [], lost: [], signatures: [], arrivals: [], changes: []}

RSpec.describe "決済サービスと連携する", order: :defined do
  include ActiveSupport::Testing::TimeHelpers

  before { empty }

  def empty(capacity: 1)
    [PaymentEvent, OutboundMessage, Payment].each(&:delete_all)
    prepare_booking(capacity:)
    Payment.lease_connection.execute("ALTER TABLE payments AUTO_INCREMENT = 1")
    ActionMailer::Base.deliveries.clear
    SERVICE.reset
    LINE.cut = nil
    Minato.port = LINE.port
  end

  def event = Event.find(7)
  def ito = Reservation.find_by(name: "伊藤")
  def pay(card, id: 1, name: "伊藤") = Checkout.call(event:, account: Account.find(id), name:, card:)
  def settled = Timeout.timeout(10) { sleep 0.05 until yield }

  def deliver(path, headers, body)
    request = Net::HTTP::Post.new(path, {"Content-Type" => "application/json", "Host" => "www.example.com", **headers})
    request.body = body
    "HTTP #{Call.request(API, request).code}"
  end

  it "予約の確定と請求の順番を変える" do
    ways = {"charge" => ChargeFirst, "seat" => ReserveFirst, "hold" => Checkout}
    ways.keys.product(%w[paid declined race]).each do |way, scene|
      empty
      travel_to(NOON)
      mori = nil
      if scene == "race"
        SERVICE.during = lambda do
          way == "hold" ? event.hold!(Account.find(3), "森") : event.reserve!(Account.find(3), "森")
          mori = "予約できた"
        rescue Reservation::Conflict
          mori = "満席のエラー"
        end
      end
      begin
        ways[way].call(event:, account: Account.find(1), name: "伊藤", card: scene == "declined" ? "card_declined" : "card_ok")
      rescue Reservation::Conflict
        nil
      end
      seat, money = ito&.status, SERVICE.charges.first["status"]
      travel_to(NOON + 20.minutes)
      data[:orders] << {way:, scene:, seat:, money:, mori:, left: 1 - event.reservations.holding_seat.count}
    end
    expect(data[:orders].to_h { |o| [[o[:way], o[:scene]], o.values_at(:seat, :money, :mori, :left)] }).to eq(
      %w[charge paid] => ["confirmed", "paid", nil, 0], %w[charge declined] => [nil, "failed", nil, 1],
      %w[charge race] => [nil, "paid", "予約できた", 0],
      %w[seat paid] => ["confirmed", "paid", nil, 0], %w[seat declined] => ["confirmed", "failed", nil, 0],
      %w[seat race] => ["confirmed", "paid", "満席のエラー", 0],
      %w[hold paid] => ["confirmed", "paid", nil, 0], %w[hold declined] => ["held", "failed", nil, 1],
      %w[hold race] => ["confirmed", "paid", "満席のエラー", 0]
    )
  end

  it "請求のレスポンスが届かなかった後の対応を比べる" do
    %w[after before slow].product(%w[new same ask]).each do |scene, action|
      empty
      scene == "slow" ? SERVICE.during = -> { sleep 2 } : LINE.cut = scene.to_sym
      payment = pay("card_ok")
      first = payment.state
      LINE.cut = nil
      settled { SERVICE.charges.any? } if scene == "after"
      case action
      when "new" then payment.charge("card_ok", key: SecureRandom.uuid)
      when "same" then payment.charge("card_ok")
      when "ask"
        found = Minato.find(payment.reference)
        found ? payment.apply(found) : payment.update!(state: "failed")
      end
      if scene == "slow"
        sleep 2.2
        settled { SERVICE.charges.any? }
      end
      data[:lost] << {scene:, action:, first:, found: action == "ask" ? found&.fetch("id") : payment.provider_id,
                      state: payment.reload.state, seat: ito.status, charges: SERVICE.charges.map { |c| c.values_at("id", "amount") }}
      # 新しいキーで2回請求すると、予約サービスに記録のない請求がミナト決済の一覧に残る。
      expect(Reconciliation.call(Date.current).map { |_, their| their["id"] }).to eq(["pay_1"]) if [scene, action] == %w[after new]
    end
    expect(data[:lost].to_h { |l| [[l[:scene], l[:action]], [l[:first], l[:state], l[:seat], l[:charges].sum(&:last)]] }).to eq(
      %w[after new] => ["unknown", "paid", "confirmed", 1000], %w[after same] => ["unknown", "paid", "confirmed", 500],
      %w[after ask] => ["unknown", "paid", "confirmed", 500],
      %w[before new] => ["unknown", "paid", "confirmed", 500], %w[before same] => ["unknown", "paid", "confirmed", 500],
      %w[before ask] => ["unknown", "failed", "held", 0],
      %w[slow new] => ["unknown", "paid", "confirmed", 1000], %w[slow same] => ["unknown", "paid", "confirmed", 500],
      %w[slow ask] => ["unknown", "failed", "held", 500]
    )
  end

  it "請求の記録がないときは、15分たつまで unknown のまま残す" do
    LINE.cut = :before
    payment = pay("card_ok")
    LINE.cut = nil
    payment.inquire
    expect(payment.reload.state).to eq("unknown")
    travel_to(16.minutes.from_now) { payment.inquire }
    expect(payment.reload.state).to eq("failed")
  end

  it "正規の通知、偽の通知、改ざんした通知、再送した通知を受け取る" do
    %w[none signature both].product(%w[genuine forged altered old]).each do |checks, scene|
      empty
      travel_to(NOON)
      Webhooks::DraftController.checks = checks
      payment = pay({"genuine" => "card_check", "old" => "card_ok"}.fetch(scene, "card_declined"))
      charge = SERVICE.charges.first
      charge = SERVICE.finish("pay_1", "paid") if scene == "genuine"
      headers, body = SERVICE.notice(charge)
      headers = SERVICE.sign(headers, body)
      case scene
      when "forged" then headers, body = {}, body.gsub("failed", "paid")
      when "altered" then body = body.gsub("failed", "paid")
      when "old"
        payment.apply(SERVICE.finish("pay_1", "refunded"))
        travel_to(NOON + 60.minutes)
      end
      before = [payment.reload.state, ito.status]
      answer = deliver("/draft/minato", headers, body)
      data[:signatures] << {checks:, scene:, before:, answer:, after: [payment.reload.state, ito.status],
                            body: JSON.parse(body), signed: headers.any?, age: headers.any? ? (Time.now.to_i - headers["webhook-timestamp"].to_i) / 60 : nil}
    end
    expect(data[:signatures].to_h { |s| [[s[:checks], s[:scene]], [s[:answer], s[:after]]] }).to eq(
      %w[none genuine] => ["HTTP 200", %w[paid confirmed]], %w[none forged] => ["HTTP 200", %w[paid confirmed]],
      %w[none altered] => ["HTTP 200", %w[paid confirmed]], %w[none old] => ["HTTP 200", %w[paid confirmed]],
      %w[signature genuine] => ["HTTP 200", %w[paid confirmed]], %w[signature forged] => ["HTTP 401", %w[failed held]],
      %w[signature altered] => ["HTTP 401", %w[failed held]], %w[signature old] => ["HTTP 200", %w[paid confirmed]],
      %w[both genuine] => ["HTTP 200", %w[paid confirmed]], %w[both forged] => ["HTTP 401", %w[failed held]],
      %w[both altered] => ["HTTP 401", %w[failed held]], %w[both old] => ["HTTP 401", %w[refunded cancelled]]
    )
    # パースしたJSONから本文を生成し直すと、同じ内容でも署名は一致しない。
    headers, = SERVICE.notice(SERVICE.charges.first)
    body = '{"type": "payment.paid", "data": {"id": "pay_1"}}'
    signature = ->(text) { SERVICE.sign(headers, text, at: 0)["webhook-signature"] }
    data[:rebuilt] = {body:, rebuilt: JSON.parse(body).to_json}
    expect(signature[body]).not_to eq(signature[data[:rebuilt][:rebuilt]])
  end

  it "通知が届く順番と回数を変える" do
    scenes = {
      "order" => [[2, :occur, "paid"], [2, :arrive, 0], [8, :occur, "refunded"], [8, :arrive, 1]],
      "twice" => [[2, :occur, "paid"], [2, :arrive, 0], [7, :arrive, 0]],
      "reversed" => [[2, :occur, "paid"], [8, :occur, "refunded"], [8, :arrive, 1], [12, :arrive, 0]],
      "late" => [[16, :mori], [20, :occur, "paid"], [20, :arrive, 0]]
    }
    scenes.keys.product(%w[draft webhooks]).each do |scene, way|
      empty
      travel_to(NOON)
      payment = pay("card_check")
      state = lambda do
        mails = way == "draft" ? ActionMailer::Base.deliveries.size : OutboundMessage.where(reservation: ito).count
        {payment: payment.reload.state, seat: ito.status, mails:, seats: Reservation.confirmed.count}
      end
      steps, notices = [{minute: 0, **state.call}], []
      scenes[scene].each do |minute, action, value|
        travel_to(NOON + minute.minutes)
        case action
        when :occur then notices << [minute, *SERVICE.notice(SERVICE.finish("pay_1", value))]
        when :mori
          event.hold!(Account.find(3), "森").confirm
          steps << {minute:, **state.call}
        when :arrive
          occurred, headers, body = notices[value]
          answer = deliver("/#{way}/minato", SERVICE.sign(headers, body), body)
          steps << {minute:, occurred:, id: headers["webhook-id"], kind: JSON.parse(body)["type"], answer:, **state.call}
        end
      end
      data[:arrivals] << {scene:, way:, steps:, events: PaymentEvent.order(:id).pluck(:provider_event_id, :kind)}
    end
    last = data[:arrivals].to_h { |a| [[a[:scene], a[:way]], a[:steps].last.values_at(:payment, :seat, :mails, :seats)] }
    expect(last).to eq(
      %w[order draft] => ["refunded", "cancelled", 1, 0], %w[order webhooks] => ["refunded", "cancelled", 1, 0],
      %w[twice draft] => ["paid", "confirmed", 2, 1], %w[twice webhooks] => ["paid", "confirmed", 1, 1],
      %w[reversed draft] => ["paid", "confirmed", 1, 1], %w[reversed webhooks] => ["refunded", "cancelled", 0, 0],
      %w[late draft] => ["paid", "confirmed", 1, 2], %w[late webhooks] => ["refund_pending", "cancelled", 0, 1]
    )
    expect(data[:arrivals].flat_map { |a| a[:steps].filter_map { |s| s[:answer] } }.uniq).to eq(["HTTP 200"])
    RefundPaymentsJob.perform_now
    expect([Payment.sole.state, SERVICE.charges.sole["status"]]).to eq(%w[refunded refunded])
  end

  it "期限を過ぎた支払いの完了と、別の人の申し込みが重なっても、定員を超えない" do
    travel_to(NOON)
    payment = pay("card_check")
    travel_to(NOON + 20.minutes)
    late = nil
    # 森さんの申し込みがコミットされる前に、伊藤さんの支払いの結果を反映し始める。
    event.with_lock do
      Reservation.create!(event_id: 7, account_id: 3, name: "森")
      late = Thread.new { Payment.find(payment.id).apply(SERVICE.finish("pay_1", "paid")) }
      sleep 0.5
      expect(late).to be_alive
    end
    late.join
    expect([payment.reload.state, ito.status, Reservation.confirmed.count]).to eq(["refund_pending", "cancelled", 1])
  end

  def rspec(file, code)
    env = {"MINATO_PORT" => MINATO.to_s, "MINATO_CODE" => code}
    out, = Open3.capture2(env, "bundle", "exec", "rspec", "payment/#{file}", "--format", "json", "--order", "defined", chdir: File.dirname(__dir__))
    JSON.parse(out[/\{"version".*\}/])["examples"].map do |e|
      {name: e["full_description"], passed: e["status"] == "passed", error: e["exception"] && reason(e["exception"])}
    end
  end

  # 期待した値と違うときは、その行だけを残す。例外のときは、種類とメッセージの1行目を残す。
  def reason(exception)
    lines = exception["message"].lines.map(&:strip)
    expected = lines.grep(/\A(expected|got)/)
    text = expected.any? ? expected.join("　") : "#{exception["class"]}: #{lines.find(&:present?)}"
    text.sub(/contract-[\h-]+/, "contract-…").sub(/'Authorization'=>'[^']*'/, "'Authorization'=>'Bearer …'")
  end

  it "決済の不整合を、照合で見つける" do
    date = Date.new(2027, 6, 20)
    %w[lost refund key down renamed added].each do |scene|
      empty(capacity: 3)
      travel_to(NOON)
      SERVICE.paid = "succeeded" if scene == "renamed"
      SERVICE.extra = {"fee" => 18} if scene == "added"
      load File.join(__dir__, "forgotten.rb") if scene == "key"
      LINE.cut = :after if scene == "key"
      SERVICE.down = scene == "down"
      begin
        pay(scene == "lost" ? "card_check" : "card_ok")
      rescue Minato::Error => error
        expect([scene, error.message]).to eq(%w[down 503])
      end
      payment = Payment.sole
      LINE.cut, SERVICE.down = nil, false
      payment.charge("card_ok") if scene == "key"
      pay("card_ok", id: 2, name: "青木 葵")
      pay("card_declined", id: 3, name: "森")
      SERVICE.finish("pay_1", "paid") if scene == "lost"
      ito.cancel_and_refund!(actor: Account.find(1)) if scene == "refund"

      travel_to(NOON + 21.hours) # 翌朝の9時
      theirs = Minato.list(date: date.iso8601)
      differences = Reconciliation.call(date).map { |our, their| their ? their["id"] : our.reference }
      row = ->(p) { {reference: p.reference, name: p.reservation.name, state: p.state, seat: p.reservation.status} }
      ours = Payment.order(:id).map(&row)
      scene == "refund" ? RefundPaymentsJob.perform_now : payment.reload.inquire
      after = {ours: row[payment.reload], theirs: Minato.find(payment.reference)&.fetch("status"), left: Reconciliation.call(date).size}
      travel_back
      load File.join(__dir__, "minato.rb") if scene == "key"
      data[:changes] << {scene:, ours:, theirs:, differences:, after:}
    end
    expect(data[:changes].map { |c| [c[:scene], c[:differences], c[:after][:ours][:state], c[:after][:left]] }).to eq(
      [["lost", ["pay_1"], "paid", 0], ["refund", ["pay_1"], "refunded", 0], ["key", ["pay_1"], "paid", 1],
       ["down", ["payment-1"], "failed", 0], ["renamed", %w[pay_1 pay_2], "unknown", 2], ["added", [], "paid", 0]]
    )
  end

  it "状況ごとに、決済サービスのテストを実行する" do
    codes = {"key" => "unavailable,forgotten", "down" => ""}
    data[:changes].each do |change|
      empty(capacity: 3)
      SERVICE.paid = "succeeded" if change[:scene] == "renamed"
      SERVICE.extra = {"fee" => 18} if change[:scene] == "added"
      code = codes.fetch(change[:scene], "unavailable")
      contract = Thread.new { rspec("contract_spec.rb", code) }
      # この2つは同じデータベースを使うので、順番に実行する。
      stub, http = rspec("checkout_spec.rb", code), rspec("webmock_spec.rb", code)
      change[:tests] = {stub:, http:, contract: contract.value}
    end
    failed = data[:changes].to_h { |c| [c[:scene], c[:tests].values.map { |t| [t.size, t.count { |e| !e[:passed] }] }] }
    expect(failed).to eq("lost" => [[2, 0], [3, 0], [6, 0]], "refund" => [[2, 0], [3, 0], [6, 0]],
                         "key" => [[2, 0], [3, 1], [6, 1]], "down" => [[2, 0], [3, 2], [6, 0]],
                         "renamed" => [[2, 0], [3, 0], [6, 1]], "added" => [[2, 0], [3, 0], [6, 0]])
  end

  after(:all) do
    travel_back
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名かシークレットが残っています" if [Socket.gethostname, API_KEY, FakeMinato::SECRET, RECORDING_ROOT].any? { text.include?(it) }
    File.write(File.join(__dir__, "records.json"), text)
  end
end
