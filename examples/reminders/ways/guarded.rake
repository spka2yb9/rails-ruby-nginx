namespace :reminders do
  #region task
  task :prepare, [:date] => :environment do |_task, args|
    date = args.date ? Date.iso8601(args.date) : Date.tomorrow
    if TaskRun.exists?(name: "reminders:prepare", target_on: date)
      puts "#{date} は実行済みです"
      next
    end

    TaskRun.create!(name: "reminders:prepare", target_on: date, count: 0)
    EventReminder.targets(date).each do |reservation|
      ReservationMailer.reminder(reservation).deliver_now
    end
    puts "#{date} 送信しました"
  end
  #endregion
end
