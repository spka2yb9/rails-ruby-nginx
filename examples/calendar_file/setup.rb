# frozen_string_literal: true

# 第97章の「自分で書くか」の準備。イベントと、第94章の持ち物のお知らせを保存する。
require "bundler/setup"
require "active_record"
require "active_support/all"
require "active_support/testing/time_helpers"
require "icalendar"
require "json"
include ActiveSupport::Testing::TimeHelpers

Time.zone = "Asia/Tokyo"
ActiveRecord::Base.establish_connection(ENV.fetch("DATABASE_URL"))
ActiveRecord::Base.time_zone_aware_attributes = true
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table :events, force: true do |t|
    t.string :title, null: false
    t.datetime :starts_at, :ends_at, null: false
    t.datetime :called_off_at
    t.integer :lock_version, null: false, default: 0
    t.timestamps
  end
  create_table :announcements, force: true do |t|
    t.bigint :event_id, null: false
    t.string :body, null: false
  end
end

class Event < ActiveRecord::Base
  has_one :announcement
end
class Announcement < ActiveRecord::Base
  belongs_to :event
end

ROOT = __dir__
def at(month, day, hour, minute = 0) = Time.zone.local(2027, month, day, hour, minute)
