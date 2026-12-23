# frozen_string_literal: true

require "rails"
require "action_controller/railtie"
require "active_record"
require "action_dispatch/testing/integration"
require "rspec"
require "json"
require "timeout"
require_relative "save_trace"

# 実行記録を作るために用意した空のデータベースでだけ実行する。既存のテーブルは削除しない。
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
db = ActiveRecord::Base.lease_connection
abort "実行記録を作るときは空のデータベースを使ってください" unless db.tables.empty?
ActiveRecord::Schema.define do
  #region events
  create_table :events do |t|
    t.string :title, null: false
    t.string :schedule, null: false
    t.integer :capacity, null: false
  end
  #endregion
  #region reservations
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.string :name, null: false
    t.string :note
  end
  #endregion
end

#region models
class Event < ActiveRecord::Base
  has_many :reservations
end

class Reservation < ActiveRecord::Base
  belongs_to :event
  validates :name, presence: true
end
#endregion

class ReservationsController < ActionController::Base
  #region save
  def create
    event = Event.find(params[:event_id])
    reservation = event.reservations.build(params.expect(reservation: [:name]))
    if reservation.save
      redirect_to "/reservations/#{reservation.id}", status: :see_other
    else
      render plain: "名前を入力してください", status: 422
    end
  end

  def show
    reservation = Reservation.find(params[:id])
    render plain: "予約番号 #{reservation.id}　#{reservation.name}"
  end
  #endregion
end

ROUTES = ActionDispatch::Routing::RouteSet.new
ROUTES.draw do
  post "/events/:event_id/reservations", to: "reservations#create"
  get "/reservations/:id", to: "reservations#show"
end

def rows
  Reservation.order(:id).pluck(:id, :event_id, :name)
end

def record_sql(log)
  subscriber = lambda do |*args|
    event = ActiveSupport::Notifications::Event.new(*args)
    sql = event.payload[:sql]
    next unless sql.match?(/\A(BEGIN|COMMIT|INSERT|SELECT .* FROM `(events|reservations)`)/i)
    log << { connection: Thread.current[:client], sql: sql.delete("`"), ms: event.duration.round(2) }
  end
  ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record") { yield }
end

Event.create!(id: 7, title: "夜の天体観測会", schedule: "8月21日 19:00〜21:00", capacity: 2)
Event.create!(id: 8, title: "星空写真教室", schedule: "8月28日 18:00〜20:00", capacity: 6)
DATASET = {
  ruby: RUBY_VERSION, rails: Rails.version, mysql: db.select_value("SELECT VERSION()"),
  isolation: db.select_value("SELECT @@transaction_isolation"),
  rspec: RSpec::Core::Version::STRING, date: Date.today.iso8601,
  save_definitions: save_definitions
}

# 2つの接続の実行順を固定するため、件数を読み取った直後で待機し、テストから再開させる。
def apply(name, lock, ready, resume)
  Thread.current[:client] = name
  ActiveRecord::Base.connection_pool.with_connection do
    Event.transaction do
      ready << :start
      event = (lock ? Event.lock : Event).find(7)
      count = event.reservations.count
      ready << count
      resume.pop
      event.reservations.create!(name: name) if count < event.capacity
    end
  end
end

RSpec.describe "天体観測会の予約", order: :defined do
  let(:http) { ActionDispatch::Integration::Session.new(ROUTES) }
  let(:path) { "/events/7/reservations" }

  it "名前が空欄なら保存しない" do
    sql = []
    trace = trace_save do
      record_sql(sql) do
        expect { http.post path, params: {reservation: {name: ""}} }.not_to change(Reservation, :count)
      end
    end
    expect(http.response.status).to eq(422)
    expect(trace[:calls].last).to eq("ActiveRecord::Validations")
    expect(trace[:returns].first).to eq(owner: "ActiveRecord::Validations", value: false)
    expect(trace[:calls]).not_to include("ActiveRecord::Persistence")
    expect(sql.map { |entry| entry[:sql] }.join).not_to include("INSERT")
    DATASET[:blank] = {post: http.response.status, body: http.response.body, sql: sql, rows: rows, trace: trace}
  end

  it "1件保存した後、確認画面を再読み込みしても予約は増えない" do
    sql = []
    trace = trace_save do
      record_sql(sql) do
        #region request
        expect {
          http.post path, params: {reservation: {name: "青木 葵"}}
        }.to change(Reservation, :count).by(1)
        expect(http.response.status).to eq(303)
        location = http.response.location
        expect {
          http.get location
          http.get location
        }.not_to change(Reservation, :count)
        expect(http.response.status).to eq(200)
        #endregion
        DATASET[:success] = {post: 303, location: URI(location).path, get: http.response.status,
                             body: http.response.body, sql: sql}
      end
    end
    expect(trace[:calls]).to eq(DATASET[:save_definitions].map { |definition| definition[:owner] })
    expect(trace[:returns].first).to eq(owner: "ActiveRecord::Persistence", value: true)
    DATASET[:success][:trace] = trace
    DATASET[:success][:rows] = rows
    expect(rows).to eq([[1, 7, "青木 葵"]])
  end

  [false, true].each do |locked|
    it "2つの接続が最後の1席に同時に申し込む（行ロック#{locked ? 'あり' : 'なし'}）" do
      Reservation.where.not(id: 1).delete_all
      log = []
      a, b, go_a, go_b = Array.new(4) { Queue.new }
      record_sql(log) do
        Timeout.timeout(10) do
          first = Thread.new { apply("伊藤", locked, a, go_a) }
          expect(a.pop).to eq(:start)
          expect(a.pop).to eq(1)
          second = Thread.new { apply("森", locked, b, go_b) }
          expect(b.pop).to eq(:start)
          if locked
            sleep 0.15
            expect(b).to be_empty
          else
            expect(b.pop).to eq(1)
          end
          go_a << true
          first.value
          expect(b.pop).to eq(2) if locked
          go_b << true
          second.value
        ensure
          go_a << true
          go_b << true
        end
      end
      expect(rows.size).to eq(locked ? 2 : 3)
      if locked
        expect(log.find { |entry| entry[:connection] == "森" && entry[:sql].include?("FOR UPDATE") }[:ms]).to be > 90
      end
      DATASET[locked ? :locked : :unsafe] = {sql: log, rows: rows}
    end
  end

end

require_relative "foundations"

# 失敗したテストがある場合は、前回の実行記録を上書きしない。
RSpec.configure do |config|
  config.after(:suite) do
    examples = RSpec.world.all_examples
    next unless examples.all? { |example| example.execution_result.status == :passed }
    next unless %i[locked unsafe success blank routes specs lookup correction roster].all? { |key| DATASET.key?(key) }
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(DATASET) + "\n")
  end
end
