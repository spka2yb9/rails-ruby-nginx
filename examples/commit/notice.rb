# frozen_string_literal: true

# メールを送る代わりに、宛先を記録する。down が true の間はメールサーバーに接続できない。
module Notice
  class Down < StandardError; end
  class << self
    attr_accessor :down
    attr_reader :sent

    def reset = (@sent, @down = [], false)

    def cancelled(ticket)
      raise Down, "メールサーバーに接続できません" if down
      sent << ticket.name
    end
  end
end

# UPDATEの直後に通知する予約と、コミットの後に通知する予約。
class SavingReservation < Reservation
  #region saving
  after_update :tell_cancelled, if: :just_cancelled?
  #endregion
end

class CommittedReservation < Reservation
  #region committed
  after_update_commit :tell_cancelled, if: :just_cancelled?
  #endregion
end

class Reservation
  #region tell
  def just_cancelled?
    saved_change_to_status? && status == "cancelled"
  end

  def tell_cancelled
    Notice.cancelled(self)
  end
  #endregion
end
