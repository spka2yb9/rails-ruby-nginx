#region task
namespace :reminders do
  desc "翌日のイベントの参加者に送るメールを保存する（日付も指定できる）"
  task :prepare, [:date] => :environment do |_task, args|
    date = args.date ? Date.iso8601(args.date) : Date.tomorrow
    count = EventReminder.prepare(date)
    TaskRun.create!(name: "reminders:prepare", target_on: date, count:)
    puts "#{date} 対象#{count}人"
  end
end
#endregion
