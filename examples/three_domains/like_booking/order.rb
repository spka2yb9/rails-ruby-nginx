class Order < ApplicationRecord
  class Conflict < StandardError; end
  belongs_to :account
  has_many :allocations

  # items は {商品ID => 個数}
  def self.place!(account:, items:)
    transaction do
      order = create!(account:)
      items.each do |product_id, quantity|
        product = Product.lock.find(product_id)
        raise Conflict, "out_of_stock" unless quantity.between?(1, product.sellable)

        product.update!(allocated: product.allocated + quantity)
        order.allocations.create!(product:, account:, quantity:)
      end
      order
    end
  end
end
