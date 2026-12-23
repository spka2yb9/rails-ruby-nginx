module ReservationsHelper
  # マイページに表示する予約のステータス
  def status_label(reservation)
    case reservation.status
    when "confirmed" then "予約済み"
    when "cancelled" then "キャンセル済み"
    when "held"
      "#{reservation.held_until.strftime("%-m月%-d日%-H時")}までにお支払いください"
    end
  end
end
