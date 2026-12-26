module ReservationsHelper
  STATUS_LABELS = {
    "confirmed" => "予約済み",
    "cancelled" => "キャンセル済み",
    "held" => "仮予約中"
  }.freeze

  # マイページに表示する予約のステータス
  def status_label(reservation)
    STATUS_LABELS[reservation.status]
  end
end
