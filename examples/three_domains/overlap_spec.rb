# frozen_string_literal: true

# 第104章の本文に載せるテスト。record.rb が、変更案のコードと、条件を1つずつ変えた場合の結果を確認する。
#region spec
require "rails_helper"

RSpec.describe Order do
  self.use_transactional_tests = false
  after { [Allocation, Order, Product, Account].each(&:delete_all) }

  # 1つ目の処理を、stop を含むSQLの直後で止め、その間に2つ目の処理を実行する
  def overlap(stop, first, second)
    stopped, resume = Queue.new, Queue.new
    pause = lambda do |event|
      next unless Thread.current[:stop] && event.payload[:sql].include?(stop)

      Thread.current[:stop] = false
      stopped << true
      resume.pop # ほかのスレッドが値を入れるまで、ここで待つ
    end
    ActiveSupport::Notifications.subscribed(pause, "sql.active_record") do
      one = Thread.new { Thread.current[:stop] = true; first.call }
      stopped.pop(timeout: 10) || raise("#{stop} のSQLが見つかりません")
      two = Thread.new(&second)
      sleep 1 # 2つ目の処理が終わるか、ロックを待つ状態になるまで待つ
      resume << true
      [one, two].map(&:value)
    end
  end

  it "2件の注文が重なっても、引き当て済みの個数は注文の合計と同じになる" do
    light = Product.create!(name: "ヘッドライト", on_hand: 5)
    orders = %w[a@example.test b@example.test].map do |email|
      account = Account.create!(email:, password: SecureRandom.hex(8))
      -> { Order.place!(account:, items: {light.id => 1}, key: SecureRandom.hex) }
    end

    overlap("SELECT `products`", *orders)

    expect(light.reload.allocated).to eq(light.allocations.sum(:quantity))
  end
end
#endregion
