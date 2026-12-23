RSpec.describe BookingIntake, type: :model do
  #region spec
  describe "同時の申し込み" do
    self.use_transactional_tests = false
    after { [BookingChange, Reservation, Event, Account].each(&:delete_all) }

    it "残り1席なら1人だけ受け付ける" do
      event = create(:event, capacity: 1)
      guests = create_list(:account, 2)

      results = guests.map { |guest| Thread.new { book(event.id, guest) } }

      expect(results.map(&:value)).to contain_exactly(:booked, :full)
    end
  end
  #endregion

  def book(event_id, account)
    ActiveRecord::Base.connection_pool.with_connection do
      event = Event.find(event_id)
      BookingIntake.call(event:, account:, name: "参加者", source: "web")
      :booked
    rescue Reservation::Conflict
      :full
    end
  end
end
