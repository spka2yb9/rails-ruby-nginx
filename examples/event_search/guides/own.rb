# frozen_string_literal: true

#region keyword
def with_keyword(events, word)
  pattern = "%#{Event.sanitize_sql_like(word)}%"
  guided = GuideAssignment.joins(:guide).merge(Guide.named(word)).select(:event_id)
  events.where("title LIKE ?", pattern).or(events.where(id: guided))
end
#endregion
