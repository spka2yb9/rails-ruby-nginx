# frozen_string_literal: true

# 双眼鏡などの貸し出しを、メモごとに数える。どのメソッドも同じ形のハッシュを返す。
module LoanCounts
  #region group
  def self.group(reservations) = reservations.group(:note).count
  #endregion
  #region load
  def self.load(reservations) = reservations.map(&:note).tally
  #endregion
  #region pluck
  def self.pluck(reservations) = reservations.pluck(:note).tally
  #endregion
end
