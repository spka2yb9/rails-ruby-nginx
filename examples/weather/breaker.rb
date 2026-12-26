# frozen_string_literal: true

require_relative "circuit_breaker"
require_relative "limited"

#region forecast
class WeatherForecast
  BREAKER = CircuitBreaker.new(errors: ERRORS, limit: 3, wait: 30)

  def self.fetch(date)
    BREAKER.call do
      response = Net::HTTP.start(HOST, 9393, **LIMITS) do |http|
        http.get("/forecast?date=#{date}")
      end
      response.value
      response.body
    end
  rescue *ERRORS, CircuitBreaker::Open
    nil
  end
end
#endregion
