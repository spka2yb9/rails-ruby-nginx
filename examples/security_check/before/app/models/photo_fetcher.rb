require "open-uri"

class PhotoFetcher
  class Refused < StandardError; end

  #region call
  def call(url)
    URI.parse(url).open.read
  end
  #endregion
end
