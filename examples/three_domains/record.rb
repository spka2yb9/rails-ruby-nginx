# frozen_string_literal: true

require_relative "setup"
Dir[File.join(__dir__, "models/*.rb")].sort.each { |f| require f }
%w[product order expense_request].each { |name| require_relative "like_booking/#{name}" }
require_relative "guards"
require "open3"

BookingApp.accounts(5)

# 画面に表示する理由。例外は、クラス名か理由コードに置き換える。
def outcome
  yield
rescue Order::Conflict, ExpenseRequest::Conflict, Guards::Refused => e
  e.message
rescue ActiveRecord::ActiveRecordError => e
  e.class.name
end

class Steps < Turns
  def initialize = super(pause: 0.24)

  # 重ならない操作を、1つずつ順番に実行する。
  def follow(steps)
    @gate.default_proc = ->(gate, who) { gate[who] = Queue.new.tap { |q| 200.times { q << true } } }
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") do
      steps.each { |who, job| Thread.current[:turn] = who; job.call }
    end
    Thread.current[:turn] = nil
    beats
  end
end
def run(jobs)
  said = {}
  wrapped = jobs.to_h do |who, job|
    [who, -> { ActiveRecord::Base.lease_connection.connect!; said[who] = outcome { job.call && "ok" } }]
  end
  {beats: Steps.new.run(wrapped)[:beats], said: %w[A B].map { |who| said[who] }}
end
def follow(steps)
  said = []
  beats = Steps.new.follow(steps.map { |who, job| [who, -> { said << outcome { job.call && "ok" } }] })
  {beats:, said:}
end

# 途中で例外が発生したら、記録を保存せずに終了する。
def part(&) = apart(&) || abort("記録の途中で例外が発生しました")
def load_way(way) = %w[product order expense_request].each { |name| load File.join(__dir__, "#{way}/#{name}.rb") }
data = {**BookingApp::VERSIONS, stock: [], approval: [], guards: [], patches: {}, checks: {}}

# 商品在庫の引き当て。商品ID 1は星座早見盤、2はヘッドライト。
# other は、ほかの会員が同じ冪等キーを送信した場合。画面には表示せず、単体テストで確認する。
STOCK = {
  last: {on_hand: [1, 5], orders: [[1, {1 => 1}, "k1"], [2, {1 => 1}, "k2"]]},
  cross: {on_hand: [5, 5], orders: [[1, {1 => 1, 2 => 1}, "k1"], [2, {2 => 1, 1 => 1}, "k2"]]},
  again: {on_hand: [5, 5], orders: [[1, {2 => 1}, "k1"], [1, {2 => 1}, "k2"]], days: true},
  twice: {on_hand: [5, 5], orders: [[1, {2 => 1}, "k1"], [1, {2 => 1}, "k1"]]},
  other: {on_hand: [5, 5], orders: [[1, {2 => 1}, "k1"], [2, {2 => 1}, "k1"]]},
  count: {on_hand: [5, 3], counted: 2}
}.freeze
def place(way, account, items, key) = Order.place!(account:, items:, **(way == "adapted" ? {key:} : {}))
def stock(way, scene, on_hand:, orders: [], days: false, counted: nil)
  empty("allocations", "orders", "products")
  Product.lock_optimistically = false
  %w[星座早見盤 ヘッドライト].zip(on_hand).each { |name, count| Product.create!(name:, on_hand: count) }
  jobs = orders.map { |id, items, key| [Account.find(id), items, key] }.map { |args| -> { place(way, *args) } }
  got = if counted
    [1, 2, 3].each { |id| place(way, Account.find(id), {2 => 1}, "k#{id}") }
    light = Product.find(2)
    follow([["A", -> { light.count!(counted); true }]])
  else
    days ? follow(%w[A B].zip(jobs)) : run(%w[A B].zip(jobs).to_h)
  end
  {way:, scene:, **got,
   products: Product.order(:id).map { |p| {name: p.name, on_hand: p.on_hand, allocated: p.allocated} },
   orders: Order.order(:id).map { |o| {id: o.id, account: o.account_id, items: o.allocations.order(:id).map { |a| [a.product.name, a.quantity, a.state] }} }}
end

