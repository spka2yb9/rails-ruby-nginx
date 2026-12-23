# frozen_string_literal: true

require_relative "../waiting_tools/no_database"

class EventsController < ActionController::Base
  before_action { response.set_header("X-Events-Release", ENV.fetch("RELEASE", "v1")) }

  # wait を指定すると、その秒数だけ待ってからレスポンスを返す。
  def show
    sleep Float(params[:wait]) if params[:wait]
    render plain: "流星群の観測会"
  end

  # 完了画面にリダイレクトする。URLのホスト名とプロトコルは、届いたリクエストからRailsが組み立てる。
  # レスポンスの本文には、Railsがリクエストから読み取った値を入れる。
  def book
    redirect_to "/reservations/5", status: :see_other
    self.response_body = { host: request.host, https: request.ssl?, ip: request.remote_ip,
                           forwarded: request.get_header("HTTP_X_FORWARDED_FOR") }.to_json
  end
end

# Railsに届いたパスを、一致するルートがない場合も記録する。
class PathNote
  def initialize(app) = @app = app

  def call(env)
    File.write(File.join(ENV.fetch("work"), "rails.paths"), "#{env["PATH_INFO"]}?#{env["QUERY_STRING"]}\n", mode: "a")
    @app.call(env)
  end
end
EventsApp.config.middleware.insert_before 0, PathNote
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/:id", to: "events#show"
  get "/events/:id/photo", to: "events#show", constraints: { format: /png/ }
  post "/events/:id/reservations", to: "events#book"
  get "/api/v1/events/:id", to: "events#show"
end
run EventsApp
