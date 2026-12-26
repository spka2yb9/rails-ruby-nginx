class HealthController < ApplicationController
  # DBに接続できれば200を返す
  def ready
    ActiveRecord::Base.connection.select_value("SELECT 1")
    head :ok
  end
end
