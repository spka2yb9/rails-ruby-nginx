# frozen_string_literal: true

require_relative "../measure_app/app"
require "solid_cache"
EventsApp.config.cache_store = :solid_cache_store
EventsApp.initialize!

ActiveRecord::Schema.verbose = false
load "#{Gem.loaded_specs["solid_cache"].full_gem_path}/lib/generators/solid_cache/install/templates/db/cache_schema.rb"
LabTables.create
LabTables.fill(members: 320)
Reservation.insert_all!(Array.new(299) { |i| {event_id: 12, account_id: i + 2, name: "参加者#{i + 1}", created_at: Time.current} })
event = Event.find(12)
def roster_of(event)
  event.reservations.confirmed.order(:id).map { |r| "<tr><td>#{r.id}</td><td>#{r.name}</td><td>確定</td><td>#{"-" * 270}</td></tr>" }.join("\n")
end
roster = roster_of(event)

def median(times = 500)
  sorted = Array.new(times + 50) do
    start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    yield
    Process.clock_gettime(Process::CLOCK_MONOTONIC) - start
  end.drop(50).sort
  (sorted[times / 2] * 1000).round(2)
end
def sql
  seen = []
  watcher = ActiveSupport::Notifications.subscribe("sql.active_record") { |*, p| seen << p[:sql] unless p[:name] == "SCHEMA" }
  yield
  seen.map { |s| s[/\A\w+(?: \w+)*?(?= INTO| `|\z)|\A\w+/] }
ensure
  ActiveSupport::Notifications.unsubscribe(watcher)
end

stores = {redis: ActiveSupport::Cache.lookup_store(:redis_cache_store, url: ENV.fetch("REDIS_URL")), solid: Rails.cache}
values = {seats: 1, roster:}
stores.each_value { |store| values.each { |key, value| store.write(key, value) } }
raise "保存できませんでした" unless stores.values.all? { |store| store.read(:seats) == 1 && store.read(:roster) == roster }

# 順番の影響を受けないように、交互に3回測り、中央の値を使う。
jobs = stores.flat_map { |name, store| values.keys.map { |key| [[name, key], -> { store.read(key) }] } }
jobs << [[:none, :seats], -> { event.capacity - event.reservations.confirmed.count }] << [[:none, :roster], -> { roster_of(event) }]
milliseconds = Array.new(3) { jobs.to_h { |id, job| [id, median(&job)] } }
records = {
  roster_bytes: roster.bytesize,
  read: jobs.map(&:first).group_by(&:first).transform_values { |ids| ids.to_h { |id| [id.last, milliseconds.map { |m| m[id] }.sort[1]] } },
  sql: {read: sql { stores[:solid].read(:seats) }, write: sql { stores[:solid].write(:seats, 2) }}
}
File.write("#{__dir__}/records.json", JSON.pretty_generate(records) + "\n")
puts JSON.pretty_generate(records), milliseconds.inspect
