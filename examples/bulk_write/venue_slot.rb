class VenueSlot < ActiveRecord::Base
  validates :state, inclusion: { in: %w[open closed] }
end

module SlotImport
  #region write
  def self.write(rows)
    rows.each_slice(1000) { |slice| VenueSlot.upsert_all(slice, update_only: [:state]) }
  end
  #endregion
end
