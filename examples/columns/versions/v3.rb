# frozen_string_literal: true

class Reservation < Record
  #region v3
  def apply(form)
    self.note = form[:note]
  end

  def loan = note
  #endregion
end
