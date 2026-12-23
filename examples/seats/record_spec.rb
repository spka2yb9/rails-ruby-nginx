# frozen_string_literal: true

require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :events, :title, :string, null: false, default: ""
  add_column :events, :reservations_count, :integer, null: false, default: 0
end
Event.reset_column_information
SEATS = File.join(__dir__, "seats.rb")
require SEATS

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  get "/events/:event_id/roster", to: "reservations#roster"
  post "/events/:event_id/reservations", to: "bookings#create"
  post "/reservations/:id/cancel", to: "reservations#cancel"
end

# 予約の件数を events のカラムに保存する counter_cache を試すためのモデル。
class CountedReservation < ActiveRecord::Base
  self.table_name = "reservations"
  belongs_to :event, counter_cache: :reservations_count
end

PASSWORD = SecureRandom.hex(20)
PEOPLE = {"伊藤" => "ito", "青木 葵" => "aoki", "森" => "mori", "高橋" => "takahashi", "佐藤" => "sato", "主催者" => "host"}
PEOPLE.each_value.with_index(1) { |name, id| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
EVENTS = [[7, "夜の天体観測会", 3], [8, "はじめての写真教室", 6], [9, "星図を読む会", 10]]

COUNTS = {
  each: <<~RUBY,
    Event.order(:id).to_h { |event|
      booked = event.reservations.confirmed
      [event.id, booked.count]
    }
  RUBY
  group: <<~RUBY,
    counts = Reservation.confirmed
      .group(:event_id).count
    Event.order(:id).to_h { |event|
      [event.id, counts.fetch(event.id, 0)]
    }
  RUBY
  where: <<~RUBY,
    Event.left_joins(:reservations)
      .merge(Reservation.confirmed)
      .group(:id).count("reservations.id")
  RUBY
  on: <<~RUBY
    Event.left_joins(:confirmed_reservations)
      .group(:id).count("reservations.id")
  RUBY
}

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        queries: [], counts: [], counter: [], judgements: {}}

