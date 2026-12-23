class LabelsController < ApplicationController
  def index
    names = Event.find(params[:event_id]).reservations.order(:id).pluck(:name)
    render json: names.map { |name| name.mb_chars.limit(30).to_s }
  end
end
