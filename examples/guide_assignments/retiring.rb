# frozen_string_literal: true

# 活動を終えた解説員の残し方を3つ用意する。
module Removed
  class Guide < ApplicationRecord
    has_many :guide_assignments, dependent: :destroy
    validates :email, uniqueness: true
    def retire! = destroy!
  end
end

module Hidden
  #region hidden
  class Guide < ApplicationRecord
    default_scope { where(deleted_at: nil) }
    #endregion
    has_many :guide_assignments
    validates :email, uniqueness: true
    def retire! = update!(deleted_at: Time.zone.parse("2027-04-30 18:00"))
  end
end

module Retired
  class Guide < ApplicationRecord
    has_many :guide_assignments
    validates :email, uniqueness: true
    #region retired
    scope :active, -> { where(retired_on: nil) }
    #endregion
    def retire! = update!(retired_on: "2027-04-30")
  end
end

RETIRING = {removed: Removed, hidden: Hidden, retired: Retired}.freeze
RETIRING.each_value do |space|
  space.module_eval <<~RUBY, __FILE__, __LINE__ + 1
    class Event < ApplicationRecord
      has_many :guide_assignments, -> { order(:position) }
      has_many :guides, through: :guide_assignments
    end

    class GuideAssignment < ApplicationRecord
      belongs_to :event
      belongs_to :guide
    end
  RUBY
end

# 活動を終えた後に開く3つの画面
SCREENS = {
  past: "event.guides.map(&:name)",
  pick: {removed: "Guide.order(:id).map(&:name)", hidden: "Guide.order(:id).map(&:name)", retired: "Guide.active.order(:id).map(&:name)"},
  again: <<~RUBY.chomp
    guide = Guide.new(name: "石川", specialty: "星座", email: "guide5@example.com")
    guide.save
    guide.errors.full_messages
  RUBY
}.freeze
