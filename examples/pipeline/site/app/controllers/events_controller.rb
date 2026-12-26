class EventsController < ApplicationController
  def index
    word = Event.sanitize_sql_like(params[:q].to_s)
    render json: Event.where("name LIKE ?", "%#{word}%").pluck(:name)
  end

  def show = render(plain: Event.find(params[:id]).name)
end
