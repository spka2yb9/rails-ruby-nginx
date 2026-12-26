# frozen_string_literal: true

# DBの切り替わりを記録するアプリ。応答したDBのサーバーIDも返す。
require_relative "../waiting_tools/rails_app"
require "erb"
require "yaml"

settings = YAML.load(ERB.new(File.read("#{__dir__}/database.yml")).result)
EventsApp.config.define_singleton_method(:database_configuration) { settings }

class ApplicationController < ActionController::Base
  skip_forgery_protection
  rescue_from(ActiveRecord::ActiveRecordError) do |e|
    render json: {error: e.class.name, message: e.message.lines.first.strip}, status: :internal_server_error
  end

  private

  def server = Event.with_connection { "db0#{it.select_value("SELECT @@server_id")}" }
end
class EventsController < ApplicationController
  def show = render(json: {title: Event.find(params[:id]).title, server:})
end
class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    event.with_lock { event.reservations.create!(name: "見本") }
    render json: {server:}, status: :created
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  resources(:events, only: :show) { resources :reservations, only: :create }
end
run EventsApp
