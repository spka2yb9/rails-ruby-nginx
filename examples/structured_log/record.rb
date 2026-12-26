# frozen_string_literal: true

# 3つの経路から44件の申し込みを送り、Railsのログと、JSONの記録を調べるコマンドの出力を残す。
require_relative "../measure_app/app"
require "action_dispatch/testing/integration"
require "json"
require "open3"
EventsApp.initialize!
require_relative "booking_intake"
require_relative "json_events"
require_relative "controllers"
FileUtils.mkdir_p(Rails.root.join("log"))
load File.join(__dir__, "initializer.rb")
EventsApp.routes.draw do
  post "/login/:id", to: "logins#create"
  post "/events/:event_id/reservations", to: "reservations#create"
  post "/host/events/:event_id/reservations", to: "host_reservations#create"
  post "/api/v1/events/:event_id/reservations", to: "api_reservations#create"
end
LabTables.create
LabTables.fill(members: 60)
Event.create!(id: 8, organizer_id: 1, title: "写真教室", capacity: 28, closes_at: 1.year.from_now)
Event.create!(id: 6, organizer_id: 1, title: "春の星空観察会", capacity: 30, closes_at: 1.day.ago)

LOG = ENV.fetch("RAILS_LOG_FILE")
def browser(id) = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.host = "events.example.com"; s.post "/login/#{id}" }
host = browser(1)
guests = (2..45).to_h { |id| [id, browser(id)] }
sites = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.host = "events.example.com" }
File.truncate(LOG, 0)

# 写真教室の28席が埋まった後の申し込みは満席になる。春の星空観察会は締め切り後。
asks = [
  *(2..23).map { [:web, 8, _1] }, *(46..49).map { [:api, 8, _1] }, [:host, 8, 50], [:web, 8, 2], [:web, 8, 24],
  [:web, 6, 25], [:web, 8, 26], [:api, 8, 51], [:web, 8, 27], [:web, 6, 28], [:host, 8, 52], [:web, 8, 29], [:api, 8, 53],
  [:web, 8, 30], [:web, 6, 31], [:host, 8, 54], [:web, 8, 32], [:api, 8, 55], [:web, 6, 33], [:web, 8, 34]
]
random = Random.new(77)
statuses = asks.map do |way, event, id|
  headers = {"X-Request-Id" => format("%08x", random.rand(2**32))}
  params = {name: "会員#{id}", email: "member#{id}@example.test"}
  page, path = {web: [guests[id], ""], host: [host, "/host"], api: [sites, "/api/v1"]}[way]
  page.post("#{path}/events/#{event}/reservations", params:, headers:)
  page.response.status
end

dir = Rails.root
# この教材のファイルのパスを、ふだんのRailsアプリでのパスに置き換える。
# 記録した日時は、話の中の受付の日（2027年7月3日12時）に変える。
minute = /\d{4}-\d\d-\d\d([ T])\d\d:\d\d(?=:\d\d)/
File.write(dir.join("log/production.log"), File.read(LOG).gsub("#{__dir__}/", "app/models/").gsub(minute, '2027-07-03\\112:00'))
events = dir.join("log/events.jsonl")
File.write(events, File.read(events).gsub(minute, '2027-07-03\\112:00'))
def shell(dir, command)
  out, status = Open3.capture2e({"LC_ALL" => "C.UTF-8"}, "bash", "-c", command, chdir: dir.to_s)
  abort "#{command}: #{out}" unless status.success?
  out.chomp
end
closed = JSON.parse(shell(dir, %q(jq -c 'select(.reason == "closed")' log/events.jsonl | head -n 1)))
commands = [
  "grep -c 満席 log/production.log",
  "grep -c 'handled Reservation::Conflict (full)' log/production.log",
  "tail -n 1 log/events.jsonl",
  "jq -r 'select(.event == \"reservation.refused\") | .reason' log/events.jsonl | sort | uniq -c",
  "jq -r 'select(.reason == \"full\") | .source' log/events.jsonl | sort | uniq -c",
  "jq -r 'select(.reason == \"closed\") | .request_id' log/events.jsonl | head -n 1",
  "grep #{closed.fetch('request_id')} log/production.log"
].map { |cmd| {cmd:, output: shell(dir, cmd)} }
lines = File.readlines(dir.join("log/production.log"), chomp: true)
texts = ["満席のため", "代理登録に失敗（定員", "refused: full"].map { |w| lines.find { |l| l.include?(w) } }

# filter_parameters に書いた名前の項目は、記録する前に置き換えられる。
seen = []
probe = Object.new.tap { |o| o.define_singleton_method(:emit) { |event| seen << event } }
Rails.event.subscribe(probe)
Rails.event.notify("reservation.created", name: "伊藤", event_id: 8)
masked = seen.last[:payload]
# Railsが発行する記録も、同じ仕組みで受け取れる。
seen.clear
guests[2].post "/events/8/reservations", params: {name: "会員2"}, headers: {"X-Request-Id" => "0000c0de"}
own = seen.map { |e| e[:name] }
completed = seen.find { |e| e[:name] == "action_controller.request_completed" }
Rails.event.unsubscribe(probe)

total = asks.size
data = {ruby: RUBY_VERSION, rails: Rails.version, jq: `jq --version`.chomp, total:, statuses: statuses.tally, texts:, commands:, masked:, own:,
        completed: completed && completed[:payload].slice(:controller, :action, :status).merge(keys: completed[:payload].keys)}
raise "件数が違います" unless statuses.tally.values.sum == total
json = JSON.pretty_generate(data)
if (found = json[%r{.{0,120}(/tmp/|/home/).{0,80}}])
  abort "記録にマシンのパスが含まれています #{found}"
end
File.write(File.join(__dir__, "records.json"), json + "\n")
puts json
