# frozen_string_literal: true

# 予約が確定した後の3つの処理を、3つの伝え方で実行する。最後の1つの処理だけが失敗する場合と、コミットの直後に停止する場合も試す。
module Notify
  WAYS = %w[direct after saved].freeze
  TROUBLES = %w[none error stop].freeze

  # トランザクションが終わった直後に、プロセスを強制終了する。
  class StopAfterCommit
    def start(*); end

    def finish(_, _, payload)
      return unless payload[:sql] == "COMMIT"

      Process.kill(:KILL, Process.pid)
      sleep
    end
  end

  module_function

  def load_way(way)
    load File.join(__dir__, "notify/receivers.rb")
    load File.join(__dir__, "notify/#{way}.rb")
  end

  # 伊藤さんの仮予約と、ミナト決済で受け付けられた請求だけがある。error のときは、解説員をまだ割り当てていない。
  def prepare(trouble)
    Tables.reset
    2.times { |i| GuideAssignment.create!(event_id: 15, guide_id: i + 1) } unless trouble == "error"
    ticket = Event.find(15).hold!(account(1), "伊藤")
    payment = ticket.payments.create!(amount: 500, idempotency_key: "key-1")
    Minato.charge(amount: 500, reference: payment.reference, card: "visa", key: "key-1")
  end

  def state
    db = ActiveRecord::Base.lease_connection
    done = db.select_values("SELECT receiver FROM event_deliveries WHERE done_at IS NOT NULL ORDER BY id")
    waiting = db.select_values("SELECT receiver FROM event_deliveries WHERE done_at IS NULL ORDER BY id")
    {reservation: Reservation.find(1).status, payment: db.select_value("SELECT state FROM payments"),
     receipt: db.select_value("SELECT COUNT(*) FROM receipts"), attendance: db.select_value("SELECT COUNT(*) FROM attendances"),
     mail: db.select_value("SELECT COUNT(*) FROM outbound_messages WHERE kind = 'confirmed'"), done:, waiting:}
  end

  # ミナト決済から「支払い済み」が届き、予約を確定する。
  def confirm(way, trouble)
    result = apart do
      load_way(way)
      payment = Payment.sole
      theirs = Minato.find(payment.reference)
      stop = StopAfterCommit.new if trouble == "stop"
      ActiveSupport::Notifications.subscribed(stop || ->(_) {}, "sql.active_record") { payment.apply(theirs) }
      "ok"
    rescue ZeroDivisionError => e
      "#{e.class}: #{e.message}"
    end
    result || "SIGKILL"
  end

  # 1分ごとに実行されるジョブ。結果の分からない請求を問い合わせる処理と、保存したイベントを渡す処理。
  def run_jobs(way)
    apart do
      load_way(way)
      errors = []
      Rails.error.subscribe(Class.new { define_method(:report) { |e, **| errors << "#{e.class}: #{e.message}" } }.new)
      begin
        InquirePaymentsJob.perform_now
      rescue ZeroDivisionError => e
        errors << "#{e.class}: #{e.message}"
      end
      DeliverEventsJob.perform_now if way == "saved"
      errors
    end
  end

  def run
    WAYS.product(TROUBLES).map do |way, trouble|
      prepare(trouble)
      steps = [{result: confirm(way, trouble), **state}]
      steps << {errors: run_jobs(way), **state}
      # 解説員を割り当て、原因を直してから、次の回のジョブを実行する。
      2.times { |i| GuideAssignment.find_or_create_by!(event_id: 15, guide_id: i + 1) }
      steps << {errors: run_jobs(way), **state}
      {way:, trouble:, steps:}
    end
  end

  # コミットの後に呼ぶ方法で例外が発生した予約に、原因を直してから、もう一度3つの処理を実行する。
  def repeated
    prepare("error")
    confirm("after", "error")
    2.times { |i| GuideAssignment.create!(event_id: 15, guide_id: i + 1) }
    apart do
      load_way("after")
      Reservation.find(1).share
      "ok"
    rescue ActiveRecord::RecordNotUnique => e
      e.class.name
    end
  end

  # 受け取る側を足した後に確定した予約と、足す前に確定した予約に、届いたかどうかを調べる。
  def added
    prepare("none")
    confirm("saved", "none")
    run_jobs("saved")
    apart do
      load_way("saved")
      load File.join(__dir__, "notify/added.rb")
      sent = -> { OutboundMessage.where(kind: "guide_count").order(:reservation_id).pluck(:reservation_id) }
      ticket = Event.find(15).hold!(account(2), "青木 葵")
      ticket.confirm
      DeliverEventsJob.perform_now
      before = sent.call
      #region backfill
      upcoming = Event.where(closes_at: Time.current..)
      booked = Reservation.confirmed.where(event: upcoming)
      events = DomainEvent.where(name: "reservation_confirmed", reservation: booked)
      events.find_each do |event|
        event.deliveries.find_or_create_by!(receiver: "NotifyGuides")
      end
      #endregion
      DeliverEventsJob.perform_now
      {before:, after: sent.call}
    end
  end
end
