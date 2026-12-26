# frozen_string_literal: true

class GuideNotice < ApplicationRecord; end

module NoticeAfterDestroy
  extend ActiveSupport::Concern
  included do
    #region notice
    after_destroy do
      GuideNotice.create!(guide_id: guide_id, body: "担当がなくなりました")
    end
    #endregion
  end
end

# dependent だけが違うモデルを用意する。担当の行が削除されると、解説員への連絡を1件作る。
OPTIONS = {
  none: "", destroy: ", dependent: :destroy", delete_all: ", dependent: :delete_all",
  nullify: ", dependent: :nullify", restrict: ", dependent: :restrict_with_error"
}.freeze
SPACES = OPTIONS.to_h do |name, option|
  space = Object.const_set("Dependent#{name.to_s.camelize}", Module.new)
  space.module_eval <<~RUBY, __FILE__, __LINE__ + 1
    class Event < ApplicationRecord
      has_many :guide_assignments#{option}
    end

    class GuideAssignment < ApplicationRecord
      belongs_to :event
      include NoticeAfterDestroy
    end
  RUBY
  [name, space]
end

# 子の行をジョブで削除する設定。ジョブは、親の行を削除した後に実行される。
require "active_job"
ActiveJob::Base.queue_adapter = :test
ActiveJob::Base.logger = nil
module DependentDestroyAsync
  class Event < ApplicationRecord
    has_many :guide_assignments, dependent: :destroy_async
  end

  class GuideAssignment < ApplicationRecord
    belongs_to :event
  end
end

FOREIGN_KEYS = {
  restrict: ->(db) { db.add_foreign_key :guide_assignments, :events },
  cascade: ->(db) { db.add_foreign_key :guide_assignments, :events, on_delete: :cascade },
  none: ->(_) {}
}.freeze
