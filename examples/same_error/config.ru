# frozen_string_literal: true

# 完了画面だけを表示する小さなRailsアプリケーション。データベースは使わない。
require_relative "../waiting_tools/no_database"
require "net/http"
require "base64"
require_relative "../full_disk/venue_map"

Event = Struct.new(:id, :place)

class ReservationsController < ActionController::Base
  def show
    event = Event.new(12, "こもれび公園")
    render plain: "予約番号 #{params[:id]} #{VenueMap.data_url(event).size}"
  end

  # ファイルディスクリプタを、上限の近くまで使う。
  def hold
    @@held = []
    loop { @@held << File.open(File::NULL) }
  rescue Errno::EMFILE
    @@held.pop.close
    head :ok
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: "rails/health#show"
  get "/hold", to: "reservations#hold"
  get "/reservations/:id", to: "reservations#show"
end
run EventsApp
