# frozen_string_literal: true

#region forecast
class WeatherForecast
  HOST = ENV.fetch("WEATHER_HOST")
  LIMITS = {open_timeout: 1, read_timeout: 1, max_retries: 0}.freeze
  ERRORS = [
    Timeout::Error, SystemCallError, SocketError, EOFError,
    OpenSSL::SSL::SSLError, Net::ProtocolError
  ].freeze

  # 予報を取得できなければ nil を返す。
  def self.fetch(date)
    response = Net::HTTP.start(HOST, 9393, **LIMITS) do |http|
      http.get("/forecast?date=#{date}")
    end
    response.value # 200番台でなければ例外を発生させる
    response.body
  rescue *ERRORS
    nil
  end
end
#endregion
