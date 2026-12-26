# frozen_string_literal: true

require_relative "../waiting_tools/no_database"

#region queue
class ApplicationController < ActionController::Base
  before_action do
    sent = request.headers["X-Request-Start"]&.delete_prefix("t=")
    logger.info "Queued for #{((Time.now.to_f - sent.to_f) * 1000).round}ms" if sent
  end
end
#endregion

class EventsController < ApplicationController
  def show = render(plain: "募集ページ")
  def report
    sleep 1
    render plain: "集計"
  end
end
Rails.application.initialize!
Rails.application.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/:id", to: "events#show"
  get "/report", to: "events#report"
end
run Rails.application
