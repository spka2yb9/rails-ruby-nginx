# frozen_string_literal: true

# 7月10日の予約、通知、決済を順番に実行して16時10分の記録を作り、再実行の方法ごとの結果を比べる。
require_relative "../notices/setup"
require_relative "../payment/minato_server"
require_relative "../payment/tables"
require_relative "../outbox/outbound_message"
OutboxTable.create
PaymentTables.create
require_relative "../payment/app"
require_relative "../idempotency/delivery_service"
require_relative "../idempotency/dispatch"
require_relative "../duplicates/migrations"
require_relative "delivery"
require_relative "correction"
require_relative "repair_payments"
require_relative "inquire_payments_job"
CorrectionTable.create
# 第32章で追加したユニークインデックス。同じ会員は、1つのイベントの予約を1件しか確定できない。
ActiveRecord::Migration.suppress_messages { CombinedChange.migrate(:up) }
Reservation.reset_column_information
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

MemberApp.credentials = ActiveSupport::OrderedOptions.new.merge!(minato_api_key: SecureRandom.hex(24), minato_webhook_secret: FakeMinato::SECRET)
MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw { post "/webhooks/minato", to: "webhooks/minato#create" }
MemberApp.routes.finalize!
ActiveJob::Base.queue_adapter = :inline

API = WebServer.run(MemberApp)
MINATO, MAILS = FakeMinato.new, DatedDelivery.new
PAY_LINE, MAIL_LINE = [MINATO, MAILS].map { |service| Relay.new(WebServer.run(service)) }
Minato.port, DeliveryService.port = PAY_LINE.port, MAIL_LINE.port

