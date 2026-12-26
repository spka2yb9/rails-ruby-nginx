class SeatsController < ApplicationController
  def show = render json: {seats_left: Event.find(params[:event_id]).seats_left}
end
