# frozen_string_literal: true

require_relative "app"

RSpec.describe Checkout do
  around { |example| ActiveRecord::Base.transaction { example.run; raise ActiveRecord::Rollback } }
  before { [OutboundMessage, Payment, BookingChange, Reservation].each(&:delete_all) }

  #region example
  before { stub_const("Minato", StubMinato.new) }

  def pay(card)
    event, account = Event.find(7), Account.find(1)
    Checkout.call(event:, account:, name: "伊藤", card:)
  end

  it "支払いに成功したら、予約を確定する" do
    payment = pay("card_ok")
    expect([payment.state, payment.reservation.status]).to eq(%w[paid confirmed])
  end

  it "カードが拒否されたら、仮予約のまま残す" do
    payment = pay("card_declined")
    expect([payment.state, payment.reservation.status]).to eq(%w[failed held])
  end
  #endregion
end
