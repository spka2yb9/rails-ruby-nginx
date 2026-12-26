# frozen_string_literal: true

#region fields
class EventSearch
  include ActiveModel::Model
  include ActiveModel::Attributes

  SORTS = {
    "soon" => { starts_at: :asc },
    "late" => { starts_at: :desc },
    "title" => { title: :asc }
  }.freeze

  attribute :q, :string
  attribute :kind, :string
  attribute :from, :date
  attribute :to, :date
  attribute :vacant, :boolean
  attribute :sort, :string
  #endregion

  #region results
  def results(events)
    events = events.where(kind:) if kind.present?
    events = events.where(starts_at: from.in_time_zone..) if from
    events = events.where(starts_at: ...to.next_day.in_time_zone) if to
    events = events.vacant if vacant
    events = with_keyword(events) if q.present?
    events.order(SORTS.fetch(sort, SORTS["soon"]), :id)
  end

  private

  def with_keyword(events)
    pattern = "%#{Event.sanitize_sql_like(q)}%"
    guided = GuideAssignment.joins(:guide).merge(Guide.named(q)).select(:event_id)
    events.where("title LIKE ?", pattern).or(events.where(id: guided))
  end
end
#endregion