def at(clock) = Time.zone.parse("2027-07-#{clock.include?(" ") ? clock : "10 #{clock}"}")
def assert(name, actual, expected) = actual == expected || abort("#{name}　#{actual.inspect} は #{expected.inspect} ではありません")
db = ActiveRecord::Base.lease_connection
WRONG_ADDRESS = [5329, 5350].freeze
NAMES = {5002 => "伊藤", 5034 => "青木 葵", 5041 => "森"}.freeze
HOST, OPERATOR, REVIEWER = 501, 502, 503
Account.insert_all!((1..503).map { |id| {id:, email: "member#{id}@example.#{WRONG_ADDRESS.include?(id + 5000) ? "invalid" : "test"}", password_digest: PASSWORD_DIGEST} })
{7 => "夜の天体観測会", 8 => "写真教室", 12 => "流星群の観測会"}.each do |id, title|
  Event.create!(id:, title:, organizer_id: HOST, capacity: 300, starts_at: at("19:00") + 33.days, closes_at: at("18:00") + 32.days)
end
db.execute("ALTER TABLE reservations AUTO_INCREMENT = 5001")

# 申し込み。会員IDは、予約番号から5000を引いた値にする。cut は、ミナト決済との接続を切る位置。
def apply(id, clock, event: 12, member: id - 5000, cut: nil)
  travel_to(at(clock)) do
    PAY_LINE.cut = cut
    payment = Checkout.call(event: Event.find(event), account: Account.find(member), name: NAMES.fetch(id, "参加者#{member}"), card: "card_ok")
    PAY_LINE.cut = nil
    assert("予約番号", payment.reservation_id, id)
  end
end
def cancel(id, clock)
  travel_to(at(clock)) { Reservation.find(id).then { |r| r.cancel_and_refund!(actor: r.account) } }
end
def dispatch(clock, cuts: {})
  travel_to(at(clock)) do
    OutboundMessage.where(state: "pending").order(:id).each do |message|
      next if cuts.any? && !cuts.key?(message.reservation_id)
      MAIL_LINE.cut = cuts[message.reservation_id]
      message.dispatch
      MAIL_LINE.cut = nil
    end
  end
end
def refund(clock) = travel_to(at(clock)) { RefundPaymentsJob.perform_now }
# 支払いが終わったことを伝える通知を、ミナト決済から送信する。
def notify(id, clock)
  travel_to(at(clock)) do
    payment = Reservation.find(id).payments.sole
    headers, body = MINATO.notice(MINATO.charges.find { |c| c["reference"] == payment.reference })
    request = Net::HTTP::Post.new("/webhooks/minato", {"Content-Type" => "application/json", "Host" => "www.example.com", **MINATO.sign(headers, body)})
    request.body = body
    assert("通知", Call.request(API, request).code, "200")
  end
end

# 12時から14時20分まで
(5001..5300).each { |id| apply(id, "12:00") }
dispatch("12:01")
21.times do |i|
  time, id = "%02d:%02d" % (12 * 60 + 20 + i * 5).divmod(60), 5011 + 13 * i
  # 13時20分の1件は、電話で頼まれた担当者がSQLでキャンセルした。返金の処理は動いていない。
  time == "13:20" ? Reservation.where(id:).update_all(status: "cancelled") : cancel(id, time)
  apply(5301 + i, time)
  refund(time)
  dispatch(time)
end

# 14時20分の誤ったSQL。変わった300件は、15時31分に予約中へ戻す。
wrong = Reservation.where(event_id: 12, status: "confirmed").ids
assert("変わる件数", wrong.size, 300)
db.update("UPDATE reservations SET status = 'cancelled' WHERE event_id = 12")
refunds = {"14:25" => true}
notices = {"14:22" => [5034], "14:24" => [5118], "14:26" => [5002, 5047], "14:27" => [5093, 5210, 5266]}
(20..27).each do |minute|
  clock = "14:#{minute}"
  dispatch(clock) unless clock == "14:27"
  50.times { |i| apply(5322 + i, clock, event: {9 => 7, 24 => 8, 39 => 8}.fetch(i, 12)) if 20 + i / 7 == minute }
  refund(clock) if refunds[clock]
  cancel(5338, clock) if clock == "14:25"
  notices.fetch(clock, []).each { |id| notify(id, clock) }
end
# 14時27分の送信は、4件続けてレスポンスを受け取れなかった。残りを送信する前に、14時28分に停止した。
dispatch("14:27", cuts: {5364 => :after, 5365 => :after, 5366 => :after, 5367 => :before})

Reservation.where(id: wrong).update_all(status: "confirmed")
[5187, 5203].each { |id| cancel(id, "15:33") }
Event.find(12).update!(capacity: 350)

# 15時50分に受付を再開した後。Sidekiqは停止したままなので、通知は送信されず、結果の問い合わせも行われない。
apply(5372, "15:50")
apply(5373, "15:51", cut: :after)
apply(5374, "15:51", cut: :after)
apply(5375, "15:53")
apply(5376, "15:54", cut: :before)
apply(5377, "15:58")
apply(5378, "16:07", member: 374)

# 16時10分の記録
SQL = File.read(File.join(__dir__, "audit.sql"))
def audit(name) = ActiveRecord::Base.lease_connection.select_all(SQL[/-- #region #{name}\n(.+?);\n-- #endregion/m, 1]).to_a
def audits = %w[messages payments pairs twice].index_with { |name| audit(name) }
data = {ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::PUMA_VERSION, mysql: db.select_value("SELECT VERSION()"), audits:}
travel_to(at("16:10"))
assert("二重の送信", MAILS.sent.group_by { |m| m["to"] }.count { |_, m| m.size > 1 }, 0)

# 予約番号ごとに、予約サービスの記録と外部サービスの記録を並べる。
SHOWN = [5364, 5367, 5373, 5374, 5376, 5002, 5187, 5034, 5167].freeze
data[:cases] = SHOWN.map do |id|
  reservation = Reservation.find(id)
  message, payment = reservation.outbound_messages.first, reservation.payments.sole
  mail = message && DeliveryService.find(key: message.key)
  charge = Minato.find(payment.reference)
  {id:, name: reservation.name, member: reservation.account_id, status: reservation.status,
   message: message&.slice(:state, :attempts, :provider_id), mail: mail && JSON.parse(mail.body)["id"],
   payment: {**payment.slice(:state, :provider_id), changed: payment.updated_at.strftime("%H:%M")}, charge: charge&.slice("id", "status"),
   events: PaymentEvent.where(reference: payment.reference).map { |e| [e.kind, e.received_at.in_time_zone.strftime("%H:%M")] }}
end
data[:delivered] = MAILS.sent.size
data[:kinds] = OutboundMessage.distinct.pluck(:kind)
data[:reconciled] = Reconciliation.call(Date.new(2027, 7, 10)).map { |our, their| [our.reservation_id, our.state, their&.fetch("status")] }

# 方法を試すたびに、データベースと外部サービスの記録を16時10分の状態に戻す。
def trial
  mails, charges, answers = MAILS.save, MINATO.charges.map(&:dup), MINATO.instance_variable_get(:@answers).dup
  result = nil
  ActiveRecord::Base.transaction(requires_new: true) do
    result = yield
    raise ActiveRecord::Rollback
  end
  result
ensure
  MAILS.load(mails)
  MINATO.instance_variable_set(:@charges, charges)
  MINATO.instance_variable_set(:@answers, answers)
end

def from_history
  OutboundMessage.where(state: "unknown").each do |message|
    found = DeliveryService.find_sent(message)
    message.update!(found ? {state: "sent", provider_id: found["id"]} : {state: "pending"})
  end
  travel 1.minute
  DispatchMessagesJob.perform_now
end
RESENDS = {
  new: -> { OutboundMessage.find_each { |m| m.settle(DeliveryService.post(m, key: SecureRandom.uuid)) } },
  same: -> { OutboundMessage.find_each { |m| m.settle(DeliveryService.post(m, key: m.key)) } },
  unfinished: -> { DispatchMessagesJob.perform_now },
  history: -> { from_history }
}.freeze
data[:resends] = RESENDS.keys.product(["10 16:10", "12 10:00"]).map do |way, time|
  travel_to(at(time)) do
    trial do
      before = MAILS.sent.size
      RESENDS[way].call
      counts = MAILS.sent.map { |m| m["to"] }.tally
      waiting = OutboundMessage.includes(reservation: :account).reject { |m| counts[m.reservation.account.email] }
      {way:, time: time.split.first.to_i, posted: MAILS.sent.size - before, twice: counts.count { |_, n| n > 1 },
       missing: waiting.count { |m| m.state != "failed" }, failed: OutboundMessage.where(state: "failed").count}
    end
  end
end
# キーの保存期間を過ぎると、届いている通知を問い合わせても見つからない。
data[:expired] = travel_to(at("12 10:00")) { trial { DeliveryService.find(key: OutboundMessage.find_by(reservation_id: 5364).key).code } }

# 予約を確定できずに例外が発生したら、例外のクラス名を返す。
def refusal
  yield
  nil
rescue Reservation::Conflict, ActiveRecord::RecordNotUnique => e
  e.class.name
end
# 17時30分にSidekiqを再開した場合の結果を、再開する前の補正ごとに比べる。
def resume
  DispatchMessagesJob.perform_now
  # 1分ごとに実行するジョブなので、例外が発生しても、次の1分後に同じ処理を行う。
  errors = Array.new(2) { refusal { InquirePaymentsJob.perform_now } }
  RefundPaymentsJob.perform_now
  DispatchMessagesJob.perform_now
  errors
end
def correct
  people = {operator: Account.find(OPERATOR), reviewer: Account.find(REVIEWER)}
  held = Reservation.find(5374)
  Correction.record!(held, "status", from: "held", to: "cancelled", reason: "同じ会員の予約5378が確定している",
                     evidence: "予約5378は confirmed、決済は paid", **people) { held.update!(status: "cancelled", held_until: nil) }
  RepairPayments.call(MISTAKEN, from: "refund_pending", to: "paid", reason: "誤ったSQLで生じた返金待ちを取り消す", **people)
  RepairPayments.call([5167], from: "paid", to: "refund_pending", reason: "13時20分に電話で依頼されたキャンセルの返金", **people)
end
RESTARTS = {
  asis: -> {},
  paid: -> { Payment.where(state: "refund_pending").update_all(state: "paid") },
  inquire: -> { refusal { Reconciliation.call(Date.new(2027, 7, 10)).each { |our, _| our.inquire } } },
  matched: -> { correct }
}.freeze
# 返金してはいけない人と、返金する必要がある人
MISTAKEN, OWED = [5002, 5047, 5093, 5210, 5266].freeze, [5167, 5187, 5203, 5338, 5374].freeze
def outcome
  refunded = Payment.where(state: "refunded").pluck(:reservation_id)
  {refunded: MISTAKEN & refunded, cancelled: Reservation.where(id: MISTAKEN, status: "cancelled").ids, owed: OWED - refunded,
   unknown: Payment.where(state: "unknown").pluck(:reservation_id), confirmed: Reservation.where(event_id: 12, status: "confirmed").count}
end
travel_to(at("17:30"))
# 支払いの結果が分からない3人に、申し込み直してもらう場合と、ミナト決済に問い合わせる場合を比べる。
def charges_of(member)
  MINATO.charges.count { |c| c["status"] == "paid" && Payment.find(c["reference"].delete_prefix("payment-")).reservation.account_id == member }
end
data[:unknowns] = [5373, 5374, 5376].map do |id|
  reservation = Reservation.find(id)
  member = reservation.account
  again = -> { Checkout.call(event: reservation.event, account: member, name: reservation.name, card: "card_ok") }
  results = {again:, inquire: -> { reservation.payments.sole.inquire }}.transform_values do |way|
    trial do
      refused = refusal(&way)
      {charges: charges_of(member.id), confirmed: member.reservations.where(status: "confirmed").count, refused:}
    end
  end
  {id:, before: charges_of(member.id), **results}
end
data[:restarts] = RESTARTS.map { |way, prepare| {way:, **trial { {stopped: prepare.call.is_a?(String), errors: resume, **outcome} }} }

# 選んだ方法を実行し、もう一度照合する。
correct
data[:again] = begin
  correct
rescue Correction::Mismatch => e
  e.message
end
data[:corrections] = Correction.order(:id).map { |c| [c.target_type, c.target_id, *c.slice(:column_name, :from_value, :to_value, :reason, :evidence).values] }
data[:same_person] = Correction.new(target: Payment.first, column_name: "state", from_value: "a", to_value: "b", reason: "c", evidence: "d",
                                    operator_id: OPERATOR, reviewer_id: OPERATOR).valid?
assert("補正した後の例外", resume, [nil, nil])
data[:after] = {audits:, reconciled: Reconciliation.call(Date.new(2027, 7, 10)).size, outcome:,
                twice: MAILS.sent.map { |m| m["to"] }.tally.count { |_, n| n > 1 }}
text = JSON.pretty_generate(data) + "\n"
abort "実行記録にホスト名かシークレットが残っています" if [Socket.gethostname, FakeMinato::SECRET, RECORDING_ROOT].any? { text.include?(it) }
File.write(File.join(__dir__, "records.json"), text)
