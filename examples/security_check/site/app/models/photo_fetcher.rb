require "ipaddr"
require "net/http"

# 主催者が入力したURLから、写真を取得する。
class PhotoFetcher
  class Refused < StandardError; end

  #region address
  # 社内のネットワークや、サーバー自身を指すアドレス
  INTERNAL = %w[
    0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8
    169.254.0.0/16 172.16.0.0/12 192.168.0.0/16
  ].map { |range| IPAddr.new(range) }.freeze

  def public_address(host)
    address = Addrinfo.getaddrinfo(host, nil, :INET, :STREAM).first.ip_address
    return address if INTERNAL.none? { |range| range.include?(address) }

    raise Refused, "このURLからは取得できません"
  rescue SocketError
    raise Refused, "ホスト名を確認してください"
  end
  #endregion

  #region call
  def call(url, hops: 3)
    uri = URI.parse(url)
    raise Refused, "URLを確認してください" unless uri.is_a?(URI::HTTP)
    raise Refused, "移動の回数が多すぎます" if hops.zero?

    response = get(uri, public_address(uri.hostname))
    return response.body unless response.is_a?(Net::HTTPRedirection)

    call(URI.join(url, response["location"]).to_s, hops: hops - 1)
  rescue URI::InvalidURIError
    raise Refused, "URLを確認してください"
  end
  #endregion

  #region get
  def get(uri, address)
    options = {ipaddr: address, use_ssl: uri.scheme == "https",
               open_timeout: 2, read_timeout: 5}
    Net::HTTP.start(uri.hostname, uri.port, options) do |http|
      http.request_get(uri)
    end
  end
  #endregion
end