# 社内の経費申請。会員ID 2は課長、3は代理承認者。画面を開いたときの申請を page に残す。
def request = ExpenseRequest.find(1)
def approval(way, scene)
  empty("reminders", "approvals", "expense_requests")
  adapted = way == "adapted"
  # 予約サービスと同じ方法では、画面で見たバージョンを使わない。
  ExpenseRequest.lock_optimistically = adapted
  page, steps = nil, []
  step = lambda do |time, who, act, &job|
    travel_to(time)
    said = outcome { job.call && "ok" }
    steps << {at: time.strftime("%F %H:%M"), who:, act:, said:, state: request.state, amount: request.amount, version: request.lock_version}
  end
  open = -> { page = request }
  decide = ->(id, action) { request.decide!(approver: Account.find(id), action:, **(adapted ? {seen: page.lock_version} : {})) }
  change = -> { r = request; r.change_amount!(48_000, **(adapted ? {seen: r.lock_version} : {})) }
  pay = -> { r = request; r.with_lock { raise ExpenseRequest::Conflict, r.state unless r.state == "reviewed"; r.update!(state: "paid") } }
  step.call(at(9, 6, 9), "applicant", "submit") { ExpenseRequest.create!(deputy_id: 3, amount: 12_000, due_at: at(9, 9, 18)) }
  case scene
  when :race
    step.call(at(9, 6, 10), "manager", "open", &open)
    travel_to(at(9, 6, 10, 10))
    jobs = [[2, "reviewed"], [3, "returned"]].map { |id, action| [Account.find(id), action, request] }.map do |approver, action, target|
      -> { target.decide!(approver:, action:, **(adapted ? {seen: page.lock_version} : {})) }
    end
    got = run(%w[A B].zip(jobs).to_h)
    %w[manager deputy].zip(%w[review return], got[:said]).each do |who, act, said|
      steps << {at: "2027-09-06 10:10", who:, act:, said:, state: request.state, amount: request.amount, version: request.lock_version}
    end
  when :edited
    step.call(at(9, 6, 10), "manager", "open", &open)
    step.call(at(9, 6, 10, 5), "applicant", "change", &change)
    step.call(at(9, 6, 10, 10), "manager", "review") { decide.call(2, "reviewed") }
  when :later
    step.call(at(9, 6, 10), "manager", "open", &open)
    step.call(at(9, 6, 10, 10), "manager", "review") { decide.call(2, "reviewed") }
    step.call(at(9, 6, 11), "applicant", "change", &change)
  when :overdue
    step.call(at(9, 9, 18, 1), "job", "overdue") { ExpenseRequest.handle_overdue!; true }
    # 定期的に実行する処理なので、返事がある前にもう1回実行し、連絡が増えないことを確認する。
    travel_to(at(9, 10, 8))
    ExpenseRequest.handle_overdue!
    if adapted
      step.call(at(9, 10, 9), "deputy", "open", &open)
      step.call(at(9, 10, 9, 5), "deputy", "review") { decide.call(3, "reviewed") }
    end
  end
  step.call(scene == :overdue ? at(9, 10, 15) : at(9, 6, 15), "accounting", "pay", &pay)
  {way:, scene:, steps:, seen: page&.amount,
   approvals: Approval.order(:id).map { |a| {approver: a.approver_id, action: a.action, amount: a.amount} },
   reminders: adapted ? Reminder.pluck(:account_id) : []}
ensure
  travel_back
end

# 同じ業務の2つの書き方を、別のプロセスで読み込む。予約サービスと同じ方法では、同じ商品を1人1件に限る。
ActiveRecord::Base.lease_connection.add_index(:allocations, [:product_id, :account_id], unique: true)
%w[like_booking adapted].each do |way|
  if way == "adapted"
    require_relative "adapted/migration"
    UseRequestKeyForOrders.new.migrate(:up)
  end
  STOCK.each { |scene, plan| data[:stock] << part { load_way(way); stock(way, scene, **plan) } }
  %i[race edited later overdue].each { |scene| data[:approval] << part { load_way(way); approval(way, scene) } }
end
# 期限切れの処理が同時に2つ動いた場合。画面には表示せず、連絡が1件だけになることを単体テストで確認する。
data[:overlap] = part do
  load_way("adapted")
  empty("reminders", "approvals", "expense_requests")
  travel_to(at(9, 9, 18, 1))
  ExpenseRequest.create!(deputy_id: 3, amount: 12_000, due_at: at(9, 9, 18))
  got = run(%w[A B].to_h { |who| [who, -> { ExpenseRequest.handle_overdue!; true }] })
  {said: got[:said], reminders: Reminder.pluck(:account_id)}
end

%i[booking stock approval].product(%i[none lock version]).each do |domain, way|
  data[:guards] << {domain:, way:, **part { Guards.public_send(domain, way) }}
end

