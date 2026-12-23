class RostersController < ApplicationController
  def show
    render json: Event.find(params[:event_id]).reservations.order(:id).pluck(:name)
  end
end
