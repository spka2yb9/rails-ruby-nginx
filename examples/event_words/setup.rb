# frozen_string_literal: true

# 使い捨てのMySQLに接続し、イベントのテーブルを作る。第81章の記録で共通に使う。
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require_relative "catalog"

Time.zone = "Tokyo"
ActiveRecord::Migration.verbose = false
CONFIG = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root", password: ENV.fetch("LAB_PASSWORD"),
          database: "rails_lab_recording", encoding: "utf8mb4"}.freeze
ActiveRecord::Base.establish_connection(CONFIG)

class Event < ActiveRecord::Base
end

def create_events(database = CONFIG[:database])
  db = ActiveRecord::Base.lease_connection
  db.execute("CREATE DATABASE IF NOT EXISTS #{database}")
  db.execute("USE #{database}")
  db.create_table(:events, force: true) do |t|
    t.string :title, null: false
    t.text :description, null: false
    t.datetime :starts_at, null: false, index: true
    t.timestamps
  end
  Event.reset_column_information
end
def fill(rows) = rows.each_slice(2000) { Event.insert_all!(_1) }
def clock
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  value = yield
  [value, ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round(1)]
end

# SQLを実行し、実行計画に書かれた events から読んだ行数と、5回実行した時間の中央値を返す。
def measure(relation)
  sql = relation.is_a?(String) ? relation : relation.to_sql
  db = Event.lease_connection
  leaf = db.select_value("EXPLAIN ANALYZE #{sql}").lines.grep(/ on events/).last.to_s
  times = Array.new(5) { clock { db.select_all(sql).to_a }.last }
  {rows: leaf[/actual time=\S+ rows=([\d.e+]+)/, 1].to_f.round, by: leaf[/-> (.+?) on events/, 1], key: leaf[/using (\w+)/, 1], ms: times.sort[2]}.compact
end
