# frozen_string_literal: true

# DBが db01 から db02 に切り替わる前後に、申し込みと募集ページの表示を送り続け、結果を記録する。
#   切り替わり方　cut: 接続が切れ、名前が db02 に変わる
#               stale: 接続が切れた後、名前が db02 に変わる前に、読み取り専用になった db01 に接続し直す
#               silent: 接続は切れず、db01 からの応答だけがなくなる
#   アプリの設定　default: database.yml に何も指定しない　limits: 待つ時間と、コネクションを使い続ける時間に上限を付ける
require "json"
require "mysql2"
require "net/http"
require_relative "endpoint"

DB01, DB02 = ENV.fetch("LAB_PORT").to_i, ENV.fetch("DB02_PORT").to_i
FAILED, SWITCHED, LAST = 3, 6, 18
PUMA = 9292
def root(port) = Mysql2::Client.new(host: "127.0.0.1", port:, username: "root", password: ENV.fetch("LAB_PASSWORD"))
def read_only(port, value) = root(port).then { |c| c.query("SET GLOBAL super_read_only = #{value}"); c.query("SET GLOBAL read_only = #{value}"); c.close }
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)

def ask(kind, started)
  at = clock - started
  request = kind == "申し込み" ? Net::HTTP::Post.new("/events/7/reservations") : Net::HTTP::Get.new("/events/7")
  response = Net::HTTP.start("127.0.0.1", PUMA, nil, open_timeout: 2, read_timeout: 60, max_retries: 0) { it.request(request) }
  {kind:, at: at.round(2), seconds: (clock - started - at).round(2), status: response.code.to_i, **JSON.parse(response.body, symbolize_names: true)}
rescue Net::ReadTimeout
  {kind:, at: at.round(2), seconds: (clock - started - at).round(1), status: nil}
end

def puma(endpoint, setting)
  env = {"DATABASE_PORT" => endpoint.port.to_s, "LAB_LIMITS" => (setting == "limits" ? "1" : nil)}
  pid = spawn(env, "bundle", "exec", "puma", "-t", "5:5", "-b", "tcp://127.0.0.1:#{PUMA}", "#{__dir__}/config.ru", %i[out err] => "#{ENV.fetch("LAB_WORK")}/puma.log")
  100.times { break if (Net::HTTP.get_response("127.0.0.1", "/up", PUMA) rescue nil); sleep 0.1 }
  # 5本のスレッドがそれぞれコネクションを持っている、普段の状態にする。
  Array.new(20) { Thread.new { ask("募集ページ", clock) } }.each(&:join)
  yield
ensure
  Process.kill(:KILL, pid)
  Process.wait(pid)
end

def switch(way, endpoint)
  steps = {
    "cut" => {FAILED => -> { endpoint.refuse; endpoint.cut }, SWITCHED => -> { endpoint.target = DB02; endpoint.listen }},
    "stale" => {FAILED => -> { endpoint.refuse; endpoint.cut; read_only(DB01, "ON") }, FAILED + 1 => -> { endpoint.listen },
                SWITCHED => -> { endpoint.target = DB02 }},
    "silent" => {FAILED => -> { endpoint.target = nil; endpoint.silence }, SWITCHED => -> { endpoint.target = DB02 }}
  }.fetch(way)
  started = clock
  steps.each { |at, step| sleep [at - (clock - started), 0].max; step.call }
end

# 同じ結果が続く区間を1つにまとめる。1秒以上待ったものは、すぐに返ったものと分ける。
def spans(replies)
  groups = replies.sort_by { it[:at] }.slice_when { |a, b| [a, b].map { |r| [*r.values_at(:status, :server, :error), r[:seconds] >= 1] }.uniq.size > 1 }.to_a
  groups.each_with_index.map do |group, i|
    {from: group.first[:at].round(1), to: groups[i + 1]&.first&.fetch(:at)&.round(1) || LAST, count: group.size,
     longest: group.map { it[:seconds] }.max.round(1), **group.first.slice(:status, :server, :error, :message)}
  end
end

def run(way, setting)
  endpoint = Endpoint.new(DB01)
  replies, restarted = [], nil
  puma(endpoint, setting) do
    started = clock
    changing = Thread.new { switch(way, endpoint) }
    waiting = (0...LAST * 4).map do |n|
      sleep [n / 4.0 - (clock - started), 0].max
      Thread.new { ask(n.even? ? "申し込み" : "募集ページ", started) }
    end
    replies = waiting.map(&:value)
    changing.value
  end
  # Pumaを再起動した後の結果
  puma(endpoint, setting) { restarted = ask("申し込み", clock).slice(:status, :server) }
  booking, page = %w[申し込み 募集ページ].map { |kind| spans(replies.select { it[:kind] == kind }) }
  {booking:, page:, restarted:}
ensure
  endpoint.refuse
  read_only(DB01, "OFF")
end

runs = %w[cut stale silent].to_h do |way|
  [way, %w[default limits].to_h { |setting| [setting, run(way, setting)] }]
end
gems = %w[rails puma mysql2].to_h { [it, Gem.loaded_specs[it]&.version.to_s] }
puts JSON.pretty_generate({ruby: RUBY_VERSION, gems:, mysql: root(DB01).query("SELECT VERSION() v").first["v"], failed: FAILED, switched: SWITCHED, last: LAST, runs:})
