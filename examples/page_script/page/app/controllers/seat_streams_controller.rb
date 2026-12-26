class SeatStreamsController < ApplicationController
  include ActionController::Live

  skip_before_action :require_account

  #region show
  def show
    event = Event.find(params[:event_id])
    response.headers["Content-Type"] = "text/event-stream"
    stream = SSE.new(response.stream)
    loop do
      stream.write({seats_left: event.seats_left})
      sleep 2
    end
  rescue ActionController::Live::ClientDisconnected
    logger.info "画面が閉じられました"
  ensure
    response.stream.close
  end
  #endregion
end
