# frozen_string_literal: true

module LoanItemBackfill
  #region words
  WORDS = ["双眼鏡", "双眼鏡をお願いします"].freeze
  #endregion

  module_function

  def all_at_once
    #region once
    Reservation.where(loan_item: nil, note: WORDS)
               .update_all(loan_item: "binoculars")
    #endregion
  end

  #region batches
  def run(batch: 1_000, pause: 0.1)
    rows = Reservation.where(loan_item: nil, note: WORDS)
    rows.in_batches(of: batch) do |group|
      group.update_all(loan_item: "binoculars")
      sleep pause
    end
  end
  #endregion

  def read_then_write(ids)
    #region read
    rows = Reservation.where(id: ids).to_a
    rows.each do |row|
      next unless WORDS.include?(row.note)
      row.update_columns(loan_item: "binoculars")
    end
    #endregion
  end
end
