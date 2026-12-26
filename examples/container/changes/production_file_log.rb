Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.log_tags = [:request_id]
  config.logger = ActiveSupport::TaggedLogging.logger("log/production.log")
  config.log_level = :info
end
