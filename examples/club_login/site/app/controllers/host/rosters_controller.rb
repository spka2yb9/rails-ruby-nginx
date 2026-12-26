class Host::RostersController < Host::BaseController
  def show
    @event = @organization.events.find(params[:event_id])
  end
end
