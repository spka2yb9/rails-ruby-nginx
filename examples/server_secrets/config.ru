# frozen_string_literal: true

require_relative "no_database"
require "digest"

EventsApp.config.eager_load = true
EventsApp.initialize!
EventsApp.routes.draw do
  # 使っているパスワードそのものではなく、ハッシュを返す
  get "/up", to: ->(_) { [200, {}, [Digest::SHA256.hexdigest(ENV.fetch("DB_PASSWORD"))]] }
end
run EventsApp
