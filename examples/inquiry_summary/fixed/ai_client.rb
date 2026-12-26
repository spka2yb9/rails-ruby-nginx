#region client
class AiClient
  LIMITS = { open_timeout: 1, read_timeout: 5, max_retries: 0 }.freeze
  class Unavailable < StandardError; end

  def self.generate(prompt)
    url = URI(ENV.fetch("AI_URL"))
    options = { use_ssl: url.scheme == "https", **LIMITS }
    response = Net::HTTP.start(url.host, url.port, **options) do |http|
      http.post(url.path, { prompt: prompt }.to_json)
    end
    response.value
    JSON.parse(response.body).fetch("text")
  rescue *WeatherForecast::ERRORS => error
    raise Unavailable, error.class.name
  end
end
#endregion
