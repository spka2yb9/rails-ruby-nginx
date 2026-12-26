class SeatsChannel < ApplicationCable::Channel
  def subscribed
    stream_from "seats:#{params[:event_id]}"
  end
end
