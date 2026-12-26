# frozen_string_literal: true

#region migration
class AddWordsIndexToEvents < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL
      CREATE FULLTEXT INDEX index_events_on_words
      ON events (title, description) WITH PARSER ngram
    SQL
  end

  def down
    remove_index :events, name: "index_events_on_words"
  end
end
#endregion
