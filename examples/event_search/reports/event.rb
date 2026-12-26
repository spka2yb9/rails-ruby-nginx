# frozen_string_literal: true

class Event
  #region has_one
  has_one :latest_reservation, -> { order(created_at: :desc, id: :desc) },
          class_name: "Reservation"
  #endregion
end
