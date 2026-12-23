# frozen_string_literal: true

class Reservation
  #region cancel
  def cancel_by_host!(host, reason)
    update!(status: "cancelled")
    changes_log.create!(action: "cancelled", actor: host, reason: reason)
  end
  #endregion
end
