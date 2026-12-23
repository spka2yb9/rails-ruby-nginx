class WaitlistMailer < ApplicationMailer
  #region offered
  def offered(entry)
    limit = I18n.l(entry.offered_until, format: :mail)
    mail(to: entry.account.email, subject: "#{entry.event.title}に空席ができました", body: <<~TEXT)
      #{entry.name} 様

      キャンセル待ちに登録された「#{entry.event.title}」に空席ができました。
      #{limit}までに承諾すると、予約が確定します。

      承諾する　https://events.example.com/waitlist_entries/#{entry.id}

      資料代500円は、当日の受付でお支払いください。
      期限を過ぎると、次に待っている方にご案内します。
    TEXT
  end
  #endregion
end