RSpec.describe "空席数の数え方を決める", order: :defined do
  before do
    [Login, BookingChange, Reservation, Event].each(&:delete_all)
    EVENTS.each { |id, title, capacity| Event.create!(id:, title:, capacity:, organizer_id: 6, closes_at: 1.year.from_now) }
    [[7, 2, "青木 葵", "cancelled"], [7, 1, "伊藤", "confirmed"], [7, 2, "青木 葵", "confirmed"], [8, 1, "伊藤", "confirmed"]]
      .each.with_index(1) { |(event_id, account_id, name, status), id| Reservation.create!(id:, event_id:, account_id:, name:, status:) }
  end

  def capture
    sent = []
    listen = ->(*, payload) do
      next if %w[SCHEMA TRANSACTION].include?(payload[:name])
      values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
      sent << payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
    end
    result = ActiveSupport::Notifications.subscribed(listen, "sql.active_record") { yield }
    [result, sent]
  end

  it "実習と同じSQLをMySQLで実行する" do
    %w[booked cancelled].each { |action| BookingChange.create!(reservation_id: 1, actor_id: 2, action:) }
    %w[booked renamed].each { |action| BookingChange.create!(reservation_id: 2, actor_id: 1, action:) }
    BookingChange.create!(reservation_id: 3, actor_id: 2, action: "booked")
    BookingChange.create!(reservation_id: 4, actor_id: 1, action: "booked")
    data[:queries] = JSON.parse(File.read(File.join(__dir__, "queries.json"))).map do |query|
      result = ActiveRecord::Base.lease_connection.select_all(query["sql"].delete(";"))
      {label: query["label"], columns: result.columns, rows: result.rows}
    end
    left = data[:queries].filter_map { |q| [q[:label], q[:rows].map(&:last)] if q[:columns].last == "remaining" }.to_h
    expect(left).to eq({"すべての予約を引く" => [0, 5, 10], "WHEREで予約中に絞り込む" => [1, 5], "ONで予約中に絞り込む" => [1, 5, 10],
                        "変更履歴も結合する" => [0, 5, 10], "重複を除いて数える" => [1, 5, 10]})
  end

  [3, 30].each do |events|
    COUNTS.each do |name, code|
      it "イベント#{events}件の予約人数を #{name} の書き方で数える" do
        (events-3).times { |i| Event.create!(id: 10+i, title: "追加のイベント", capacity: 5, organizer_id: 6, closes_at: 1.year.from_now) }
        result, sql = capture { eval(code) }
        full = Event.order(:id).to_h { |e| [e.id, e.reservations.confirmed.count] }
        name == :where ? expect(result).to(eq(7 => 2, 8 => 1)) : expect(result).to(eq(full))
        expect(sql.size).to eq({each: events+1, group: 2, where: 1, on: 1}[name])
        data[:counts] << {name:, events:, code: code.strip, result: result.to_a, total: sql.size, sql: sql.first(4)}
      end
    end
  end

  it "予約の件数をイベントのカラムに保存する" do
    event = Event.find(9)
    note = ->(label) do
      data[:counter] << {label:, saved: event.reload.reservations_count, confirmed: event.reservations.confirmed.count}
    end
    tickets = [1, 2, 3].map { |id| CountedReservation.create!(event:, account_id: id, name: "参加者") }
    note.call("3人が予約した")
    tickets[0].update!(status: "cancelled")
    note.call("1人の status を cancelled に更新した")
    tickets[1].destroy!
    note.call("別の1人のレコードを destroy で削除した")
    expect(data[:counter].map { |c| c.values_at(:saved, :confirmed) }).to eq([[3, 3], [3, 2], [2, 1]])
  end

  {"==" => 303, ">=" => 409}.each do |operator, last|
    it "定員と予約人数を #{operator} で比較して受け付ける" do
      source = File.read(SEATS)
      expect(source.scan("count >= capacity").size).to eq(1)
      Event.class_eval(source[/  def full\?.*?\n  end/m].sub(">=", operator))
      sessions = PEOPLE.to_h do |name, login|
        client = ActionDispatch::Integration::Session.new(MemberApp)
        client.https!
        client.get "/form"
        client.post "/login", params: {email: "#{login}@example.test", password: PASSWORD, authenticity_token: client.response.body}
        expect(client.response.status).to eq(204)
        client.get "/form"
        [name, [client, client.response.body]]
      end
      event = Event.find(7)
      steps = []
      note = ->(who, action, status = nil) do
        host = sessions["主催者"].first
        host.get "/events/7/roster"
        roster = host.response.parsed_body.map(&:last)
        steps << {who:, action:, status:, roster:, capacity: event.reload.capacity, remaining: event.remaining}
      end
      send = ->(who, path, action, params = {}) do
        client, token = sessions[who]
        client.post path, params: params.merge(authenticity_token: token)
        note.call(who, action, client.response.status)
      end
      apply = ->(who) { send.call(who, "/events/7/reservations", "申し込む", {reservation: {name: who}}) }

      note.call(nil, "申し込み前")
      apply.call("森")
      apply.call("高橋")
      send.call("伊藤", "/reservations/2/cancel", "キャンセルする")
      apply.call("高橋")
      event.update!(capacity: 2)
      note.call("主催者", "会場を変更し、定員を2人に減らす")
      apply.call("佐藤")

      expect(steps.map { |s| s[:status] }).to eq([nil, 303, 409, 204, 303, nil, last])
      #region matches
      # 定員を減らす前は、どの時点でも名簿の人数と残席数の合計が定員と一致する。
      steps.first(5).each do |step|
        expect(step[:roster].size + step[:remaining]).to eq(step[:capacity])
      end
      #endregion
      expect(steps[5]).to include(remaining: 0, capacity: 2)
      expect(steps[5][:roster].size).to eq(3)
      data[:judgements][operator] = steps
    ensure
      load SEATS
    end
  end

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data[:queries].any? && data[:counts].size == 8 && data[:counter].size == 3 && data[:judgements].size == 2
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data)+"\n")
  end
end
