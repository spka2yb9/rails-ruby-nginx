# 満席で予約できなかったのに、次の行に進んでエンキューする場合。
class QueuedConfirmationsController
  def create
    reservation = begin
      BookingIntake.call(event: Event.find(7), account:, name: params[:name], source: "web")
    rescue Reservation::Conflict
      nil
    end
    ConfirmationJob.perform_later(reservation&.id)
    redirect_to "/reservations/#{reservation&.id}", status: :see_other
  end
end
