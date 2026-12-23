class RosterImportRow < ActiveRecord::Base
  belongs_to :roster_import
  belongs_to :reservation, optional: true

  #region book
  # 予約を登録し、行に保存する結果を返す。
  def book
    guest = Account.find_by(email:)
    return {state: "refused", reason: "no_account"} unless guest

    ticket = BookingIntake.call(event: roster_import.event, account: guest, name:,
                                source: "csv")
    {state: "booked", reason: nil, reservation: ticket}
  rescue Reservation::Closed, Reservation::Conflict => e
    {state: "refused", reason: e.message}
  rescue ActiveRecord::RecordInvalid
    {state: "refused", reason: "blank_name"}
  end
  #endregion
end
