ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rspec/rails"
require "factory_bot"
FactoryBot.find_definitions
Dir[File.join(__dir__, "support/*.rb")].each { |file| require file }

RSpec.configure do |config|
  config.include FactoryBot::Syntax::Methods
  config.use_transactional_fixtures = true
  config.filter_rails_from_backtrace!
  #region driver
  config.before(type: :system) do
    driven_by :selenium, using: :headless_chrome, screen_size: [1280, 900]
    ActionController::Base.allow_forgery_protection = true
  end
  config.after(type: :system) do
    ActionController::Base.allow_forgery_protection = false
  end
  #endregion
end
