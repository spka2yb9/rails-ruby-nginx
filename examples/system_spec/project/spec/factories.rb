FactoryBot.define do
  factory :account do
    sequence(:email) { |n| "guest#{n}@example.test" }
  end

  factory :event do
    capacity { 3 }
  end
end
