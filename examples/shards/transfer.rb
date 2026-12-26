# frozen_string_literal: true

#region transfer
# 予約をキャンセルし、別の団体のイベントに予約を追加する。
class Transfer
  def self.call(ticket, booking, from:, to:)
    ActiveRecord::Base.connected_to(shard: from, role: :writing) do
      Reservation.transaction do
        ticket.update!(status: "cancelled")
        ActiveRecord::Base.connected_to(shard: to, role: :writing) do
          Reservation.create!(booking)
        end
        BookingChange.create!(reservation: ticket, action: "moved")
      end
    end
  end
end
#endregion
