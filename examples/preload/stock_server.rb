# frozen_string_literal: true

# 品名を受け取り、0.02秒後に同じ品名を返す在庫サーバー。届いた順に処理する。
require "socket"
server = TCPServer.new("127.0.0.1", 9393)
loop do
  Thread.new(server.accept) do |socket|
    while (item = socket.gets)
      sleep 0.02
      socket.write item
    end
  end
end
