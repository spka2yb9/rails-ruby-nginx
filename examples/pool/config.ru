# frozen_string_literal: true

require_relative "../waiting_tools/rails_app"
require "erb"
require "json"
require "yaml"

settings = YAML.load(ERB.new(File.read("#{__dir__}/database.yml")).result)
EventsApp.config.define_singleton_method(:database_configuration) { settings }

# リクエストの開始と終了、コネクションを取得した時刻と返却した時刻を1行ずつ記録する。
module Marks
  def self.note(kind, **more)
    line = { kind:, id: Thread.current[:request], at: Time.now.to_f, **more }
    File.write("app.jsonl", "#{line.to_json}\n", mode: "a")
  end
end
module Counter
  def checkout(...)
    Marks.note("ask")
    super.tap { Marks.note("lent") }
  end

  def checkin(...) = super.tap { Marks.note("back") }
end
ActiveRecord::ConnectionAdapters::ConnectionPool.prepend(Counter)
class Clock
  def initialize(app) = @app = app

  def call(env)
    Thread.current[:request] = env["HTTP_X_ID"]
    Marks.note("start")
    @app.call(env).tap { Marks.note("end") }
  end
end
ActiveSupport::Notifications.subscribe("sql.active_record") do |_, from, to, _, payload|
  Marks.note("sql", from: from.to_f, to: to.to_f, sql: payload[:sql]) unless payload[:name] == "SCHEMA"
end

# 会員サービスのレスポンスを待つ代わりに、指定した秒数だけ止める。
module MemberService
  def self.name_of(_id) = sleep(Thread.current[:wait]) && "見本"
end

class ReservationsController < ActionController::Base
  def create
    Thread.current[:wait] = Float(params[:wait] || 0.6)
    send(params[:style], params[:event_id], params[:account_id])
    head :created
  end

  private

  def each(event_id, account_id)
    #region each
    event = Event.find(event_id)
    name = MemberService.name_of(account_id)
    event.reservations.create!(name:)
    #endregion
  end

  def within(event_id, account_id)
    #region within
    Event.transaction do
      event = Event.find(event_id)
      name = MemberService.name_of(account_id)
      event.reservations.create!(name:)
    end
    #endregion
  end

  def connection(event_id, account_id)
    #region connection
    last = Event.connection.select_value("SELECT MAX(id) FROM reservations")
    name = MemberService.name_of(account_id)
    Reservation.create!(event_id:, name: "#{name}#{last}")
    #endregion
  end

  def block(event_id, account_id)
    #region block
    last = Event.with_connection do |connection|
      connection.select_value("SELECT MAX(id) FROM reservations")
    end
    name = MemberService.name_of(account_id)
    Reservation.create!(event_id:, name: "#{name}#{last}")
    #endregion
  end

  # イベントの行をロックして予約を保存する。slow を付けると、時間のかかる集計の代わりにSLEEPを加える。
  def seat(event_id, _)
    Reservation.where(event_id:).pick(Arel.sql("COUNT(*) + SLEEP(1.2)")) if params[:slow]
    Event.transaction do
      event = Event.lock.find(event_id)
      event.reservations.create!(name: "見本")
    end
  end
end

# DBを使わずに待つリクエストと、コネクションを返却せずに動き続けるスレッド
class SlowController < ActionController::Base
  def show = sleep(1.2) && head(:ok)

  def leak
    2.times do
      #region leak
      Thread.new do
        Event.connection.select_value("SELECT COUNT(*) FROM reservations")
        loop { sleep 60 }
      end
      #endregion
    end
    head :ok
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/slow", to: "slow#show"
  get "/leak", to: "slow#leak"
  post "/events/:event_id/reservations", to: "reservations#create"
end

# コネクションプールの状態を0.05秒ごとに記録する。
Thread.new do
  loop do
    File.write("stat.jsonl", "#{{ at: Time.now.to_f, stat: Event.connection_pool.stat }.to_json}\n", mode: "a")
    sleep 0.05
  end
end
use Clock
run EventsApp
