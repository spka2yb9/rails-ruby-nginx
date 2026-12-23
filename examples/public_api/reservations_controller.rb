class ReservationsController < MemberController
  before_action :require_account
  prepend_view_path File.join(__dir__, "views")

  #region create
  MESSAGES = {"full" => "満席です", "closed" => "受付は終了しました",
              "already_booked" => "すでに予約しています"}.freeze

  def create
    @event = Event.find(params[:event_id])
    input = params.expect(reservation: [:name])
    ticket = BookingIntake.call(event: @event, account: @account, name: input[:name],
                                source: "web")
    redirect_to reservation_path(ticket), status: :see_other
  rescue Reservation::Closed, Reservation::Conflict => e
    @error = MESSAGES.fetch(e.message)
    render :new, status: :conflict
  rescue ActiveRecord::RecordInvalid
    @error = "名前を入力してください"
    render :new, status: :unprocessable_content
  end
  #endregion
end
