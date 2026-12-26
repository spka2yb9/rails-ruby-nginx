module Host; end
class Host::BookingCsvsController < ApplicationController
  def show
    event_ids = @account.hosted_events.in_fiscal_year(2026).ids
    reservations = Reservation.where(event_id: event_ids).includes(:event)
    csv = BookingCsv.head
    #region line
    reservations.find_each { |reservation| csv << BookingCsv.line(reservation) }
    #endregion
    send_data csv, filename: "reservations.csv"
  end
end
