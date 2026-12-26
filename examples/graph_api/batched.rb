# frozen_string_literal: true

class Types::Event
  #region batched
  def reservations
    dataload_association(:reservations, scope: ::Reservation.confirmed.order(:id))
  end
  #endregion
end
