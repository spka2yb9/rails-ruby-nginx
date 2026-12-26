# frozen_string_literal: true

# Reservation には席だけを残し、領収書と来場の記録を別のモデルに分ける。
#region model
class Receipt < ApplicationRecord
  belongs_to :reservation
  validates :name, presence: true
end

class Attendance < ApplicationRecord
  belongs_to :reservation

  def arrive!
    update!(arrived_at: Time.current)
  end
end
#endregion

module Desk
  module_function

  def receipt = Receipt.find_by!(reservation_id: 1)
  def rename(receipt, name) = receipt.update!(name:)
  def receipt_name = receipt.name
  def attendance = Attendance.find_by!(reservation_id: 1)
  def book(event, account, name) = BookingIntake.call(event:, account:, name:, source: "web")
end
