# frozen_string_literal: true

require_relative "no_database"

class PagesController < ActionController::Base
  def event = render(plain: "event 12")
end

EventsApp.config.eager_load = true
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/12", to: "pages#event"
end
run EventsApp
