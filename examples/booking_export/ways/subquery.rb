module Host; end
class Host::BookingCsvsController < ApplicationController
  def show
    events = @account.hosted_events.in_fiscal_year(2026)
    reservations = Reservation.where(event: events).includes(:event)
    csv = BookingCsv.head
    reservations.find_each { |reservation| csv << BookingCsv.line(reservation) }
    send_data csv, filename: "reservations.csv"
  end
end
