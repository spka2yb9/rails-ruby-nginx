# frozen_string_literal: true

# 予約サービスの1つのバージョンを動かす。ruby app.rb <バージョンの名前>
# 標準入力で時刻とパスを受け取り、画面の表示を標準出力に書く。
require_relative "../setup"
require_relative "../lists"
require_relative "../seats"
include ActiveSupport::Testing::TimeHelpers

VERSION = ARGV.fetch(0)
I18n.load_path << File.expand_path("../../confirmation_mail/ja.yml", __dir__)
I18n.default_locale = I18n.locale = :ja
if %w[helper noted].include?(VERSION)
  module EventsHelper
    #region helper
    def event_time(event) = l(event.starts_at, format: "%-m月%-d日（%a）%H:%M")
    #endregion
  end
end

class CardsController < ApplicationController
  skip_before_action :require_account
  helper EventsHelper
  prepend_view_path [File.join(__dir__, VERSION), File.join(__dir__, "shared")]
  def index = @events = Event.order(:starts_at).includes(:guides)
  def seats = @event = Event.find(1).extend(SeatShapes.const_get(params[:shape]))
  def popular = @events = Event.extend(Popular.const_get(params[:shape])).popular
end
EventsApp.routes.draw do
  resources :events, only: :show
  %w[index seats popular].each { |action| get "/#{action}", to: "cards##{action}" }
end

http = ActionDispatch::Integration::Session.new(Rails.application)
$stdin.each_line do |line|
  at, path = JSON.parse(line)
  travel_to(OPENS_AT + at)
  DRAWN.clear
  _, seen = watch { http.get(path) }
  body = http.response.body.gsub(%r{</?(li|ol|p|h2|article)[^>]*>}, "\n").gsub(/<[^>]+>/, "").lines.map(&:strip).reject(&:empty?)
  puts JSON.generate({status: http.response.status, error: seen[:exception], drawn: DRAWN.uniq.size, sql: seen[:sql], shown: (body.first(3) unless seen[:exception])})
  $stdout.flush
end
