# ステータスを確認せずに送信する場合。
class ConfirmationJob
  def perform(id) = ReservationMailer.confirmed(Reservation.find(id)).deliver_now
end
