# frozen_string_literal: true

# 振り替えの進み具合を1行に保存し、途中で停止しても、続きを進めるか取り消すかを決められるようにする。
class Transfer < ApplicationRecord
  belongs_to :from, class_name: "Reservation"
  belongs_to :payment

  #region call
  def self.call(from:, event:, card:)
    raise Reservation::Closed unless from.event.open_for_changes?

    transfer = transaction do
      ticket = event.hold!(from.account, from.name)
      payment = ticket.payments.create!(amount: 500,
                                        idempotency_key: SecureRandom.uuid)
      create!(from:, payment:, step: "charging")
    end
    transfer.payment.charge(card)
    transfer.finish
  end
  #endregion

  #region finish
  # 請求の結果から、続きを進めるか取り消すかを決める。何度呼び出してもよい。
  def finish
    with_lock do
      next unless step == "charging"

      case payment.reload.state
      when "paid" then complete
      when "failed", "refund_pending", "refunded" then undo
      end
    end
  end

  private

  def complete
    from.payments.where(state: "paid").update_all(state: "refund_pending")
    from.update!(status: "cancelled")
    from.changes_log.create!(action: "cancelled", actor: from.account)
    payment.reservation.outbound_messages.create!(kind: "transferred")
    update!(step: "done")
  end

  def undo
    payment.reservation.update!(status: "cancelled", held_until: nil)
    update!(step: "undone")
  end
  #endregion
end

#region job
class FinishTransfersJob < ApplicationJob
  def perform
    Transfer.where(step: "charging").find_each do |transfer|
      Rails.error.handle { transfer.finish }
    end
  end
end
#endregion
