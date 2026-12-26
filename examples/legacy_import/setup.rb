# frozen_string_literal: true

# 第92章のアプリに、里山クラブと、前のシステムから移した行を残すテーブルを追加する。
require_relative "../tenants/setup"
require_relative "../tenants/app/models/organization"
require_relative "db/create_legacy_rows"
require_relative "lib/legacy_import"
require_relative "old_system"

ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  add_column :events, :starts_at, :datetime
  add_column :reservations, :source, :string, null: false, default: "web"
  # 第70章で、メモのカラムを借りる物を保存するカラムに置き換えた。
  remove_column :reservations, :note
  add_column :reservations, :loan_item, :string
  # 第38章と同じ、1人が1つのイベントに1件だけ予約できるようにするユニークインデックス。
  add_column :reservations, :confirmed_account_id, :virtual, type: :bigint,
    as: "CASE WHEN status = 'confirmed' THEN account_id END"
  add_index :reservations, [:event_id, :confirmed_account_id], unique: true
end
CreateLegacyRows.migrate(:up)
[Event, Reservation].each(&:reset_column_information)

module Satoyama
  module_function

  # 団体3が里山クラブ、会員10がその担当者。ほかの2つの団体のデータは第92章と同じ。
  def reset
    LegacyRow.delete_all
    Tables.reset
    Account.where(id: 10..).delete_all
    organization = Organization.create!(id: 3, name: "里山クラブ")
    Membership.create!(organization:, account: Account.create!(id: 10, email: "satoyama@example.test", password: PASSWORD))
    organization
  end

  # 里山クラブ以外のデータ。移行と、やり直しの前後で同じかどうかを比べる。
  def others(organization)
    own = Event.where(organization_id: organization.id).select(:id)
    {events: Event.where.not(organization_id: organization.id).order(:id).map(&:attributes),
     reservations: Reservation.where.not(event_id: own).order(:id).map(&:attributes),
     accounts: Account.where(id: ..10).order(:id).map(&:attributes)}
  end
end
