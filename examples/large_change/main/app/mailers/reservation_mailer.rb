class ReservationMailer < ApplicationMailer
  def confirmed(reservation)
    @reservation = reservation
    mail to: reservation.account.email, subject: "#{reservation.event.title}の予約が完了しました"
  end
end
