# frozen_string_literal: true

module Repair
  #region repair
  # 照合で決めた予約番号だけを、キャンセル済みから予約中に戻す。
  def self.call(ids:, expected:, operator:)
    Reservation.transaction do
      targets = Reservation.lock.where(id: ids, event_id: 12, status: "cancelled").to_a
      raise "#{expected}件のはずが、#{targets.size}件でした" unless targets.size == expected

      targets.each do |reservation|
        reservation.update!(status: "confirmed")
        reservation.changes_log.create!(actor: operator, action: "corrected")
      end
    end
  end
  #endregion
end
