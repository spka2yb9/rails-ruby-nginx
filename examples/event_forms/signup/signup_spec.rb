# frozen_string_literal: true

RSpec.describe "会員登録と申し込み" do
  let(:event) { Event.find(7) }
  let(:input) { { email: "takahashi@example.com", password: SecureRandom.hex(18) } }
  before { seed(booked: [1, 2]) }

  def saved
    { account: Account.exists?(email: input[:email]), reservation: Reservation.exists?(name: "高橋") }
  end

  it "空席があれば、会員と予約を保存する" do
    expect(sign_up(event, name: "高橋", **input)).to eq []
    expect(saved).to eq(account: true, reservation: true)
  end

  it "変更履歴に booked を追加する" do
    sign_up(event, name: "高橋", **input)
    expect(BookingChange.last&.action).to eq "booked"
  end

  #region full
  it "満席なら、会員も予約も保存しない" do
    seed(booked: [1, 2, 3])
    errors = sign_up(event, name: "高橋", **input)
    expect(saved).to eq(account: false, reservation: false)
    expect(errors).not_to be_empty
  end
  #endregion

  it "受付の終了後なら、会員も予約も保存しない" do
    event.update!(closes_at: 1.minute.ago)
    errors = sign_up(event, name: "高橋", **input)
    expect(saved).to eq(account: false, reservation: false)
    expect(errors).not_to be_empty
  end

  it "予約名が空なら、会員も予約も保存しない" do
    errors = sign_up(event, name: "", **input)
    expect(saved).to eq(account: false, reservation: false)
    expect(errors).not_to be_empty
  end
end
