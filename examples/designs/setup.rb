# frozen_string_literal: true

# 第40章の記録用。第39章までのアプリに、集合場所のカラムと、通知を記録する送信先を追加する。
require_relative "../intake/setup"
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  add_column :events, :place, :string, null: false, default: "公園の東口"
  create_table :api_clients do |t|
    t.string :name, null: false
    t.string :token_digest, index: {unique: true}
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
  end
end
Event.reset_column_information
load File.join(__dir__, "../intake/gathered/booking_intake.rb")
%w[api_client base_controller].each { |f| require_relative "../public_api/#{f}" }

# 送信した通知を配列に記録する。
module Mailbox
  LETTERS = []
  def self.deliver(to:, text:) = LETTERS << [to[/\w+/], text]
end

MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  post "/api/v1/events/:event_id/reservations", to: "api/v1/reservations#create"
  post "/host/events/:event_id/kiosk", to: "host/kiosk_reservations#create"
end
MemberApp.routes.finalize!
