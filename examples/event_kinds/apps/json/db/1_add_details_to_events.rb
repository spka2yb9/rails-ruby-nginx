# frozen_string_literal: true

class AddDetailsToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :kind, :string, null: false, default: "venue"
    add_column :events, :details, :json, null: false
    add_check_constraint :events, "kind IN ('venue', 'online')", name: "events_kind"
  end
end
