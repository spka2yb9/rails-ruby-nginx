class BookingExportJob < ApplicationJob
  retry_on StandardError, wait: 1.minute, attempts: 3 do |job, error|
    BookingExport.find(job.arguments.first).update!(state: "failed")
    Rails.logger.error(error.full_message)
  end
  #region discard
  # 同じ依頼のジョブがもう1つ動いているときは、先に進んでいるほうに任せる
  discard_on BookingExport::AlreadySaved
  #endregion

  #region perform
  def perform(export_id)
    export = BookingExport.find(export_id)
    return if export.state == "finished"

    export.update!(state: "running")
    export.write_rest
    export.join_parts
    export.update!(state: "finished")
    BookingExportMailer.finished(export).deliver_later
    export.parts.purge
  end
  #endregion
end
