# frozen_string_literal: true

class ApplicationController
  #region context
  before_action { Rails.event.set_context(request_id: request.request_id) }
  #endregion
end

# 3つの申し込み経路。受け付けなかったときのログの文は、経路ごとに違う人が書いた。
class ReservationsController < ApplicationController
  WORDS = {"full" => "満席のため受け付けませんでした", "closed" => "締め切り後の申し込みです", "already_booked" => "予約済みの会員です"}.freeze
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: @account, name: params[:name], source: "web")
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  rescue Reservation::Closed, Reservation::Conflict => e
    logger.info "#{WORDS.fetch(e.message)} event=#{event.id}"
    raise
  end
end
class HostReservationsController < ApplicationController
  WORDS = {"full" => "定員オーバー", "closed" => "受付終了"}.freeze
  def create
    event = @account.hosted_events.find(params[:event_id])
    guest = Account.find_by!(email: params[:email])
    ticket = BookingIntake.call(event:, account: guest, name: params[:name], source: "host")
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  rescue Reservation::Closed, Reservation::Conflict => e
    logger.info "主催者の代理登録に失敗（#{WORDS.fetch(e.message)}、イベント#{event.id}）"
    raise
  end
end
class ApiReservationsController < ApplicationController
  skip_before_action :require_account
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: Account.find_by!(email: params[:email]), name: params[:name], source: "api")
    render json: {id: ticket.id}, status: :created
  rescue Reservation::Closed, Reservation::Conflict => e
    logger.warn "refused: #{e.message} event_id=#{event.id}"
    raise
  end
end
