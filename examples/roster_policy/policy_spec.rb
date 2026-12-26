# frozen_string_literal: true

RSpec.describe "名前の変更と名簿の権限" do
  let(:ticket) { Reservation.find(1) }

  #region table
  # 人、名前の変更、名簿の順に書く
  [
    ["本人", true, false],
    ["別の参加者", false, false],
    ["主催者", true, true],
    ["スタッフ", false, true],
    ["別のイベントの主催者", false, false]
  ].each do |person, update, roster|
    it person do
      account = people.fetch(person)
      expect(ReservationPolicy.new(account, ticket).update?).to be(update)
      expect(EventPolicy.new(account, ticket.event).roster?).to be(roster)
    end
  end
  #endregion

  let(:people) { PEOPLE.to_h { |_, id, name| [name, Account.find(id)] } }
end
