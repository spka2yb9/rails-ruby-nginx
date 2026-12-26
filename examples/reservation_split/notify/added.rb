# frozen_string_literal: true

# 受け取る側を1つ足す。
#region added
# 解説員に、参加する人数が変わったことを知らせる
class NotifyGuides
  def self.call(reservation)
    reservation.outbound_messages.create!(kind: "guide_count")
  end
end
#endregion

class DomainEvent
  remove_const :RECEIVERS
  #region receivers
  RECEIVERS = {
    "reservation_confirmed" =>
      %w[IssueReceipt AddAttendance SendConfirmation NotifyGuides]
  }.freeze
  #endregion
end
