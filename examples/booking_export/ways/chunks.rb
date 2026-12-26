module Host; end
class Host::BookingCsvsController < ApplicationController
  include ActionController::Live

  def show
    event_ids = @account.hosted_events.in_fiscal_year(2026).ids
    reservations = Reservation.where(event_id: event_ids).includes(:event)
    send_stream(filename: "reservations.csv") do |stream|
      stream.write BookingCsv.head
      #region lines
      reservations.find_in_batches do |rows|
        stream.write rows.map { |reservation| BookingCsv.line(reservation) }.join
      end
      #endregion
    end
  end
end
