class Event < ApplicationRecord
  has_many :reservations

  # 変更を受け付けるのは、締め切りより前だけ
  def open_for_changes?(now = Time.current)
    now < closes_at
  end

  # 名簿に載せる予約
  def roster
    reservations.confirmed.order(:id)
  end
end
