# frozen_string_literal: true

# 第102章で実行する例の準備。第99章までの予約アプリに、メールの送信とキャンセル待ちのテーブルを追加する。
require_relative "../booking_app/setup"
require "active_job"
require "action_mailer"
require "net/smtp"
require_relative "../idempotency/relay"
require_relative "../idempotency/delivery_service"
require_relative "../idempotency/dispatch"
require_relative "../confirmation_mail/mailer"
require_relative "migration"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

I18n.load_path << File.expand_path("../confirmation_mail/ja.yml", __dir__)
I18n.default_locale = :ja
ActionMailer::Base.prepend_view_path(File.expand_path("../confirmation_mail/views", __dir__))
ActionView::Base.include(Module.new { def reservation_url(r) = "https://events.example.com/reservations/#{r.id}" })
ActiveRecord::Schema.define do
  add_column :events, :title, :string
  add_column :events, :starts_at, :datetime
end
[AddWaitlist, AddUniqueWaitlistEntry].each { |m| m.new.migrate(:up) }
ActiveRecord::Base.lease_connection.schema_cache.clear!
[Event, Reservation, OutboundMessage].each(&:reset_column_information)

def at(month, day, hour, min = 0, sec = 0) = Time.zone.local(2027, month, day, hour, min, sec)

module Waitlist
  # 新しいバージョンのファイルを読み込む。variant は、比べるために一部のメソッドを置き換えるファイル。
  def self.load_app(variant = nil)
    Dir[File.join(__dir__, "app/**/*.rb")].sort.each { |f| load f }
    load File.join(__dir__, "variants/#{variant}.rb") if variant
  end

  def self.reset(capacity: 1, enabled: true)
    db = ActiveRecord::Base.lease_connection
    %w[outbound_messages booking_changes reservations waitlist_entries events].each do |table|
      db.execute("DELETE FROM #{table}")
      db.execute("ALTER TABLE #{table} AUTO_INCREMENT = 1")
    end
    Event.create!(id: 7, title: "夜の天体観測会", capacity:, organizer_id: 4, waitlist_enabled: enabled,
                  starts_at: at(8, 21, 19), closes_at: at(8, 20, 18))
  end
end
