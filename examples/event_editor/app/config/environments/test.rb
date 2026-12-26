Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = false
  config.action_controller.allow_forgery_protection = false
  #region strict
  config.i18n.raise_on_missing_translations = true
  #endregion
end
