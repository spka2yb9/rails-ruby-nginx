#region task
namespace :reminders do
  desc "翌日のイベントの参加者にメールを送る"
  task :prepare, [:date] => :environment do |_task, args|
    date = args.date ? Date.iso8601(args.date) : Date.tomorrow
    EventReminder.targets(date).each do |reservation|
      ReservationMailer.reminder(reservation).deliver_now
    end
    puts "#{date} 送信しました"
  end
end
#endregion
