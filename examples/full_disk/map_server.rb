# frozen_string_literal: true

# 架空の地図サービス。どの場所にも、同じ大きさの画像を返す。
require "socket"
server = TCPServer.new("127.0.0.1", Integer(ARGV.fetch(0)))
image = Random.new(12).bytes(180_000)
loop do
  Thread.new(server.accept) do |client|
    client.gets("\r\n\r\n")
    client.write("HTTP/1.1 200 OK\r\ncontent-type: image/png\r\ncontent-length: #{image.bytesize}\r\nconnection: close\r\n\r\n", image)
  ensure
    client.close
  end
end
