# frozen_string_literal: true

#region migration
class CreateSearchLogs < ActiveRecord::Migration[8.1]
  def up
    months = (0..12).map { |n| Date.new(2026, 7).next_month(n) }
    execute <<~SQL
      CREATE TABLE search_logs (
        id BIGINT NOT NULL AUTO_INCREMENT,
        words VARCHAR(255) NOT NULL,
        hits INT NOT NULL,
        created_at DATETIME(6) NOT NULL,
        PRIMARY KEY (id, created_at)
      )
      PARTITION BY RANGE COLUMNS (created_at) (
        #{months.map { |month| SearchLogPartitions.define(month) }.join(",\n  ")}
      )
    SQL
  end

  def down = drop_table(:search_logs)
end
#endregion
