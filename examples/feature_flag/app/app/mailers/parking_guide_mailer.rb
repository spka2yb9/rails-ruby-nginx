class ParkingGuideMailer < ActionMailer::Base
  def guide(reservation)
    mail(from: "events@example.com", to: reservation.account.email,
         subject: "駐車場のご案内（#{reservation.event.title}）", body: "駐車場の地図")
  end
end
