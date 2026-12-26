# frozen_string_literal: true

# 天気予報サービスの代わり。接続は受け付けるが、レスポンスを返すまでに8秒かかる。
require "socket"
server = TCPServer.new("127.0.0.1", 9393)
loop do
  Thread.new(server.accept) do |socket|
    nil until (socket.gets || "\r\n") == "\r\n"
    sleep 8
    socket.write("HTTP/1.1 200 OK\r\nContent-Length: 6\r\nConnection: close\r\n\r\n晴れ")
  rescue SystemCallError, IOError
    nil # 呼び出し元が先に切断した場合
  ensure
    socket.close
  end
end
