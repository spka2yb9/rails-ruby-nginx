# frozen_string_literal: true

# 負荷試験の対象にする予約アプリケーション
require_relative "../measure_app/app"
require "net/http"

# 会員の状態を会員サービスに問い合わせる。負荷試験ではテスト用のサーバーに接続する。
module MemberService
  def self.active?(account)
    Net::HTTP.start("127.0.0.1", ENV.fetch("MEMBER_PORT"), nil, open_timeout: 1, read_timeout: 1) do |http|
      http.get("/members/#{account.id}").code == "200"
    end
  end
end

class ReservationsController < ApplicationController
  #region create
  def create
    event = Event.find(params[:event_id])
    return head :forbidden unless MemberService.active?(@account)

    reservation = BookingIntake.call(
      event:, account: @account, name: params[:name], source: "web"
    )
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end
  #endregion
end

# 行ロックを取得してからコミットするまでの時間を、ファイルに1行ずつ追加する。
ActiveSupport::Notifications.subscribe("sql.active_record") do |_, _, finished, _, payload|
  case payload[:sql]
  when /FOR UPDATE/ then Thread.current[:locked_at] = finished
  when "COMMIT"
    locked_at = Thread.current[:locked_at] or next
    File.write("locks.log", "#{finished - locked_at}\n", mode: "a")
    Thread.current[:locked_at] = nil
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  post "/login/:id", to: "logins#create"
  post "/events/:event_id/reservations", to: "reservations#create"
end
run EventsApp
