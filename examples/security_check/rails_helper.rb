# frozen_string_literal: true

# アクセス権のテストの準備。テストデータのIDは、すべて1にそろえる。
require_relative "boot"
require "rspec/rails"
require File.join(ENV.fetch("APP_ROOT"), "spec/support/access_helpers")

PASSWORD = ENV.fetch("LAB_LOGIN")
Event.find_or_create_by!(id: 1) { it.assign_attributes(organizer_id: 4, title: "星座の観察会", capacity: 3) }
RosterImport.where(id: 1).update_all(event_id: 1)
RSpec.configure { it.include AccessHelpers, type: :request }
