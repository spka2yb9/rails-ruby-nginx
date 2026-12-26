class EventsController < ActionController::Base
  def show
    response.set_header("X-Events-Release", Rails.configuration.x.release)
    render plain: "天体観測会"
  end
end
