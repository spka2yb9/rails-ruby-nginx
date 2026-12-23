# frozen_string_literal: true

# 予約、在庫、承認の3つで、確認してから保存するまでの間に、もう1つの操作が入る場合を比べる。
# way は、:none 確認してから保存する、:lock 行をロックしてから確認する、:version 画面で見たバージョンと比べる
module Guards
  Refused = Class.new(StandardError)

  # 定員3人のうち2人が予約済みのイベントに、2人が申し込む。
  def self.booking(way)
    empty("booking_changes", "outbound_messages", "reservations", "events")
    event = Event.create!(id: 7, capacity: 3, organizer_id: 4, closes_at: at(8, 20, 18))
    [1, 2].each { |id| event.reservations.create!(account_id: id, name: "参加者#{id}") }
    guests = Account.find(3, 5)
    run(%w[A B].zip(guests).to_h do |who, account|
      target = Event.find(7)
      check = -> { raise Refused, "full" if target.reservations.confirmed.count >= target.capacity }
      save = -> { target.reservations.create!(account:, name: "参加者#{account.id}") }
      [who, {
        none: -> { check.call; save.call },
        lock: -> { target.with_lock { check.call; save.call } },
        version: lambda {
          check.call
          Event.transaction do
            seen = Event.where(id: 7, lock_version: target.lock_version)
            raise Refused, "changed" if seen.update_all("lock_version = lock_version + 1").zero?
            save.call
          end
        }
      }.fetch(way)]
    end).merge(left: {capacity: 3, booked: Reservation.confirmed.count})
  end

  # 5個あるヘッドライトに、1個ずつの注文が2件届く。
  def self.stock(way)
    empty("allocations", "orders", "products")
    Product.lock_optimistically = way == :version
    Product.create!(id: 2, name: "ヘッドライト", on_hand: 5)
    guests = Account.find(1, 2)
    run(%w[A B].zip(guests).to_h do |who, account|
      target = Product.find(2)
      check = -> { raise Refused, "out_of_stock" if target.sellable < 1 }
      save = lambda do
        target.update!(allocated: target.allocated + 1)
        Order.create!(account:, request_key: "k#{account.id}")
      end
      [who, {
        none: -> { target.reload; check.call; Product.transaction { save.call } },
        lock: -> { target.with_lock { check.call; save.call } },
        version: -> { target.reload; check.call; Product.transaction { save.call } }
      }.fetch(way)]
    end).merge(left: {on_hand: 5, allocated: Product.find(2).allocated, orders: Order.count})
  end

  # 課長が画面を開いてから承認するまでの間に、申請者が金額を変更する。
  def self.approval(way)
    empty("reminders", "approvals", "expense_requests")
    ExpenseRequest.lock_optimistically = way == :version
    ExpenseRequest.create!(id: 1, deputy_id: 3, amount: 12_000, due_at: at(9, 9, 18))
    page = nil
    save = ->(request) { request.approvals.create!(approver_id: 2, action: "reviewed", amount: request.amount) }
    follow([
      ["A", -> { page = ExpenseRequest.find(1) }],
      ["B", -> { ExpenseRequest.find(1).update!(amount: 48_000) }],
      ["A", lambda {
        request = ExpenseRequest.find(1)
        case way
        when :none then ExpenseRequest.transaction { request.update!(state: "reviewed"); save.call(request) }
        when :lock
          request.with_lock do
            raise Refused, request.state unless request.state == "submitted"
            request.update!(state: "reviewed")
            save.call(request)
          end
        when :version
          ExpenseRequest.transaction { request.update!(state: "reviewed", lock_version: page.lock_version); save.call(request) }
        end
      }]
    ]).merge(left: {seen: page.amount, amount: ExpenseRequest.find(1).amount, approved: Approval.pluck(:amount).first})
  end
end
