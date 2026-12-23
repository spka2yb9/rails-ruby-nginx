class Product < ApplicationRecord
  has_many :allocations

  # 販売できる個数
  def sellable = on_hand - allocated

  # 棚卸しで数えた個数を保存する。引き当て済みの個数より少なければエラーにする。
  def count!(counted)
    with_lock do
      raise Order::Conflict, "below_allocated" if counted < allocated

      update!(on_hand: counted)
    end
  end
end
