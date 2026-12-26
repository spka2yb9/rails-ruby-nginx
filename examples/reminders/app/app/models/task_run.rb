#region model
class TaskRun < ApplicationRecord
  # 前回の成功からこの時間を過ぎたら、動いていないと判断する。
  LIMITS = {"reminders:prepare" => 24.hours + 15.minutes}.freeze

  def self.late(now = Time.current)
    LIMITS.keys.select do |name|
      last = where(name:).maximum(:created_at)
      last.nil? || last < now - LIMITS[name]
    end
  end
end
#endregion
