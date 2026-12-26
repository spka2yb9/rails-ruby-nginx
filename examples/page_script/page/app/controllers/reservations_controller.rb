class ReservationsController < ApplicationController
  #region create
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: current_account,
                                name: params.expect(:name), source: "web")
    respond_to do |format|
      format.json { render json: {id: ticket.id}, status: :created }
      format.html do
        redirect_to event, notice: "予約番号#{ticket.id}で受け付けました",
                           status: :see_other
      end
    end
  end
  #endregion

  rescue_from Reservation::Conflict do
    respond_to do |format|
      format.json { render json: {message: "満席です"}, status: :conflict }
      format.html do
        redirect_to event_path(params[:event_id]), alert: "満席です", status: :see_other
      end
    end
  end
end
