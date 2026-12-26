# 3節。止まったら最初から作り直す方法。
class BookingExport
  #region write
  def write(io)
    io.write(BookingCsv.head)
    reservations.find_each.with_index(1) do |reservation, count|
      io.write(BookingCsv.line(reservation))
      update!(written: count) if (count % 10_000).zero?
    end
  end
  #endregion
end

Object.send(:remove_const, :BookingExportJob)
#region job
class BookingExportJob < ApplicationJob
  retry_on StandardError, wait: 1.minute, attempts: 3 do |job, error|
    BookingExport.find(job.arguments.first).update!(state: "failed")
    Rails.logger.error(error.full_message)
  end

  def perform(export_id)
    export = BookingExport.find(export_id)
    return if export.state == "finished"

    export.update!(state: "running", written: 0)
    Tempfile.create do |file|
      export.write(file)
      file.rewind
      export.file.attach(
        io: file, filename: "reservations.csv", content_type: "text/csv"
      )
    end
    export.update!(state: "finished")
    BookingExportMailer.finished(export).deliver_later
  end
end
#endregion
