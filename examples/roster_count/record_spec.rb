# frozen_string_literal: true

require_relative "../member_setup"
require_relative "ways"

def bytes_sent = ActiveRecord::Base.lease_connection.select_rows("SHOW SESSION STATUS LIKE 'Bytes_sent'").dig(0, 1).to_i
# 実行したSQLと返された行数、送信されたバイト数、作成したモデルを数える。
def watch
  sqls, models = [], 0
  seen = lambda do |event|
    if event.name == "instantiation.active_record" then models += event.payload[:record_count]
    elsif event.payload[:name] != "SCHEMA" then sqls << {name: event.payload[:name], sql: event.payload[:sql].delete("`"), rows: event.payload[:row_count]}
    end
  end
  quiet = bytes_sent.then { |b| bytes_sent - b }
  before = bytes_sent
  value = ActiveSupport::Notifications.subscribed(seen, /\A(sql|instantiation)\.active_record\z/) { yield }
  {value:, sqls:, models:, bytes: bytes_sent - before - quiet}
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Event.lease_connection.select_value("SELECT VERSION()")}
NOTES = ["双眼鏡を借りたい", "双眼鏡を借りたい", nil, nil, "双眼鏡", "三脚を借りたい", "双眼鏡を借りたい", nil, "双眼鏡を借りたい", nil].freeze
# 件数と、イベントID
EVENTS = {10 => 7, 300 => 12, 5000 => 30}.freeze

RSpec.describe "貸し出す物を数える" do
  before(:all) do
    Account.insert_all!((1..5000).map { |n| {id: n, email: "member#{n}@example.com", password_digest: "x"} })
    EVENTS.each do |size, id|
      Event.insert!({id:, organizer_id: 1, closes_at: Time.utc(2027, 8, 20, 9), capacity: size})
      Reservation.insert_all!((1..size).map { |n| {event_id: id, account_id: n, name: "参加者#{n}", note: NOTES[(n - 1) % 10]} })
    end
    Reservation.where(event_id: 7).load # カラムの定義を調べるSQLを先に済ませる
  end

  it "画面と集計の方法と件数を変えて、読み込む量を比べる" do
    data[:runs] = EVENTS.map do |size, id|
      event = Event.find(id)
      result = %i[count list].to_h do |page|
        [page, %i[group load pluck].to_h do |way|
          [way, watch do
            roster = event.reservations.confirmed.load if page == :list
            LoanCounts.public_send(way, way == :load && roster || event.reservations.confirmed)
          end]
        end]
      end
      values = result.values.flat_map(&:values).map { |r| r.delete(:value) }
      expect(values.uniq.size).to eq 1
      {size:, **result, value: values.first.to_a}
    end
  end

  it "文字の比べ方が違うと、集計の結果も変わる" do
    Event.insert!({id: 8, organizer_id: 1, closes_at: Time.utc(2027, 8, 20, 9), capacity: 9})
    ["カメラを持参", "かめらを持参", "カメラを持参 "].each { |note| Reservation.create!(event_id: 8, account_id: 1, name: "参加者", note:) }
    scope = Reservation.where(event_id: 8)
    column = Reservation.columns_hash["note"]
    data[:collation] = {name: column.collation, group: LoanCounts.group(scope).to_a, load: LoanCounts.load(scope).to_a}
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
