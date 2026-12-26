# frozen_string_literal: true

class Guide < ActiveRecord::Base
  has_many :guide_assignments
  has_many :events, through: :guide_assignments
end

# 名前を変えたときに、担当するイベントの更新日時も変える書き方
module GuideTouch
  AFTER = lambda do
    #region touch
    after_update { events.touch_all }
    #endregion
  end
end
