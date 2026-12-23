ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rspec/rails"
require "factory_bot"
FactoryBot.find_definitions
Dir[File.join(__dir__, "support/*.rb")].each { |file| require file }

#region config
RSpec.configure do |config|
  config.include FactoryBot::Syntax::Methods
  config.include ActiveSupport::Testing::TimeHelpers

  config.use_transactional_fixtures = true
  config.before(:suite) do
    [BookingChange, Reservation, Event, Account].each(&:delete_all)
  end
  config.order = :random
end
#endregion
