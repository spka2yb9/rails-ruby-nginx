# frozen_string_literal: true

#region price
class Price < ApplicationRecord
  # その日に使う料金と税率
  def self.on(item, date)
    where(item:, starts_on: ..date).order(:starts_on).last!
  end
end
#endregion
