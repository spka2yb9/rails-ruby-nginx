class RosterRegistration
  #region register
  # rows は [メールアドレス, 名前] の配列。登録できた予約を返す。
  def self.call(event, rows)
    rows.filter_map do |email, name|
      ticket = BookingIntake.call(event:, account: Account.find_by!(email:), name:,
                                  source: "csv")
      Mailbox.deliver(to: email, text: "主催者の名簿から予約を登録しました")
      ticket
    rescue Reservation::Closed, Reservation::Conflict
      nil
    end
  end
  #endregion
end
