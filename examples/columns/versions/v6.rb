# frozen_string_literal: true

class Reservation < Record
  LOANS = {"binoculars" => "双眼鏡"}.freeze

  #region v6
  self.ignored_columns += ["note"]

  def apply(form)
    self.loan_item = form[:loan_item]
  end

  def loan = LOANS[loan_item]
  #endregion
end
