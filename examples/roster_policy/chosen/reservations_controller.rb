# 見せる項目をポリシーで決め、その項目だけをデータベースから読み込むコード。
class ReservationsController < WithPundit::MemberController
  before_action :require_account

  #region roster
  def roster
    event = policy_scope(Event).find(params[:event_id])
    authorize event
    @columns = policy(event).roster_columns
    @rows = event.reservations.confirmed.joins(:account)
                 .order(:id).pluck(*@columns.values)
  end
  #endregion
end
