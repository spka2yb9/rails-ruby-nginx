# frozen_string_literal: true

# 写真の取得を、書き方とURLを変えて試す。network.sh が作った、外部につながらないネットワークの中だけで動かす。
require "json"
require "openssl"
require "socket"

HERE = __dir__
METADATA = "/latest/meta-data/iam/security-credentials/booking"
# 応答するサーバー。メタデータの値はダミーで、本物の認証情報ではない。
SERVERS = [
  {name: "公開サイト", address: "198.51.100.7", port: 443, type: "image/jpeg", body: "（JPEGの画像）"},
  {name: "攻撃者のサイト", address: "198.51.100.66", port: 80, moved: "http://169.254.169.254#{METADATA}"},
  {name: "社内の管理画面", address: "10.0.1.21", port: 80, type: "text/html", body: "<h1>会員の管理</h1>\n<p>検索　停止　パスワードの再設定</p>"},
  {name: "メタデータ", address: "169.254.169.254", port: 80, type: "text/plain",
   body: %({\n  "AccessKeyId" : "（ダミー）",\n  "SecretAccessKey" : "（ダミー）",\n  "Token" : "（ダミー）"\n})}
].freeze
HITS = Queue.new

def serve(server)
  listener = TCPServer.new(server[:address], server[:port])
  if server[:port] == 443
    tls = OpenSSL::SSL::SSLContext.new
    tls.add_certificate(OpenSSL::X509::Certificate.new(File.read(ENV.fetch("CERT"))), OpenSSL::PKey.read(File.read(ENV.fetch("KEY"))))
    listener = OpenSSL::SSL::SSLServer.new(listener, tls)
  end
  Thread.new do
    loop do
      socket = listener.accept
      path = socket.gets.split[1]
      nil until socket.gets.strip.empty?
      HITS << {name: server[:name], path:}
      status, header = server[:moved] ? ["302 Found", "Location: #{server[:moved]}"] : ["200 OK", "Content-Type: #{server[:type]}"]
      socket.write "HTTP/1.1 #{status}\r\n#{header}\r\nContent-Length: #{server[:body].to_s.bytesize}\r\nConnection: close\r\n\r\n#{server[:body]}"
      socket.close
    end
  end
end
SERVERS.each { serve(it) }

URLS = {
  public: "https://photos.example.org/observatory.jpg",
  metadata: "http://169.254.169.254#{METADATA}",
  name: "http://photo.attacker.example.net/",
  moved: "http://attacker.example.net/photo.jpg"
}.freeze
FETCHERS = {
  none: ["before/app/models/photo_fetcher.rb"],
  text: ["fetchers/text.rb"],
  address: ["site/app/models/photo_fetcher.rb", "fetchers/address.rb"],
  every: ["site/app/models/photo_fetcher.rb"]
}.freeze

result = FETCHERS.to_h do |way, files|
  Object.send(:remove_const, :PhotoFetcher) if defined?(PhotoFetcher)
  files.each { load File.join(HERE, it) }
  [way, URLS.transform_values do |url|
    HITS.clear
    outcome = begin
      {body: PhotoFetcher.new.call(url).dup.force_encoding("UTF-8")}
    rescue PhotoFetcher::Refused => e
      {refused: e.message}
    end
    {url:, **outcome, hits: Array.new(HITS.size) { HITS.pop }}
  end]
end
puts JSON.generate(result)
