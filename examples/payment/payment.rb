# frozen_string_literal: true

#region charge
class Payment < ApplicationRecord
  belongs_to :reservation
  def reference = "payment-#{id}"

  def charge(card, key: idempotency_key)
    apply(Minato.charge(amount:, reference:, card:, key:))
  rescue Net::ReadTimeout, EOFError
    Payment.where(id:, state: "processing").update_all(state: "unknown")
    reload
  end
end
#endregion

#region apply
class Payment
  # ミナト決済の最新のステータスを、決済と予約に反映する。何度呼び出しても結果は同じになる。
  def apply(theirs)
    # 空席を正しく数えるため、トランザクションを始める前に読み込む。
    ticket = Reservation.includes(:event).find(reservation_id)
    with_lock do
      next if state == "refunded"

      self.provider_id = theirs["id"]
      case theirs["status"]
      when "processing" then nil
      when "paid"
        self.state = ticket.confirm ? "paid" : "refund_pending"
      when "failed" then self.state = "failed"
      when "refunded"
        self.state = "refunded"
        ticket.update!(status: "cancelled", held_until: nil)
      else self.state = "unknown"
      end
      save!
    end
  end
end
#endregion

#region inquire
class Payment
  def inquire
    theirs = Minato.find(reference)
    return apply(theirs) if theirs

    update!(state: "failed") if created_at < 15.minutes.ago
  end
end
#endregion

#region cancel
class Reservation
  def cancel_and_refund!(actor:)
    transaction do
      payments.where(state: "paid").update_all(state: "refund_pending")
      change!(actor:, action: "cancelled")
    end
  end
end
#endregion

class ApplicationJob < ActiveJob::Base
end unless defined?(ApplicationJob)

#region refund
class RefundPaymentsJob < ApplicationJob
  def perform
    Payment.where(state: "refund_pending").find_each do |payment|
      key = "refund-#{payment.id}"
      payment.apply(Minato.refund(payment.provider_id, key:))
    rescue Net::ReadTimeout, EOFError, Minato::Error => error
      # refund_pending のまま残し、次の実行で同じキーを使ってリトライする
      id = payment.reservation_id
      Rails.logger.error("予約番号#{id}の返金を確認できません #{error.message}")
    end
  end
end
#endregion

#region reconcile
class Reconciliation
  # 2つのサービスの記録が一致しない組だけを返す。
  def self.call(date)
    theirs = Minato.list(date: date.iso8601)
    ours = Payment.where(created_at: date.all_day).index_by(&:reference)
    pairs = theirs.map { |their| [ours[their["reference"]], their] }
    alone = ours.except(*theirs.pluck("reference")).values
    pairs += alone.map { |our| [our, nil] }
    pairs.reject { |our, their| same?(our, their) }
  end

  def self.same?(our, their)
    return our.state == "failed" unless their

    our&.provider_id == their["id"] && our.state == their["status"]
  end
end
#endregion
