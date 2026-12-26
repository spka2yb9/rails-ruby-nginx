require "delegate"

Booking = Struct.new(:name, :kind, :camera)
#region card
class BookingCard < SimpleDelegator
  def name = "#{super} さん"
  def note = "#{kind}、カメラ#{camera ? "あり" : "なし"}"
end
#endregion

booking = Booking.new("青木 葵", "学生", true)
card = BookingCard.new(booking)
puts "#{card.name}（#{card.note}）", booking.name, card.kind
