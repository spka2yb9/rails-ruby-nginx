class BookingCsv
  HEADER = %w[予約番号 イベント名 開催日時 名前 ステータス 備考].freeze

  #region head
  BOM = "\uFEFF"

  def self.head
    BOM + CSV.generate_line(HEADER)
  end
  #endregion

  #region safe
  FORMULA = /\A[=+\-@\t\r\n＝＋－＠]/

  # 参加者が自由に入力した値が、数式として実行されないようにする
  def self.safe(value)
    value&.match?(FORMULA) ? "\t#{value}" : value
  end

  def self.row(reservation)
    event = reservation.event
    [reservation.id, event.title, event.starts_at.strftime("%Y-%m-%d %H:%M"),
     safe(reservation.name), reservation.status, safe(reservation.note)]
  end

  def self.line(reservation)
    CSV.generate_line(row(reservation), force_quotes: true)
  end
  #endregion
end