%w[order product expense_request].each do |name|
  out, = Open3.capture2("diff", "-U6", "like_booking/#{name}.rb", "adapted/#{name}.rb", chdir: __dir__)
  data[:patches][name] = "--- a/app/models/#{name}.rb\n+++ b/app/models/#{name}.rb\n#{out.lines.drop(2).join}"
end

# 自分のアプリの確認で使うSQLを、問題のある行を入れたデータベースで実行する。
empty("booking_changes", "outbound_messages", "reservations", "events")
empty("allocations", "orders", "products", "reminders", "approvals", "expense_requests")
[["星座早見盤", 5, 2, 2], ["ヘッドライト", 5, 1, 2], ["方位磁石", 2, 3, 3]].each do |name, on_hand, allocated, ordered|
  product = Product.create!(name:, on_hand:, allocated:)
  Account.order(:id).first(ordered).each { |account| Order.create!(account:, request_key: name).allocations.create!(product:, quantity: 1) }
end
# 申請ID 1は画面を開いた後の変更、2は承認された後の変更、3は期限切れ、4は問題のない申請。
ExpenseRequest.lock_optimistically = false
edited, later, _, fine = Array.new(4) { ExpenseRequest.create!(deputy_id: 3, amount: 12_000, due_at: at(9, 9, 18)) }
manager = Account.find(2)
edited.change_amount!(48_000)
[edited, later, fine].each { |r| r.decide!(approver: manager, action: "reviewed") }
later.change_amount!(48_000)
travel_to(at(9, 9, 18, 1)) { ExpenseRequest.handle_overdue! }
ExpenseRequest.update_all(state: "paid")
travel_to(at(8, 18, 9)) do
  [[7, 3, 4], [8, 6, 2]].each do |id, capacity, booked|
    event = Event.create!(id:, capacity:, organizer_id: 4, closes_at: at(9, 4, 18))
    Account.order(:id).first(booked).each { |a| event.reservations.create!(account: a, name: "参加者#{a.id}").outbound_messages.create!(kind: "confirmed", state: "sent") }
  end
  Event.find(8).reservations.create!(account_id: 5, name: "参加者5", status: "held", held_until: at(8, 17, 12, 15))
end
travel_to(at(8, 16, 18)) { Reservation.find(4).outbound_messages.first.update!(state: "pending", created_at: Time.current) }
db = ActiveRecord::Base.lease_connection
db.execute("SET TIMESTAMP = #{at(8, 18, 9).to_i}")
File.read(File.join(__dir__, "checks.sql")).split(/^-- /).drop(1).each do |part|
  title, sql = part.split("\n", 2)
  name, = title.split(" ", 2)
  result = db.exec_query(sql.strip.delete_suffix(";"))
  data[:checks][name] = {sql: sql.strip, columns: result.columns, rows: result.rows.map { |r| r.map { |v| v.is_a?(Time) ? v.utc.strftime("%F %T") : v.to_s } }}
end
command = %q{grep -rnE 'with_lock|reservations\.create|update!\(' app}
out, = Open3.capture2("bash", "-c", command, chdir: File.join(__dir__, "../booking_app"))
data[:checks]["race"] = {command:, output: out.lines(chomp: true).group_by { |l| l[/\A[^:]+/] }.sort.flat_map(&:last)}
# 本文に載せるテストは、変更案のコードで成功し、行ロックを外すと失敗する。
# 2つの処理が1本のコネクションを使う設定では処理が重ならないので、行ロックを外しても成功する。
db.disable_referential_integrity { empty(*db.tables) }
config = ActiveRecord::Base.connection_db_config.configuration_hash
kept, removed, shared, single = [{lock: true}, {}, {shared: true}, {limit: 1}].map do |set|
  part do
    load_way("adapted")
    Product.lock_optimistically = false
    Product.define_singleton_method(:lock) { self } unless set[:lock]
    RSpec.configure { |c| c.on_example_group_definition { |group| group.use_transactional_tests = true } } if set[:shared]
    ActiveRecord::Base.establish_connection(config.merge(max_connections: set.fetch(:limit, 3)))
    out = StringIO.new
    RSpec::Core::Runner.run(["-I", __dir__, File.join(__dir__, "overlap_spec.rb")], out, out)
    out.string
  end
end
passed = [kept, shared, single].all? { |out| out.include?("1 example, 0 failures") }
abort("overlap_spec.rb の結果が、本文の説明と違います\n#{[kept, removed, shared, single].join("\n")}") unless passed && removed.match?(/expected: 2\s+got: 1$/)
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts "在庫の引き当て、経費申請の承認、3つの業務の比較、確認のSQLを記録しました"
