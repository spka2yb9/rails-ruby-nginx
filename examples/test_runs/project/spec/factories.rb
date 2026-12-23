#region factories
FactoryBot.define do
  factory :account do
    sequence(:email) { |n| "guest#{n}@example.test" }
    password { SecureRandom.hex(8) }
  end

  factory :event do
    organizer factory: :account
    capacity { 3 }
    closes_at { 1.year.from_now }
  end

  factory :reservation do
    event
    account
    name { "参加者" }
  end
end
#endregion
