# frozen_string_literal: true

RSpec.describe "キャンセルと返金" do
  include ActiveSupport::Testing::TimeHelpers

  before do
    Tables.reset
    Minato::LOG.clear
  end
  after { travel_back }

  let(:event) { Event.find(7) }

  # 返金のジョブを実行し、ミナト決済が返金した金額を返す。
  def refunded
    (defined?(RefundPaymentsJob) ? RefundPaymentsJob : Billing::RefundPaymentsJob).new.perform
    Minato::LOG
  end

  def cancel(at:)
    travel_to(event.starts_at - at)
    Reservation.find(1).cancel_and_refund!(actor: Account.find(1))
  end

  #region full
  it "8日前のキャンセルは500円を返金する", :base do
    cancel(at: 8.days)
    expect(refunded).to eq([500])
  end
  #endregion

  #region half
  it "6日前のキャンセルは250円を返金する", :half do
    cancel(at: 6.days)
    expect(refunded).to eq([250])
  end
  #endregion

  #region call_off
  it "6日前にイベントを中止したら、全員に500円を返金する", :base do
    travel_to(event.starts_at - 6.days)
    event.call_off!(actor: event.organizer)
    expect(refunded).to eq([500, 500])
  end
  #endregion

  #region summary
  it "中止した後の画面に、返金の合計1,000円を表示する", :base do
    travel_to(event.starts_at - 6.days)
    event.call_off!(actor: event.organizer)
    expect(PaymentSummary.of(event)).to eq({received: 1000, refund: 1000})
  end
  #endregion

  it "6日前のキャンセルの後の画面に、返金の合計250円を表示する", :half do
    cancel(at: 6.days)
    expect(PaymentSummary.of(event)).to eq({received: 1000, refund: 250})
  end

  it "返金を1件ずつrefundsに記録する", :log do
    travel_to(event.starts_at - 6.days)
    event.call_off!(actor: event.organizer)
    expect(refunded).to eq([500, 500])
    expect(Tables.refund_rows).to eq(2)
  end
end
