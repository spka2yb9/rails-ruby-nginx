class ReservationsController < ApplicationController
  before_action { @event = Event.find(params[:event_id]) }

  def new
    @reservation = @event.reservations.new
  end

  def show
    @reservation = @event.reservations.find(params[:id])
  end

  #region create
  def create
    form = params.expect(reservation: %i[name car_visit])
    @reservation = @event.reservations.new(form)
    if @reservation.car_visit? && !feature?(:car_visit)
      flash.now[:alert] = "駐車場の案内は受け付けを停止しました。" \
                          "案内なしで申し込む場合は、もう一度送信してください。"
      return render :new, status: :unprocessable_content
    end

    ticket = BookingIntake.call(event: @event, account: current_account,
                                name: @reservation.name, source: "web",
                                car_visit: @reservation.car_visit)
    ParkingGuideJob.perform_later(ticket) if ticket.car_visit?
    redirect_to [@event, ticket]
  end
  #endregion
end
