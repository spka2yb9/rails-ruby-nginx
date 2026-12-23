# frozen_string_literal: true

# 会員サービスの代わりに起動するサーバー。どのリクエストにも、0.24秒後に200を返す。
require "socket"

server = TCPServer.new("127.0.0.1", ENV.fetch("MEMBER_PORT"))
loop do
  Thread.new(server.accept) do |client|
    nil until client.gets.to_s.strip.empty?
    sleep 0.24
    client.write "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok"
  ensure
    client.close
  end
end
