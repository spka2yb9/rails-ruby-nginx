# メールアドレスを見せる条件を、画面のビューだけに書いたコード。
class ReservationsController < WithPundit::MemberController
  before_action :require_account

  def roster
    @event = policy_scope(Event).find(params[:event_id])
    authorize @event
    @columns = {"予約番号" => "reservations.id", "名前" => "reservations.name", "メールアドレス" => "accounts.email"}
    @rows = @event.reservations.confirmed.joins(:account).order(:id).pluck(*@columns.values)
  end
end
