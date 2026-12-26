Rails.application.configure do
  config.eager_load = true
  config.enable_reloading = false
  config.consider_all_requests_local = false
  config.secret_key_base = ENV.fetch("SECRET_KEY_BASE")
  config.log_level = :info
  config.logger ||= Logger.new($stdout)
  config.action_mailer.delivery_method = :file
  config.action_mailer.file_settings = {location: ENV["MAIL_DIR"]}
end
