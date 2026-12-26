require "open-uri"

class PhotoFetcher
  #region first
  def call(url)
    uri = URI.parse(url)
    public_address(uri.host)
    uri.open.read
  end
  #endregion
end
