require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    #region locale
    config.time_zone = "Tokyo"
    config.i18n.default_locale = :ja
    #endregion
    # 教材の話は2027年なので、実行した日より後の番号のマイグレーションも受け付ける。
    config.active_record.validate_migration_timestamps = false
  end
end
