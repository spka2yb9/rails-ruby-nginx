# frozen_string_literal: true

# has_many の書き方だけが違うモデルを用意し、解説員の担当が重なるかを調べる。
ASSOCIATIONS = {
  plain: "has_many :guide_assignments",
  key: "has_many :guide_assignments, foreign_key: :event_id",
  inverse: "has_many :guide_assignments, foreign_key: :event_id, inverse_of: :event"
}.freeze
OVERLAPS = ASSOCIATIONS.to_h do |name, association|
  space = Object.const_set("Overlap#{name.to_s.camelize}", Module.new)
  space.module_eval <<~RUBY, __FILE__, __LINE__ + 1
    class Event < ApplicationRecord
      #{association}
      include GuidesMustBeFree
    end

    class Guide < ApplicationRecord
      has_many :guide_assignments
      has_many :events, through: :guide_assignments
    end

    class GuideAssignment < ApplicationRecord
      belongs_to :event
      belongs_to :guide
      include Overlapping
    end
  RUBY
  [name, space]
end

# 3つの操作。DETAILS は、結果に関係しないカラムの値。
MOVE = <<~RUBY
  event.starts_at = Time.zone.local(2027, 8, 22, 19)
  event.ends_at = Time.zone.local(2027, 8, 22, 21)
  event.save
RUBY
LIST = "event.guide_assignments.map { |assignment| assignment.event.title }\n"
CREATE = <<~RUBY
  event = Event.new(title: "月を見る会", **DETAILS)
  event.guide_assignments.build(guide: nishikawa)
  event.save
RUBY
DETAILS = {
  starts_at: Time.zone.local(2027, 9, 4, 19), ends_at: Time.zone.local(2027, 9, 4, 20, 30),
  closes_at: Time.zone.local(2027, 9, 3, 18), capacity: 10, organizer_id: 4
}.freeze
