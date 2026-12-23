# frozen_string_literal: true

require_relative "../waiting_tools/rails_app"

# 処理の途中の時刻を記録する。ユーザー側とNginxの時刻と並べて表示するために使う。
module Marks
  def self.note(name) = File.write(File.join(ENV.fetch("work"), "app.events"), "#{Time.now.to_f} #{name}\n", mode: "a")
end

class ReservationsController < ActionController::Base
  def create
    Marks.note("start")
    return Process.kill(:KILL, Process.pid) if params[:die]
    return render plain: "決済サービスに接続できません", status: :bad_gateway if params[:pay]

    sleep Float(params[:wait]) if params[:wait]
    reservation = Event.find(params[:event_id]).reservations.create!(name: "伊藤")
    Marks.note("saved")
    render plain: "予約番号 #{reservation.id}", status: :created
  end
end
class RostersController < ActionController::Base
  def create
    Marks.note("upload")
    render plain: "#{request.body.size}バイトを受け取りました", status: :created
  end
end

# 約105MBのファイルを少しずつ返すレスポンス。Pumaのスレッドは、書き出しが終わるまでこのリクエストを処理し続ける。
class Download
  LINE = ("0123456789" * 6553).freeze
  def initialize(times) = @times = times
  def each = @times.times { yield LINE }
  def close = Marks.note("written")
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/:id", to: ->(_) { Marks.note("page"); [200, {}, ["流星群の観測会"]] }
  get "/events/:id/photos.zip", to: lambda { |_|
    Marks.note("download")
    [200, { "content-length" => (Download::LINE.bytesize * 1600).to_s }, Download.new(1600)]
  }
  post "/events/:event_id/reservations", to: "reservations#create"
  post "/events/:event_id/rosters", to: "rosters#create"
end
run EventsApp
