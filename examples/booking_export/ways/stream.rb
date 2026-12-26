module Host; end
class Host::BookingCsvsController < ApplicationController
  #region action
  include ActionController::Live

  def show
    event_ids = @account.hosted_events.in_fiscal_year(2026).ids
    reservations = Reservation.where(event_id: event_ids).includes(:event)
    send_stream(filename: "reservations.csv") do |stream|
      stream.write BookingCsv.head
      reservations.find_each do |reservation|
        stream.write BookingCsv.line(reservation)
      end
    end
  end
  #endregion
end
