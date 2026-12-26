# frozen_string_literal: true

Rails.application.configure do
  #region quiet
  # 残席数の問い合わせは、エラーだけをログに残す
  config.middleware.insert_before Rails::Rack::Logger, Rails::Rack::SilenceRequest,
    path: %r{\A/events/\d+/seats\z}
  #endregion
end
