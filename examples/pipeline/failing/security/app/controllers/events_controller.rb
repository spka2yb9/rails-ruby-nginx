class EventsController < ApplicationController
  def index
    render json: Event.where("name LIKE '%#{params[:q]}%'").pluck(:name)
  end

  def show = render(plain: Event.find(params[:id]).name)
end
