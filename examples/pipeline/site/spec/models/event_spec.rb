require "rails_helper"

RSpec.describe Event do
  let(:event) { Event.create!(name: "天体観測会", starts_at: "2027-08-21 19:00") }

  it "定員に達するまでは満席にならない" do
    2.times { |n| event.reservations.create!(name: "参加者#{n}") }
    expect(event).not_to be_full
  end

  it "定員に達すると満席になる" do
    3.times { |n| event.reservations.create!(name: "参加者#{n}") }
    expect(event).to be_full
  end
end
