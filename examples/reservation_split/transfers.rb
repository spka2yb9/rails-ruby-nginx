# frozen_string_literal: true

# 太陽の観察会（イベントID 11、無料、満席）から、夜の天体観測会（イベントID 7、資料代500円、残り1席）への振り替え。
module Transfers
  WAYS = %w[early late saved].freeze
  TROUBLES = %w[none declined stop lost].freeze

  module_function

  def load_way(way) = load(File.join(__dir__, "transfers/#{way}.rb"))

  # 森さん（会員ID 3）の予約番号1は、太陽の観察会の10席のうちの1席。天体観測会は3席のうち2席が埋まっている。
  def prepare
    Tables.reset
    Event.create!(id: 11, capacity: 10, organizer_id: 4, closes_at: at(8, 21, 18))
    Event.create!(id: 7, capacity: 3, organizer_id: 4, closes_at: at(8, 20, 18))
    Reservation.create!(id: 1, event_id: 11, account_id: 3, name: NAMES[3])
    # 太陽の観察会の残りの9席と、天体観測会の2席
    others = (1..10).without(3).map { |id| {event_id: 11, account_id: id, name: NAMES[id], status: "confirmed"} }
    Reservation.insert_all!(others + [301, 302].map { |id| {event_id: 7, account_id: id, name: NAMES[id], status: "confirmed"} })
  end

  def transfer(way, card)
    result = apart do
      load_way(way)
      # 請求を受け付けた直後に停止する。先にキャンセルした席は、請求している間に別の人が申し込む。
      if card == "stop"
        Minato.accepted = lambda do
          Process.kill(:KILL, Process.pid)
          sleep
        end
      else
        Minato.accepted = -> { book(303) if Event.find(11).seats_left.positive? }
      end
      (way == "saved" ? Transfer : TransferBooking).call(from: Reservation.find(1), event: Event.find(7), card:)
      "ok"
    rescue Reservation::Conflict => e
      "#{e.class}: #{e.message}"
    end
    result || "SIGKILL"
  end

  def book(id, event = 11)
    BookingIntake.call(event: Event.find(event), account: account(id), name: NAMES[id], source: "web")
  end

  def run_jobs(way)
    apart do
      load_way(way)
      InquirePaymentsJob.perform_now
      FinishTransfersJob.perform_now if way == "saved"
      RefundPaymentsJob.perform_now
      nil
    end
  end

  # 森さんの2つの予約と、請求、振り替えの行の状態。
  def state
    db = ActiveRecord::Base.lease_connection
    ticket = Reservation.find_by(event_id: 7, account_id: 3)
    {from: Reservation.find(1).status, to: ticket&.status, payment: ticket && Payment.find_by(reservation: ticket)&.state,
     charged: Minato.all.last&.fetch("status"), step: db.select_value("SELECT step FROM transfers"),
     mail: OutboundMessage.where(reservation_id: [1, ticket&.id]).order(:id).pluck(:kind)}
  end

  def run
    WAYS.product(TROUBLES).map do |way, trouble|
      travel_to at(7, 23, 10)
      prepare
      card = {"none" => "visa", "declined" => "declined"}.fetch(trouble, "stop")
      steps = [{result: transfer(way, card), **state}]
      if trouble == "lost"
        # 仮予約の15分の期限が過ぎ、天体観測会の最後の1席に別の人が申し込んだ後に、アプリが復旧した。
        travel_to at(7, 23, 10, 20)
        book(304, 7)
      else
        travel_to at(7, 23, 10, 5)
      end
      run_jobs(way)
      steps << state
      {way:, trouble:, steps:}
    end
  ensure
    travel_back
  end
end
