Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.action_controller.perform_caching = true
  #region log
  config.log_tags = [:request_id]
  config.logger = ActiveSupport::TaggedLogging.logger(STDOUT)
  config.log_level = :info
  #endregion
end
