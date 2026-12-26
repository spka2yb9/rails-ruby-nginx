# frozen_string_literal: true

# 第98〜104章で実行する例の共通の準備。第58章までのカラムとテーブルを、第16章のアプリに追加する。
# 一般的なRailsアプリと同じように、member_service.rb のモデルにも ApplicationRecord を継承させる。
service = File.expand_path("../member_service.rb", __dir__)
$LOADED_FEATURES << service
require_relative "../member_setup"
class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
eval(File.read(service).gsub("ActiveRecord::Base", "ApplicationRecord"), TOPLEVEL_BINDING, service)
require_relative "../duplicates/migrations"
ActiveRecord::Schema.verbose = ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  add_column :reservations, :source, :string, null: false, default: "web"
  add_column :reservations, :held_until, :datetime
  add_column :events, :paused, :boolean, null: false, default: false
end
[AddConfirmedAccountIdToReservations, AddUniqueBookingToReservations].each { |change| change.new.migrate(:up) }
# 一般的なRailsアプリと同じように、日時を config.time_zone の時刻に変換する。
ActiveRecord::Base.time_zone_aware_attributes = true
[Event, Reservation].each(&:reset_column_information)
require_relative "../outbox/outbound_message"
OutboxTable.create
RSpec.configure { |c| c.expect_with(:rspec) { |e| e.max_formatted_output_length = nil } }

module BookingApp
  ROOT = __dir__
  MODELS = "app/{models,helpers}/*.rb"
  VERSIONS = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
              mysql: ActiveRecord::Base.connection.select_value("SELECT VERSION()")}.freeze

  # 会員IDは、1 伊藤、2 青木 葵、3 森、4 主催者。5以降は名前を付けない参加者。
  def self.accounts(last = 5)
    (1..last).each { |id| Account.insert({id:, email: "guest#{id}@example.test", password_digest: "-"}) }
  end
end
