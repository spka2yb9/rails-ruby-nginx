# 第47章の受付処理のうち、この記録に必要な保存だけを行う。
class BookingIntake
  def self.call(event:, account:, name:, source:) = event.reservations.create!(account:, name:)
end
