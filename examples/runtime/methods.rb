require_relative "database"

# ほかの組み合わせで定義したメソッドが残らないように、宣言の組み合わせごとに別のプロセスで実行する。
module ForRoster
  extend ActiveSupport::Concern

  included do
    scope :confirmed, -> { where(status: "confirmed") }
  end
end

class Event < ActiveRecord::Base
  has_many :reservations if ARGV.include?("many")
end

class Reservation < ActiveRecord::Base
  belongs_to :event if ARGV.include?("one")
  scope :confirmed, -> { where(status: "confirmed") } if ARGV.include?("direct")
  include ForRoster if ARGV.include?("concern")
end

def origin(method)
  file, line = method.source_location
  {owner: method.owner.to_s, file: file.split("/lib/").last, line:,
   source: File.readlines(file).fetch(line-1).strip}
end

def probe(receiver = nil, name = nil)
  log = []
  listen = ->(*args) do
    data = args.last
    log << data.fetch(:sql).delete("`") if data[:name] != "SCHEMA" && data[:sql].start_with?("SELECT")
  end
  available = receiver && receiver.respond_to?(name)
  value = missing = nil
  ActiveSupport::Notifications.subscribed(listen, "sql.active_record") do
    begin
      value = yield
    rescue NoMethodError => e
      raise unless [:reservations, :confirmed, :reservation_ids, :event].include?(e.name)
      missing = e.name
    end
  end
  method = origin(receiver.method(name)) if available
  {value:, missing:, method:, sql: log}
end

ActiveRecord::Base.uncached do
  event = Event.find(7)
  reservation = Reservation.find(2)
  reflection = Event.reflect_on_association(:reservations)
  output = {
    many: ARGV.include?("many"), one: ARGV.include?("one"),
    scope: ARGV.find { |v| %w[direct concern].include?(v) } || "none",
    reflection: reflection && {macro: reflection.macro, name: reflection.class_name, key: reflection.foreign_key},
    access: probe(event, :reservations) { event.reservations.class.name },
    ids: probe(event, :reservation_ids) { event.reservation_ids.sort },
    parent: probe(reservation, :event) { reservation.event.id },
    all: probe(Reservation, :confirmed) { Reservation.confirmed.order(:id).ids },
    roster: probe { event.reservations.confirmed.order(:id).ids },
    included: Reservation.ancestors.include?(ForRoster),
    has_many: origin(Event.method(:has_many)),
    scope_method: origin(Reservation.method(:scope))
  }
  puts JSON.generate(output)
end
