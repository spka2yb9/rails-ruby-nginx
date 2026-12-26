# frozen_string_literal: true

# 第88章で止まったジョブのテスト。環境変数 FIXED を指定すると、修正したコードを読み込む。
require_relative "../notices/setup"
require_relative "../payment/tables"
require_relative "../outbox/outbound_message"
OutboxTable.create
PaymentTables.create
require_relative "../payment/app"
require_relative "../idempotency/dispatch"
require_relative "../duplicates/migrations"
ActiveRecord::Migration.suppress_messages { CombinedChange.migrate(:up) }
Reservation.reset_column_information
require_relative(ENV["FIXED"].present? ? "inquire_payments_job" : "../repair_records/inquire_payments_job")

RSpec.describe InquirePaymentsJob do
  before { prepare_booking }

  # 15分より前に申し込み、結果が分からないまま残っている決済
  def unknown_payment(account_id)
    held = Reservation.create!(event_id: 7, account_id:, name: "参加者", status: "held", held_until: 45.minutes.ago)
    held.payments.create!(amount: 500, state: "unknown", idempotency_key: SecureRandom.uuid, created_at: 1.hour.ago)
  end

  #region spec
  it "1件の決済で例外が発生しても、残りの決済を処理する" do
    Reservation.create!(event_id: 7, account_id: 1, name: "伊藤") # 確定した予約
    paid_twice, not_charged = unknown_payment(1), unknown_payment(2)
    allow(Minato).to receive(:find).with(paid_twice.reference)
      .and_return("id" => "pay_1", "status" => "paid")
    allow(Minato).to receive(:find).with(not_charged.reference).and_return(nil)

    described_class.perform_now

    expect(not_charged.reload.state).to eq("failed")
  end
  #endregion
end
