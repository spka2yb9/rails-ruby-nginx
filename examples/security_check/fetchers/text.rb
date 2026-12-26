require "open-uri"

class PhotoFetcher
  class Refused < StandardError; end

  #region text
  INTERNAL = %w[localhost 127. 10. 192.168. 169.254.].freeze

  def call(url)
    uri = URI.parse(url)
    raise Refused, "このURLからは取得できません" if uri.host.start_with?(*INTERNAL)

    uri.open.read
  end
  #endregion
end
