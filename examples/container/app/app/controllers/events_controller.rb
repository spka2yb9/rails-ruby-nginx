class EventsController < ApplicationController
  def show
    @event = Event.find(params[:id])
  end

  # 作成に5秒かかる名簿
  def roster
    sleep 5
    render plain: "名前\n伊藤\n青木 葵\n森\n"
  end
end
