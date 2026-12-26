# frozen_string_literal: true

# 第59章。19時の実行に起きたことを5通りに変え、失敗の通知、最後に成功した時刻、件数の照合が、何時何分に気づくかを調べる。
require_relative "../reminders/boot"
require_relative "../reminders/server"

EVENING = JST.local(2027, 8, 20, 19)
COMMAND = "/srv/events/current/bin/cron reminders:prepare"
servers = Array.new(2) { Server.new(network: ENV.fetch("MYSQL_CONTAINER"), now: EVENING.iso8601, env: Server::STAGING) }
at_exit { servers.each(&:close) }
web01, halted = servers
model = File.read("#{Server::APP}/app/models/event_reminder.rb")
wrong = model.sub("Reservation.confirmed.joins", 'Reservation.where(status: "booked").joins')
raise "条件を書き換えられません" if wrong == model

SCENES = {
  "ok" => -> { web01.shell(COMMAND) },
  "error" => lambda {
    web01.env = Server::STAGING.merge(DB_PASSWORD: "old")
    web01.shell(COMMAND).tap { web01.env = Server::STAGING }
  },
  "absent" => -> { {status: nil} },
  "halted" => lambda {
    halted.put("hold")
    run = Thread.new { halted.shell(COMMAND) }
    halted.wait("保存の直前") { halted.lab?("held") }
    halted.kill
    run.value
    {status: nil, notice: halted.lab?("notices")}
  },
  "zero" => lambda {
    web01.release("app/models/event_reminder.rb", wrong)
    web01.shell(COMMAND).tap { web01.release("app/models/event_reminder.rb", model) }
  }
}.freeze

# 外部の監視と同じように、1分ごとにURLを開く。
def watch
  (0..40).map do |minute|
    now = EVENING + minute.minutes
    travel_to(now) do
      response = Rack::MockRequest.new(Rails.application).get("/health/tasks")
      [now.strftime("%-H:%M"), response.status, JSON.parse(response.body)]
    end
  end
end

data = {ruby: RUBY_VERSION, rails: Rails.version}
data[:scenes] = SCENES.map do |scene, run|
  reset
  TaskRun.create!(name: "reminders:prepare", target_on: Date.new(2027, 8, 20), count: 2, created_at: EVENING - 1.day + 5.seconds)
  web01.root("rm -f /lab/notices")
  web01.shell(": > /srv/events/shared/log/cron.log")
  status = run.call[:status]
  seen = watch
  at = ->(&found) { seen.find { |_, _, body| found.(body) }&.first }
  {scene:, status:, output: web01.root("cat /srv/events/shared/log/cron.log").lines.first(2).join.strip,
   notice: (web01.read("notices") if web01.lab?("notices")), late: at.() { _1["late"].any? }, missing: at.() { _1["missing"].positive? },
   runs: TaskRun.order(:id).pluck(:target_on, :count), rows: OutboundMessage.count,
   health: seen.values_at(0, 14, 15, 16, 40).map { |time, code, body| [time, code, JSON.generate(body)] }}
end
puts JSON.pretty_generate(data)
check("気づいた時刻", data[:scenes].map { [_1[:scene], !_1[:notice].nil?, _1[:late], _1[:missing]] }, [
  ["ok", false, nil, nil], ["error", true, "19:16", "19:15"], ["absent", false, "19:16", "19:15"],
  ["halted", false, "19:16", "19:15"], ["zero", false, nil, "19:15"]
])
save(__dir__, data)
