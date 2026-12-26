Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.force_ssl = true
  config.active_storage.service = :local

  # エラーを知らせるメールの宛先
  config.x.error_mail_to = "alerts@vendor.example"
end
