class Product < ApplicationRecord
  has_many :allocations

  # 販売できる個数
  def sellable = on_hand - allocated

  # 棚卸しで数えた個数を保存する。足りない分は、後から注文した人を入荷待ちにする。
  def count!(counted)
    with_lock do
      update!(on_hand: counted)
      allocations.where(state: "allocated").order(id: :desc).each do |last|
        break if sellable >= 0

        last.update!(state: "backordered")
        update!(allocated: allocated - last.quantity)
      end
    end
  end
end
