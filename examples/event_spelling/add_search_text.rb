# frozen_string_literal: true

#region migration
class AddSearchTextToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :search_text, :text, collation: "utf8mb4_bin"
  end
end
#endregion
