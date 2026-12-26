class BookingExportMailer < ApplicationMailer
  def finished(export)
    @export = export
    mail(to: export.account.email, subject: "予約のCSVを作成しました")
  end
end
