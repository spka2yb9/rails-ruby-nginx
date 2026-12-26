class ReservationMailer < ApplicationMailer
  def confirmed(reservation)
    @reservation = reservation
    @event = reservation.event
    mail(to: reservation.account.email, subject: "#{@event.title}の予約を受け付けました（予約番号#{reservation.id}）")
  end

  #region reminder
  def reminder(reservation)
    @reservation = reservation
    @event = reservation.event
    date = I18n.l(@event.starts_at, format: :mail)
    mail(to: reservation.account.email, subject: "#{date}　#{@event.title}のご案内")
  end
  #endregion
end
