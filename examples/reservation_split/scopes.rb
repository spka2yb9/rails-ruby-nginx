# frozen_string_literal: true

require_relative "../turns"

# 1つのトランザクションとロックで変更する範囲を3通りに変え、同じ3つの操作を試す。
module Scopes
  WAYS = %w[one seats each].freeze
  OPERATIONS = %w[arrive overlap last_seat].freeze

  module_function

  # 9席が埋まり、残りは1席。伊藤さん（予約番号1）は支払い済みで、領収書の宛名は name。
  def prepare(way, name)
    Tables.reset
    (1..9).each { |id| Reservation.insert({id:, event_id: 15, account_id: id, name: NAMES[id], status: "confirmed"}) }
    Payment.create!(reservation_id: 1, amount: 500, state: "paid", idempotency_key: "key-1")
    if way == "one"
      Reservation.where(id: 1).update_all(team: 1, receipt_name: name)
    else
      Receipt.insert({reservation_id: 1, amount: 500, name:})
      Attendance.insert({reservation_id: 1, team: 1})
    end
  end

  def outcome
    yield
    "ok"
  rescue ActiveRecord::RecordInvalid => e
    "#{e.class}: #{e.message}"
  rescue ActiveRecord::StaleObjectError, Reservation::Conflict => e
    e.class.name
  end

  # 当日の受付で、伊藤さんの来場を記録する。宛名はまだ入力されていない。
  def arrive = {desk: outcome { Desk.attendance.arrive! }}

  # 会計担当が宛名の編集画面を開いている間に、解説員が班を変更する。
  def overlap
    receipt = Desk.receipt
    {guide: outcome { Desk.attendance.update!(team: 2) }, accountant: outcome { Desk.rename(receipt, "伊藤商店") }}
  end

  # 最後の1席に、2人が同時に申し込む。
  def last_seat
    event, guests = Event.find(15), [10, 11].map { |id| account(id) }
    jobs = guests.to_h { |guest| [guest.id.to_s, -> { Desk.book(Event.find(event.id), guest, NAMES[guest.id]) }] }
    got = Turns.new.run(jobs)
    {first: got[:results][0], second: got[:results][1]}
  end

  def state
    {seats: Event.find(15).reservations.holding_seat.count, receipt_name: Desk.receipt_name,
     team: Desk.attendance.team, arrived: Desk.attendance.arrived_at&.strftime("%-H:%M")}
  end

  # モデルを分けずに、宛名の決まりを確認する場面だけを限った場合。
  def limited
    apart do
      load File.join(__dir__, "scopes/limited.rb")
      prepare("one", nil)
      {arrive: outcome { Reservation.find(1).arrive! }, receipt: outcome { Reservation.find(1).save!(context: :receipt) }}
    end
  end

  # 領収書の belongs_to に touch: true を付け、宛名を変えたときに、予約の編集画面を開いていた人が保存できるかを試す。
  def touched
    apart do
      load File.join(__dir__, "scopes/seats.rb")
      prepare("seats", "伊藤")
      Receipt.belongs_to :reservation, touch: true
      open_form = Reservation.find(1)
      Desk.rename(Desk.receipt, "伊藤商店")
      {before: open_form.lock_version, after: Reservation.find(1).lock_version, save: outcome { open_form.update!(name: "いとう") }}
    end
  end

  def run
    WAYS.product(OPERATIONS).map do |way, operation|
      apart do
        load File.join(__dir__, "scopes/#{way}.rb")
        prepare(way, ("伊藤" if operation == "overlap"))
        travel_to(at(7, 31, 18, 40)) if operation == "arrive"
        {way:, operation:, results: public_send(operation), **state}
      end
    end
  end
end
