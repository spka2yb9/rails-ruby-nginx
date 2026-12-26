# frozen_string_literal: true

# 200人が募集ページを開いている10分間のリクエストを送り、Railsのログの行数と大きさを数える。
# 引数が none 以外なら、production.rb の設定を読み込んでから送る。plain では、Rubyの標準の Logger をそのまま使う。
require_relative "../measure_app/app"
require "json"
LOG = ENV.fetch("RAILS_LOG_FILE")

class Event
  def seats_left
    raise "残席数を計算できません" if id == 13
    capacity - reservations.confirmed.count
  end
end
class SeatsController < ApplicationController
  skip_before_action :require_account
  def show = render(json: {seats_left: Event.find(params[:event_id]).seats_left})
end
class EventsController < ApplicationController
  skip_before_action :require_account
  def show = render(inline: "<h1><%= event.title %></h1><p>残り<%= event.seats_left %>人</p>", locals: {event: Event.find(params[:id])})
end
class ReservationsController < ApplicationController
  def create
    BookingIntake.call(event: Event.find(params[:event_id]), account: @account, name: params[:name], source: "web")
    head :created
  end
end

way = ARGV.fetch(0)
EventsApp.config.logger = ActiveSupport::TaggedLogging.logger(LOG) unless way == "plain"
load File.join(__dir__, "production.rb") unless way == "none"
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: "rails/health#show"
  post "/login/:id", to: "logins#create"
  resources :events, only: :show do
    resource :seats, only: :show
    resources :reservations, only: :create
  end
end
LabTables.create
LabTables.fill(members: 60)
Event.create!(id: 13, organizer_id: 1, title: "写真教室", capacity: 28, closes_at: 1.year.from_now)

require "action_dispatch/testing/integration"
page = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.host = "events.example.com" }
guests = (2..51).map { |id| page.dup.tap { |s| s.reset!; s.host = "events.example.com"; s.post "/login/#{id}" } }

# 送ったリクエストごとに、増えた行数とバイト数を合計する。
sum = Hash.new { |h, k| h[k] = {times: 0, lines: 0, bytes: 0} }
count = lambda do |kind, times, status, &send|
  before = File.size(LOG)
  times.times { |i| abort "#{kind}: #{send.(i)}" unless send.(i) == status }
  added = File.binread(LOG, nil, before)
  sum[kind] = {times:, lines: added.lines.count, bytes: added.bytesize}
end
count.(:seats, 12_000, 200) { page.get("/events/12/seats") }
count.(:page, 300, 200) { page.get("/events/12") }
count.(:booking, 50, 201) { |i| guests[i].post("/events/12/reservations", params: {name: "会員#{i + 2}"}) }
count.(:health, 120, 200) { page.get("/up") }
before = File.size(LOG)
page.get("/events/13/seats", headers: {"X-Request-Id" => "a1b2c3d4"})
abort "例外が500にならない: #{page.response.status}" unless page.response.status == 500
broken = File.read(LOG, nil, before).gsub("#{__dir__}/requests.rb", "app/models/event.rb")
broken = broken.lines.grep_v(/\(\d+\.\d+\.\d+\) lib/).join
puts JSON.generate(rails: Rails.version, sum:, broken:)
