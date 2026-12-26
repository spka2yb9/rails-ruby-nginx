# frozen_string_literal: true

# 席、領収書の宛名、班、来場時刻を、Reservation の1行に保存する。
#region model
class Reservation
  has_many :payments
  validates :receipt_name, presence: true, if: :paid?

  def paid? = payments.exists?(state: "paid")

  def arrive!
    update!(arrived_at: Time.current)
  end
end
#endregion

module Desk
  module_function

  def receipt = Reservation.find(1)
  def rename(receipt, name) = receipt.update!(receipt_name: name)
  def receipt_name = receipt.receipt_name
  def attendance = Reservation.find(1)
  def book(event, account, name) = BookingIntake.call(event:, account:, name:, source: "web")
end
