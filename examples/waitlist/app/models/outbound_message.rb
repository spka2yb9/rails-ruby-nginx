class OutboundMessage < ApplicationRecord
  belongs_to :reservation, optional: true
  belongs_to :waitlist_entry, optional: true

  #region due
  def due?
    wait = WAITS[attempts]
    wait && updated_at <= wait.ago && useful_until.future?
  end

  # 予約確認はイベントの開始まで、席の案内は返事の期限まで送信する。
  def useful_until
    waitlist_entry ? waitlist_entry.offered_until : reservation.event.starts_at
  end
  #endregion

  def mail
    return WaitlistMailer.offered(waitlist_entry) if waitlist_entry
    ReservationMailer.confirmed(reservation)
  end
end
