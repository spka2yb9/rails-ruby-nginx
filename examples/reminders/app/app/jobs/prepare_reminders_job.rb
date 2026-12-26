#region job
class PrepareRemindersJob < ApplicationJob
  def perform(date = Date.tomorrow)
    count = EventReminder.prepare(date)
    TaskRun.create!(name: "reminders:prepare", target_on: date, count:)
  end
end
#endregion
