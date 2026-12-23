# frozen_string_literal: true

CLIENT = ApiClient.find_or_create_by!(name: "市民講座の案内サイト", organizer_id: 4)
MORI = {email: "mori@example.test", name: "森"}.freeze
# 申し込み経路ごとの送信方法。
SEND = {
  "本人の画面" => -> { Screen.new(3).post("/events/7/reservations", reservation: {name: "森"}) },
  "主催者の代理入力" => -> { Screen.new(4).post("/host/events/7/reservations", reservation: MORI) },
  "CSVのインポート" => lambda do
    RosterRegistration.call(Event.find(7), [%w[mori@example.test 森], ["aoki@example.test", "青木 葵"]])
  end,
  "API" => lambda do
    headers = {"Authorization" => "Bearer #{CLIENT.issue_token!}", "Content-Type" => "application/json"}
    ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
      .post("/api/v1/events/7/reservations", params: JSON.generate(reservation: MORI), headers:)
  end,
  "会場の受付端末" => -> { Screen.new(4).post("/host/events/7/kiosk", reservation: MORI) }
}.freeze

RSpec.describe "予約した後の通知" do
  before do
    reset_events
    Mailbox::LETTERS.clear
  end

  def letters_from(window) = SEND.fetch(window).call.then { Mailbox::LETTERS }

  #region base
  it "本人の画面から申し込むと、本人に通知する", :base do
    expect(letters_from("本人の画面")).to match([["mori", /\A予約を受け付けました/]])
  end

  it "主催者が代理で登録すると、本人と主催者に通知する", :base do
    expect(letters_from("主催者の代理入力"))
      .to match([["mori", /\A主催者が予約を登録しました/], ["host", "森さんを登録しました"]])
  end
  #endregion

  it "CSVをインポートすると、参加者全員に通知する", :base, :each do
    expect(letters_from("CSVのインポート").map(&:first)).to eq(%w[mori aoki])
  end

  it "APIから申し込んだときは通知しない", :base do
    expect(letters_from("API")).to eq([])
    expect(Reservation.last.source).to eq("api")
  end

  it "満席で予約できなかったときは通知しない", :base do
    Event.find(7).update!(capacity: 1)
    expect(letters_from("本人の画面")).to eq([])
    expect(Reservation.count).to eq(1)
  end

  it "会場の受付端末から申し込むと、本人に持ち物を通知する", :kiosk do
    expect(letters_from("会場の受付端末")).to eq([["mori", "会場で受け付けました。上着をお持ちください"]])
    expect(Reservation.last.source).to eq("kiosk")
  end

  it "参加者への通知に集合場所を含める", :place do
    ["本人の画面", "主催者の代理入力", "CSVのインポート"].each do |window|
      reset_events
      Mailbox::LETTERS.clear
      guests = letters_from(window).reject { |to, _| to == "host" }
      expect(guests.map(&:last)).to all(end_with("集合場所は公園の東口です"))
    end
  end

  it "CSVのインポートでは、主催者に結果を1通だけ送る", :summary do
    expect(letters_from("CSVのインポート")).to eq([["host", "名簿から2人を登録しました"]])
  end
end
