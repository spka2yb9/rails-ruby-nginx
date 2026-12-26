# frozen_string_literal: true

# 解説員を保存する場所を4つ用意し、同じ依頼を順番に試す。

module OneColumn
  class Guide < ActiveRecord::Base; end
  class Event < ActiveRecord::Base
    belongs_to :guide, optional: true
    def guides = [guide].compact
  end
end

module ThreeColumns
  class Guide < ActiveRecord::Base; end
  class Event < ActiveRecord::Base
    belongs_to :guide1, class_name: "Guide", optional: true
    belongs_to :guide2, class_name: "Guide", optional: true
    belongs_to :guide3, class_name: "Guide", optional: true
    def guides = [guide1, guide2, guide3].compact
  end
end

module EventColumn
  class Guide < ActiveRecord::Base
    belongs_to :event, optional: true
  end
  class Event < ActiveRecord::Base
    has_many :guides
  end
end

module JoinTable
  #region join
  class Event < ApplicationRecord
    has_many :guide_assignments
    has_many :guides, through: :guide_assignments
  end

  class Guide < ApplicationRecord
    has_many :guide_assignments
    has_many :events, through: :guide_assignments
  end

  class GuideAssignment < ApplicationRecord
    belongs_to :event
    belongs_to :guide
  end
  #endregion
end

# 節の1で使う、担当の行を position の順に並べるモデル
module Ordered
  Guide = ::Guide
  Event = ::Event
end

# 依頼を実行するコード。イベント7がevent、イベント8がphoto。
class Stage
  attr_reader :event, :photo, :nishikawa, :okada, :miura, :fujita

  def initialize(space)
    @space = space
    @event, @photo = [7, 8].map { |id| space::Event.find(id) }
    @nishikawa, @okada, @miura, @fujita = space::Guide.order(:id).first(4)
  end

  def play(code) = instance_eval(code)
  def pages = [7, 8].map { |id| @space::Event.find(id).guides.map(&:name) }
end

SAME = {
  three: "event.guides << [nishikawa, okada, miura]",
  both: "photo.guides << miura",
  fourth: "event.guides << fujita"
}.freeze
DESIGNS = {
  one: {
    space: OneColumn, add: ->(db) { db.add_reference :events, :guide, foreign_key: true }, drop: [:events, %i[guide]],
    tables: {"events" => %w[id title guide_id], "guides" => %w[id name]},
    code: {
      three: "event.update!(guide: nishikawa)\nevent.update!(guide: okada)\nevent.update!(guide: miura)",
      both: "photo.update!(guide: miura)", fourth: "event.update!(guide: fujita)"
    }
  },
  three: {
    space: ThreeColumns,
    add: ->(db) { 1.upto(3) { |n| db.add_reference :events, "guide#{n}", foreign_key: {to_table: :guides} } },
    drop: [:events, %i[guide1 guide2 guide3]],
    tables: {"events" => %w[id title guide1_id guide2_id guide3_id], "guides" => %w[id name]},
    code: {
      three: "event.update!(guide1: nishikawa, guide2: okada, guide3: miura)",
      both: "photo.update!(guide1: miura)", fourth: "event.update!(guide4: fujita)"
    }
  },
  back: {
    space: EventColumn, add: ->(db) { db.add_reference :guides, :event, foreign_key: true }, drop: [:guides, %i[event]],
    tables: {"events" => %w[id title], "guides" => %w[id name event_id]}, code: SAME
  },
  join: {
    space: JoinTable, add: ->(_) {}, drop: nil,
    tables: {"events" => %w[id title], "guides" => %w[id name], "guide_assignments" => %w[id event_id guide_id]},
    code: SAME
  }
}.freeze
