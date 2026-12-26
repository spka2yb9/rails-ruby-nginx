# frozen_string_literal: true

require_relative "app"
Minato.port = 3001 # 登録したレスポンスを返すので、このポートには接続しない

RSpec.configure do |config|
  config.around { |example| ActiveRecord::Base.transaction { example.run; raise ActiveRecord::Rollback } }
  config.before { [OutboundMessage, Payment, BookingChange, Reservation].each(&:delete_all) }
end

#region example
require "webmock/rspec"

RSpec.describe Payment do
  let(:url) { "http://127.0.0.1:#{Minato.port}/v1/payments" }
  let(:payment) do
    reservation = Event.find(7).hold!(Account.find(1), "伊藤")
    reservation.payments.create!(amount: 500, idempotency_key: "key-1")
  end

  it "冪等キーを付けて請求する" do
    stub_request(:post, url)
      .with(headers: {"Idempotency-Key" => "key-1"})
      .to_return_json(body: {id: "pay_1", status: "paid"})
    payment.charge("card_ok")
    expect(payment.reload.state).to eq("paid")
  end

  it "接続できなければ、unknown にする" do
    stub_request(:post, url).to_timeout
    payment.charge("card_ok")
    expect(payment.reload.state).to eq("unknown")
  end

  it "503が返ったら、unknown にする" do
    stub_request(:post, url).to_return(status: 503)
    payment.charge("card_ok")
    expect(payment.reload.state).to eq("unknown")
  end
end
#endregion
