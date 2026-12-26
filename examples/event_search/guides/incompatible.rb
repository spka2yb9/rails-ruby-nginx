# frozen_string_literal: true

#region keyword
def with_keyword(events, word)
  pattern = "%#{Event.sanitize_sql_like(word)}%"
  events.where("title LIKE ?", pattern)
        .or(events.joins(:guides).where("guides.name LIKE ?", pattern))
end
#endregion
