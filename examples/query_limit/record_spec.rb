# frozen_string_literal: true

# 時間のかかるSELECTに上限を付け、Railsに届く例外と、MySQLで動いているSQLを記録する。
#   bash record.sh query_limit

require "active_record"
require "json"
require "rspec"

BASE = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT"), database: "rails_lab_recording",
        username: "recorder", password: ENV.fetch("LAB_PASSWORD")}.freeze
ActiveRecord::Base.establish_connection(BASE)
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table(:events) { it.string :title }
  create_table(:reservations) { it.references :event }
end
class Event < ActiveRecord::Base; end
class Reservation < ActiveRecord::Base; end

RSpec.describe "SQLの実行時間の上限" do
  before(:all) do
    Event.create!(id: 7, title: "夜の天体観測会")
    Reservation.insert_all(Array.new(20_000) { {event_id: 7} })
  end
  after(:all) { File.write("#{__dir__}/records.json", JSON.pretty_generate(RESULTS) + "\n") }
  RESULTS = {rails: ActiveRecord.version.to_s, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()")}

  # 申し込んだ順番を、1件ずつ数える集計。約2億回の比較が必要になる。
  def report = Reservation.joins("JOIN reservations earlier ON earlier.event_id = reservations.event_id AND earlier.id <= reservations.id").group(:id)
  def connect(**options)
    ActiveRecord::Base.remove_connection
    ActiveRecord::Base.establish_connection(BASE.merge(options))
  end
  def measure
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    error = begin
      yield && nil
    rescue ActiveRecord::ActiveRecordError => e
      {name: e.class.name, message: e.message}
    end
    {seconds: (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).round(1), error:}
  end
  # アプリとは別のコネクションで、実行中の集計を調べる。
  def running
    watcher = Mysql2::Client.new(**BASE.slice(:host, :port, :username, :password))
    watcher.query("SHOW FULL PROCESSLIST", symbolize_keys: true).select { it[:Info].to_s.include?("earlier") }
      .each { |row| yield watcher, row[:Id] if block_given? }.map { it.slice(:Command, :Time) }
  ensure
    watcher&.close
  end

  it "max_execution_time を過ぎたSELECTは、MySQLの中でも止まる" do
    connect(variables: {max_execution_time: 1000})
    got = measure { report.count }
    expect(got[:error][:name]).to eq("ActiveRecord::StatementTimeout")
    expect(running).to eq([])
    RESULTS[:limit] = got
  end

  it "SQLごとに別の上限を付ける" do
    connect(variables: {max_execution_time: 1000})
    got = measure { report.optimizer_hints("MAX_EXECUTION_TIME(3000)").count }
    expect(got).to include(seconds: be_within(0.3).of(3.0))
    RESULTS[:hint] = got
  end

  it "UPDATEには働かない" do
    connect(variables: {max_execution_time: 1000})
    got = measure { Event.where(id: 7).update_all("title = CONCAT(title, IF(SLEEP(2), '', ''))") }
    expect(got).to include(seconds: be >= 2.0, error: nil)
    RESULTS[:update] = got
  end

  it "read_timeout では待つのをやめるだけで、MySQLの中のSQLは続く" do
    connect(read_timeout: 1)
    got = measure { report.count }
    sleep 2
    left = running { |watcher, id| watcher.query("KILL #{id}") }
    expect(left.size).to eq(1)
    RESULTS[:read_timeout] = got.merge(running: left.first)
  end
end
