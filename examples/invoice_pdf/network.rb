# frozen_string_literal: true

# 社内の管理画面と外部のサイトを開く枠が入った請求書のHTMLを、Chromeの設定を変えてPDFにする。network.sh が作った、外部につながらないネットワークの中だけで動かす。
require "json"
require "socket"
require "ferrum_pdf"
require "pdf/reader"

PAGES = {
  "10.0.1.21" => "<!doctype html><meta charset=utf-8><h1>会員の管理</h1><p>青木　aoki@example.test</p><p>伊藤　ito@example.test</p>",
  "198.51.100.66" => "<!doctype html><meta charset=utf-8><p>外部のサイト</p>"
}.freeze
hits = Queue.new
PAGES.each do |address, page|
  listener = TCPServer.new(address, 80)
  Thread.new do
    loop do
      Thread.new(listener.accept) do |socket|
        # Chromeは、何も送らない接続を先に開くことがある
        if socket.gets
          hits << address
          nil until socket.gets.strip.empty?
          socket.write "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: #{page.bytesize}\r\nConnection: close\r\n\r\n#{page}"
        end
        socket.close
      end
    end
  end
end

# 青い四角の画像。URLではなく、画像のデータをHTMLの中に書く
LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mOwjz+CFTEMLQkAc4ZYgXQjHwsAAAAASUVORK5CYII="
html = File.read(ARGV[0]).sub("<h1>") { %(<img src="#{LOGO}" width="40" height="40"><h1>) }
FerrumPdf.config.browser_path = ENV.fetch("CHROME_PATH")
# unshare の中では root として動くので、Chromeのサンドボックスを外さないと起動しない
FerrumPdf.config.dockerize = true
defaults = Ferrum::Browser::Options::Chrome::DEFAULT_OPTIONS["disable-features"]
settings = {
  # 社内のアドレスへの接続を確認しなかったころのChromeと同じ動作にする
  unchecked: {"disable-features" => "#{defaults},LocalNetworkAccessChecks"},
  default: {},
  offline: nil # config/ferrum_pdf.rb の設定
}
results = settings.to_h do |name, options|
  FerrumPdf.browser = nil
  options ? FerrumPdf.config.browser_options = options : require_relative("config/ferrum_pdf")
  hits.clear
  pdf = FerrumPdf.render_pdf(html:, javascript_enabled: false, pdf_options: {format: :A4})
  reader = PDF::Reader.new(StringIO.new(pdf))
  text = reader.pages.map(&:text).join("\n")
  images = reader.pages.first.xobjects.values.count { it.hash[:Subtype] == :Image }
  [name, {hits: Array.new(hits.size) { hits.pop }.sort, images:, shown: text.lines.map(&:strip).grep(/会員の管理|@example|外部のサイト/), total: text[/合計 .+円/]}]
end
puts JSON.generate(results)
FerrumPdf.browser = nil
