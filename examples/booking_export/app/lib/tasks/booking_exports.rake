namespace :booking_exports do
  #region resume
  desc "止まっているCSVの作成を、もう一度エンキューする"
  task resume: :environment do
    BookingExport.stalled.ids.each { |id| BookingExportJob.perform_later(id) }
  end
  #endregion

  #region purge
  desc "依頼から7日を過ぎたCSVと、使われなかった部分を削除する"
  task purge: :environment do
    BookingExport.where(created_at: ..7.days.ago).find_each do |export|
      export.file.purge
      export.parts.purge
    end
    ActiveStorage::Blob.unattached.where(created_at: ..1.day.ago).find_each(&:purge)
  end
  #endregion
end
