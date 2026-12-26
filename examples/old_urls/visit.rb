# frozen_string_literal: true

# 前のURLを1つずつ開き、レスポンスと、転送された先のページを調べる。Nginxは同じマシンの8443番ポートで待ち受けている。
require "json"
require "net/http"

PAGES = {coming: "/walk.php?no=E73", over: "/walk.php?no=E40", undecided: "/walk.php?no=E72", top: "/"}.freeze

def get(url)
  uri = URI(url)
  http = Net::HTTP.new(uri.host, 8443)
  http.ipaddr = "127.0.0.1"
  http.use_ssl = true
  http.ca_file = ENV.fetch("CURL_CA_BUNDLE")
  res = http.start { it.get(uri.request_uri) }
  body = res.body.to_s.dup.force_encoding("UTF-8")
  head = body.scan(/<(?:meta (?:name|property)|link)[^>]*>/)
  {url:, status: res.code.to_i, location: res["location"], cache: res["cache-control"],
   title: body[%r{<title>(.*?)</title>}, 1], open: body.include?("申し込む"), head:}.compact
end

case ARGV.first
when "pages"
  puts JSON.generate(PAGES.transform_values do |path|
    hops = [get("https://yoyaku.satoyama.example#{path}")]
    hops << get(hops.last[:location]) while hops.last[:location]
    hops
  end)
when "titles"
  puts JSON.generate(ARGV.drop(1).map { get("https://events.example.com/events/#{it}") })
end
