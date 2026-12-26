# frozen_string_literal: true

# app01〜app03の代わりに3つのPumaを起動し、どのサーバーの申し込み画面に入力欄が表示されるかを記録する。
# 使い方　ruby servers.rb <切り替え方> <前のバージョン> <新しいバージョン> [フラグを削除したバージョン]
require "json"
require "mysql2"
require "net/http"
require "socket"
require "timeout"

class Server
  attr_reader :name

  def initialize(name) = @name = name

  def start(root, flag = nil)
    stop
    @port = TCPServer.open("127.0.0.1", 0) { |socket| socket.addr[1] }
    env = {"APP_ROOT" => root, "FEATURE_CAR_VISIT" => flag}
    @pid = spawn(env, "bundle", "exec", "puma", "-t", "1:1", "-b", "tcp://127.0.0.1:#{@port}", "#{__dir__}/config.ru",
                 out: "#{root}-#{ENV["DATABASE"]}-#{name}.log", err: %i[child out])
    Timeout.timeout(40) { sleep 0.1 while field?.nil? }
  end

  # 森さんが申し込み画面を開いたとき、入力欄があるか。まだ起動していなければ nil を返す。
  def field?
    page = Net::HTTP.start("127.0.0.1", @port, read_timeout: 20) { |http| http.get("/events/7/reservations/new", {"X-Member" => "3"}) }
    raise "#{page.code} #{page.body[0, 300]}" unless page.is_a?(Net::HTTPOK)

    page.body.force_encoding("UTF-8").include?("車で来場する")
  rescue Errno::ECONNREFUSED
    nil
  end

  def stop
    return unless @pid

    Process.kill(:TERM, @pid)
    Process.wait(@pid)
    @pid = nil
  end
end

way, before, after, cleaned = ARGV
SERVERS = %w[app01 app02 app03].map { |name| Server.new(name) }
at_exit { SERVERS.each(&:stop) }
database = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root",
                              password: ENV.fetch("LAB_PASSWORD"), database: ENV.fetch("DATABASE"))
steps = []
look = ->(step) { steps << {step:, fields: SERVERS.map(&:field?)} }
# 先にapp01だけ、続けて残りの2台を入れ替える。
replace = lambda do |step, root, flag = nil|
  SERVERS.partition { |s| s.name == "app01" }.zip(%w[first rest]).each do |group, part|
    group.map { |server| Thread.new { server.start(root, flag) } }.each(&:join)
    look.("#{step}_#{part}")
  end
end
prepare = ->(root, flag = nil) { SERVERS.map { |s| Thread.new { s.start(root, flag) } }.each(&:join) }
# タイムゾーンや更新日時は画面に影響しないので、行の値だけを変える。
percentage = ->(value) { database.query("UPDATE features SET percentage = #{value} WHERE name = 'car_visit'") }
database.query("DELETE FROM features")
database.query("INSERT INTO features (name, percentage, created_at, updated_at) VALUES ('car_visit', 0, NOW(), NOW())")

case way
when "none"
  prepare.(before)
  look.("start")
  replace.("deploy", after)
  replace.("back", before)
when "env"
  prepare.(before)
  look.("start")
  replace.("deploy", after, "off")
  replace.("open", after, "on")
  replace.("close", after, "off")
when "table"
  prepare.(before)
  look.("start")
  replace.("deploy", after)
  percentage.(100)
  look.("open")
  percentage.(0)
  look.("close")
when "row_first"
  percentage.(100)
  prepare.(after)
  look.("start")
  database.query("DELETE FROM features WHERE name = 'car_visit'")
  look.("delete")
  replace.("deploy", cleaned)
when "code_first"
  percentage.(100)
  prepare.(after)
  look.("start")
  replace.("deploy", cleaned)
  database.query("DELETE FROM features WHERE name = 'car_visit'")
  look.("delete")
end
puts JSON.generate(steps)
