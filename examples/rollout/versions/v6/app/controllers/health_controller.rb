class HealthController < ApplicationController
  #region ready
  def ready
    ActiveRecord::Base.connection_pool.with_connection { |db| db.select_value("SELECT 1") }
    render plain: Rails.configuration.x.release
  rescue ActiveRecord::ActiveRecordError
    head :service_unavailable
  end
  #endregion
end
