# frozen_string_literal: true

require "net/http"

#region captcha
class Captcha
  URL = URI("https://challenges.cloudflare.com/turnstile/v0/siteverify")

  def self.passed?(token)
    return false if token.blank?

    secret = Rails.application.credentials.turnstile_secret!
    form = URI.encode_www_form(secret:, response: token)
    options = {use_ssl: true, open_timeout: 2, read_timeout: 2}
    result = Net::HTTP.start(URL.host, URL.port, **options) do |http|
      http.post(URL.path, form)
    end
    JSON.parse(result.body)["success"]
  rescue Timeout::Error, SystemCallError, SocketError, JSON::ParserError => e
    Rails.logger.warn("captcha: #{e.class}")
    true # 確認できない間も登録を受け付ける
  end
end
#endregion
