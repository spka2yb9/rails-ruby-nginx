# frozen_string_literal: true

# すべてを Reservation の1行に保存したまま、宛名の決まりを、領収書の画面から保存するときだけ確認する。
class Reservation
  #region rule
  validates :receipt_name, presence: true, on: :receipt
  #endregion

  def arrive! = update!(arrived_at: Time.current)
end
