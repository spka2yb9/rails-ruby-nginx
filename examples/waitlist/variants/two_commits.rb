# キャンセルと次の人への案内を、別々にコミットする。
class Reservation
  def cancel!(actor:)
    change!(actor:, action: "cancelled")
    event.offer_free_seats!
  end
end
