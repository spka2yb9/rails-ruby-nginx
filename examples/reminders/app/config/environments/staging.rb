Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.log_level = :info
  config.secret_key_base = "staging"
end
