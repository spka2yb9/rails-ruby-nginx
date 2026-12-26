# frozen_string_literal: true

#region config
Sentry.init do |config|
  config.dsn = ENV["SENTRY_DSN"]
  config.rails.register_error_subscriber = true

  # 8.0.0でデフォルトが変わる項目を、送らない値にしておく
  config.data_collection.user_info = false
  config.data_collection.cookies = false
  config.data_collection.http_bodies = []
  config.data_collection.url_query_params = false
  config.data_collection.database_query_data = false
  config.data_collection.queues = false

  config.before_send = lambda do |event, _hint|
    event.exception&.values&.each do |error|
      error.value = error.value.gsub(/[^\s'"<>]+@[^\s'"<>]+/, "[メールアドレス]")
    end
    event
  end
end
#endregion
