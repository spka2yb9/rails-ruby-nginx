# frozen_string_literal: true

# 第33章で実行する、変更履歴のバリデーションとイベントの中止処理。
class BookingChange
  #region reason
  validates :reason, presence: true, if: :cancelled_by_host?

  def cancelled_by_host?
    action == "cancelled" && actor_id != reservation.account_id
  end
  #endregion
end

class Event
  #region each
  def call_off_one_by_one!(host, reason)
    update!(called_off_at: Time.current)
    reservations.confirmed.order(:id).each do |ticket|
      ticket.cancel_by_host!(host, reason)
    end
  end
  #endregion

  #region whole
  def call_off!(host, reason)
    transaction do
      update!(called_off_at: Time.current)
      reservations.confirmed.order(:id).each do |ticket|
        ticket.cancel_by_host!(host, reason)
      end
    end
  end
  #endregion
end
