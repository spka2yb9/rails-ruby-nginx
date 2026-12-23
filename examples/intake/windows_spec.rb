# frozen_string_literal: true

# 3つの申し込み経路で同じ予約を申し込み、予約できたかどうかを true か false で返す。
WINDOWS = {
  "本人の画面" => ->(name) { Screen.new(3).post("/events/7/reservations", reservation: {name:}) == 303 },
  "主催者の代理入力" => lambda do |name|
    guest = {email: "mori@example.test", name:}
    Screen.new(4).post("/host/events/7/reservations", reservation: guest) == 303
  end,
  "CSVのインポート" => ->(name) { RosterRegistration.call(Event.find(7), [["mori@example.test", name]]).any? }
}.freeze

RSpec.describe "申し込み経路" do
  before { reset_events }

  let(:event) { Event.find(7) }

  WINDOWS.each do |window, send_booking|
    describe window do
      define_method(:book) { |name = "森"| send_booking.call(name) }

      it "空席があれば予約を受け付け、登録した人を履歴に残す", :base do
        expect(book).to be(true)
        ticket = Reservation.last
        expect(ticket.name).to eq("森")
        expect(ticket.changes_log.pluck(:actor_id)).to eq([window == "本人の画面" ? 3 : 4])
      end

      it "満席なら受け付けない", :base do
        event.update!(capacity: 1)
        expect(book).to be(false)
      end

      #region pause
      it "受付の停止中は受け付けない", :pause do
        event.update!(paused: true)
        expect(book).to be(false)
      end
      #endregion

      it "名前の前後の空白を取り除く", :trim do
        book("　森 ")
        expect(Reservation.last.name).to eq("森")
      end

      it "締め切り後は主催者の代理入力だけを受け付ける", :late do
        event.update!(closes_at: 1.minute.ago)
        expect(book).to be(window == "主催者の代理入力")
      end
    end
  end

  describe "見学の申し込み" do
    it "満席でも受け付け、予約の人数を変えない", :visit do
      event.update!(capacity: 1)
      expect(Screen.new(3).post("/events/7/visits", visit: {name: "森"})).to eq(303)
      expect([Visit.count, event.reservations.confirmed.count]).to eq([1, 1])
    end
  end
end
