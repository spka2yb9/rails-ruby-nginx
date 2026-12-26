require "rails_helper"

#region spec
RSpec.describe EntryCodeJob do
  it "変更の締め切りとして、前日の18時を案内する" do
    event = Event.create!(name: "天体観測会", starts_at: "2027-08-21 19:00")
    text = nil
    allow(Announcement).to receive(:entry) { |_, sent| text = sent }

    EntryCodeJob.perform_now(event.reservations.create!(name: "青木"))

    expect(text).to eq("変更は8月20日18時まで")
  end
end
#endregion
