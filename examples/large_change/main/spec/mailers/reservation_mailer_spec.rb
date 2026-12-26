require "rails_helper"

RSpec.describe ReservationMailer do
  it "イベント名と名前を書いて送る" do
    mail = ReservationMailer.confirmed(book(create_event, "伊藤"))
    expect(mail.subject).to eq("子ども工作教室の予約が完了しました")
    expect(mail.body.decoded).to include("伊藤 さん", "送信専用です")
  end
end
