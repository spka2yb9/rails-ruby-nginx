class BookingCsv
  #region row
  HEADER = %w[予約番号 イベント名 開催日時 名前 ステータス 備考].freeze

  def self.row(reservation)
    event = reservation.event
    [reservation.id, event.title, event.starts_at.strftime("%Y-%m-%d %H:%M"),
     reservation.name, reservation.status, reservation.note]
  end
  #endregion

  def self.joined(reservation)
    #region join
    row(reservation).join(",") + "\n"
    #endregion
  end

  def self.generated(reservation)
    #region generate
    CSV.generate_line(row(reservation))
    #endregion
  end
end
