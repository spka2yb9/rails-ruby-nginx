class Order < ApplicationRecord
  class Conflict < StandardError; end
  belongs_to :account
  has_many :allocations

  # items は {商品ID => 個数}、key は注文の画面を開いたときの冪等キー
  def self.place!(account:, items:, key:)
    transaction do
      order = create!(account:, request_key: key)
      items.sort.each do |product_id, quantity|
        product = Product.lock.find(product_id)
        raise Conflict, "out_of_stock" unless quantity.between?(1, product.sellable)

        product.update!(allocated: product.allocated + quantity)
        order.allocations.create!(product:, account:, quantity:)
      end
      order
    end
  rescue ActiveRecord::RecordNotUnique
    find_by(account:, request_key: key) || raise
  end
end
