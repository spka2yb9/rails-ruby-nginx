# frozen_string_literal: true

#region forecast
class WeatherForecast
  HOST = ENV.fetch("WEATHER_HOST")

  def self.fetch(date)
    Net::HTTP.start(HOST, 9393) { |http| http.get("/forecast?date=#{date}").body }
  end
end
#endregion
