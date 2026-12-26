# frozen_string_literal: true

class Event
  #region event
  has_many :guide_assignments, -> { order(:position) }
  has_many :guides, through: :guide_assignments
  #endregion
  validates :title, presence: true
end

#region guide
class Guide < ApplicationRecord
  has_many :guide_assignments
  has_many :events, through: :guide_assignments
end
#endregion

#region assignment
class GuideAssignment < ApplicationRecord
  belongs_to :event
  belongs_to :guide
end
#endregion
