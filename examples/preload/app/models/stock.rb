# frozen_string_literal: true

require "socket"
# 貸し出す双眼鏡の在庫を、在庫サーバーに問い合わせる。
class Stock
  class << self
    #region stock
    # 接続を1つ作り、使い回す。
    def connect
      @socket = TCPSocket.new("127.0.0.1", 9393)
    end

    def ask(item)
      @socket.puts item
      @socket.gets
    end
    #endregion
  end
end
