# frozen_string_literal: true

module GuidesMustBeFree
  extend ActiveSupport::Concern
  included do
    #region event
    validate do
      guide_assignments.select(&:overlapping?).each do |assignment|
        errors.add(:base, "#{assignment.guide.name}さんの担当が重なっています")
      end
    end
    #endregion
  end
end

module Overlapping
  #region assignment
  def overlapping?
    others = guide.events.where.not(id: event_id)
    others.exists?(["starts_at < ? AND ends_at > ?", event.ends_at, event.starts_at])
  end
  #endregion
end
