# frozen_string_literal: true

# 同じ処理を、1台のDBと、2台に分けたDBで実行する。
ENV["RAILS_ENV"] = "production"
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require "mysql2"

shared = {"adapter" => "mysql2", "host" => "127.0.0.1", "username" => "root", "password" => ENV.fetch("LAB_PASSWORD"), "encoding" => "utf8mb4"}
ports = {"single" => "LAB_PORT", "shard_one" => "LAB_PORT", "shard_two" => "SECOND_PORT"}.transform_values { |name| ENV.fetch(name).to_i }
ports.each { |name, port| Mysql2::Client.new(shared.except("adapter").merge("port" => port).symbolize_keys).query("CREATE DATABASE events_#{name}") }
ActiveRecord::Base.configurations = {"production" => ports.to_h { |name, port| [name, shared.merge("port" => port, "database" => "events_#{name}")] }}
require_relative "application_record"
SHARDS = {one: {writing: :shard_one}, two: {writing: :shard_two}}.freeze
ApplicationRecord.connects_to shards: SHARDS.merge(single: {writing: :single})

class Account < ApplicationRecord
  has_many :reservations
end
class Event < ApplicationRecord
  has_many :reservations
end
class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
end
class BookingChange < ApplicationRecord
  belongs_to :reservation
end
require_relative "transfer"

def on(shard, &) = ActiveRecord::Base.connected_to(shard:, role: :writing, &)
def failed
  yield
  "成功"
rescue ActiveRecord::ActiveRecordError => e
  e.class.name
end
ActiveRecord::Schema.verbose = false
%i[single one two].each do |shard|
  on(shard) do
    ActiveRecord::Schema.define do
      create_table(:accounts) { |t| t.string :name, null: false; t.string :email, null: false, index: {unique: true} }
      create_table(:events) { |t| t.string :title, null: false; t.integer :capacity, null: false, default: 30 }
      create_table(:reservations) { |t| t.references :event, null: false, foreign_key: true; t.references :account, null: false, foreign_key: true; t.string :status, null: false, default: "confirmed" }
      create_table(:booking_changes) { |t| t.references :reservation, null: false, foreign_key: true; t.string :action, null: false, limit: 4 }
    end
  end
end

# 1台目は天体観測会の団体、2台目は写真教室の団体のデータ。1台のDBには両方を保存する。
people = {one: ["伊藤", "ito@example.test"], two: ["森", "mori@example.test"]}
titles = {one: "夜の天体観測会", two: "写真教室"}
people.each { |shard, (name, email)| [shard, :single].each { |s| on(s) { Account.create!(name:, email:) } } }
titles.each { |shard, title| [shard, :single].each { |s| on(s) { Event.create!(title:) } } }
data = {rails: ActiveRecord.version.to_s, mysql: on(:one) { ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()") }}

# 両方のイベントに1件ずつ予約する。
ids = lambda do |pairs|
  pairs.map { |shard, title| on(shard) { Event.find_by!(title:).then { |event| event.reservations.create!(account: Account.first).id } } }
end
data[:ids] = {single: ids.([[:single, titles[:one]], [:single, titles[:two]]]), sharded: ids.([[:one, titles[:one]], [:two, titles[:two]]])}

# 伊藤さんが、もう一方の団体のイベントのために同じメールアドレスで会員登録する。
again = -> { Account.create!(name: "伊藤", email: "ito@example.test") }
data[:email] = {single: on(:single) { failed(&again) }, sharded: on(:two) { failed(&again) }}

# 伊藤さんの会員IDを使って、写真教室に予約する。
booked = lambda do |from, to|
  id = on(from) { Account.find_by!(email: "ito@example.test").id }
  on(to) { Event.find_by!(title: titles[:two]).reservations.create!(account_id: id).reload.account.name }
end
data[:account] = {single: booked.(:single, :single), sharded: booked.(:one, :two)}

# 全体の件数。記録用に加えた single を外し、2台だけに戻してから数える。
data[:count] = {single: on(:single) { Reservation.count }}
ApplicationRecord.connects_to shards: SHARDS
data[:count][:each] = ApplicationRecord.connected_to_all_shards(role: :writing) { Reservation.count }
ApplicationRecord.connects_to shards: SHARDS.merge(single: {writing: :single})

# 途中で失敗したイベントの変更。履歴の追加がエラーになるように、action のカラムは4文字までにしてある。
transfer = lambda do |from, to|
  ticket = on(from) { Event.find_by!(title: titles[:one]).reservations.create!(account: Account.first) }
  booking = on(to) { {event_id: Event.find_by!(title: titles[:two]).id, account_id: Account.first.id} }
  before = on(to) { Reservation.count }
  error = failed { Transfer.call(ticket, booking, from:, to:) }
  {error:, ticket: on(from) { ticket.reload.status }, added: on(to) { Reservation.count } - before}
end
data[:transfer] = {single: transfer.(:single, :single), sharded: transfer.(:one, :two)}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts JSON.pretty_generate(data)
