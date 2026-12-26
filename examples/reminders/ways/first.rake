#region task
namespace :reminders do
  desc "翌日のイベントの参加者に送るメールを保存する"
  task prepare: :environment do
    date = Date.tomorrow
    count = EventReminder.prepare(date)
    puts "#{date} 対象#{count}人"
  end
end
#endregion
