# frozen_string_literal: true

require_relative "defaults"
require_relative "../member_setup"

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
require_relative "create_guides"
require_relative "row_log"

DB = ActiveRecord::Base.lease_connection
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  change_table :events do |t|
    t.string :title, null: false
    t.datetime :starts_at, null: false
    t.datetime :ends_at, null: false
  end
end
Event.reset_column_information
CreateGuideAssignments.migrate(:up)
require_relative "models"

GUIDES = [[1, "西川", "星座"], [2, "岡田", "望遠鏡"], [3, "三浦", "天体写真"], [4, "藤田", "月の観察"]].freeze
EVENTS = [
  [7, "夜の天体観測会", "2027-08-21 19:00", "2027-08-21 21:00"],
  [8, "写真教室", "2027-08-28 13:00", "2027-08-28 15:00"]
].freeze
CHART = [9, "星図を読む会", "2027-08-22 18:00", "2027-08-22 20:00"].freeze

# この章で使うテーブルだけを空にして、IDを1から振り直す。
def empty_tables
  DB.truncate_tables(*(%w[guide_notices guide_assignments guides events accounts] & DB.tables))
end

def seed(events: EVENTS, guides: GUIDES)
  empty_tables
  Account.insert!({id: 4, email: "host@example.com", password_digest: "x"})
  events.each do |id, title, from, to|
    from, to = [from, to].map { Time.zone.parse(_1) }
    Event.insert!({id:, title:, starts_at: from, ends_at: to, closes_at: from - 25.hours, capacity: 3, organizer_id: 4})
  end
  guides.each { |id, name, specialty| Guide.insert!({id:, name:, specialty:, email: "guide#{id}@example.com"}) }
end
