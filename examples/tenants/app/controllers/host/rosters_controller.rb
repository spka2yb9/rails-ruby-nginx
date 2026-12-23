class Host::RostersController < Host::BaseController
  #region show
  def show
    event = @organization.events.find(params[:event_id])
    render json: event.reservations.confirmed.order(:id).pluck(:id, :name)
  end
  #endregion
end
