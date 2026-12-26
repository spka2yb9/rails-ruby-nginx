# frozen_string_literal: true

#region keyword
def with_keyword(events, word)
  pattern = "%#{Event.sanitize_sql_like(word)}%"
  events.joins(:guides)
        .where("events.title LIKE :p OR guides.name LIKE :p", p: pattern)
end
#endregion
