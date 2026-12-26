# 予約の受付処理。この記録に必要な所だけを残した。
class BookingIntake
  def self.call(event:, account:, name:, source:, car_visit: false)
    event.with_lock do
      raise Reservation::Conflict, "full" if event.reservations.count >= event.capacity

      event.reservations.create!(account:, name:, source:, car_visit:)
    end
  end
end
