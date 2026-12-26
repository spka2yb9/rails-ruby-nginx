module Host; end
class Host::BookingCsvsController < ApplicationController
  #region action
  def show
    event_ids = @account.hosted_events.in_fiscal_year(2026).ids
    reservations = Reservation.where(event_id: event_ids).includes(:event)
    csv = BookingCsv.head
    reservations.each { |reservation| csv << BookingCsv.line(reservation) }
    send_data csv, filename: "reservations.csv"
  end
  #endregion
end
