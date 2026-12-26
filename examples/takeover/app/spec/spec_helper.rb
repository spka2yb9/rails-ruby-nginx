ENV["RAILS_ENV"] = "test"
require_relative "../config/environment"

RSpec.configure do |config|
  config.around do |example|
    ActiveRecord::Base.transaction do
      example.run
      raise ActiveRecord::Rollback
    end
  end
end

def create_course(code: "STAR01", capacity: 2, opens_at: 1.day.ago, closes_at: 1.day.from_now)
  Course.create!(code:, title: "星図を読む", capacity:, opens_at:, closes_at:)
end

def apply(course, name, qualify: false)
  member = Member.create!(name:, email: "#{name}@example.test")
  course.enrollments.create!(member:, qualify:, applied_at: Time.current)
end
