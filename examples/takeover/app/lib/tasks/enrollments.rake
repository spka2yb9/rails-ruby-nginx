namespace :enrollments do
  desc "申し込みから5年を過ぎた行を削除する"
  task purge: :environment do
    old = Enrollment.where(applied_at: ...5.years.ago)
    Document.where(enrollment: old).delete_all
    puts "#{old.delete_all}件"
  end
end
