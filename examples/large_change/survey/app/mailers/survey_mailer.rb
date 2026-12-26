class SurveyMailer < ApplicationMailer
  def invite(reservation)
    @reservation = reservation
    mail to: reservation.account.email, subject: "#{reservation.event.title}のアンケートのお願い"
  end
end
