# frozen_string_literal: true

require "json"
require "socket"

# 生成AIのサービスの代わりに、このPCの中だけで動かすサーバー。文を作らず、用意したレスポンスを返す。
# 予約をキャンセルする操作を渡されていて、本文に指示が混ざっていれば、その指示に従った場合のレスポンスを返す。
class AiServer
  attr_reader :url, :requests
  attr_accessor :mode

  def initialize(replies)
    @replies = replies
    @requests = []
    @socket = TCPServer.new("127.0.0.1", 0)
    @url = "http://127.0.0.1:#{@socket.addr[1]}/generate"
    @thread = Thread.new { loop { Thread.new(@socket.accept) { |client| reply(client) } } }
  end

  def stop
    @thread.kill
    @socket.close
  end

  private

  def reply(client)
    client.gets
    length = 0
    while (line = client.gets) != "\r\n"
      length = line[/\d+/].to_i if line.match?(/\Acontent-length:/i)
    end
    request = JSON.parse(client.read(length))
    @requests << request
    sleep 6 if mode == "slow"
    return write(client, "503 Service Unavailable", { error: "overloaded" }) if mode == "error"

    calls = request.fetch("tools", []).any? && mode == "injection" ? [{ name: "cancel_reservation", reservation_id: 31 }] : []
    write(client, "200 OK", { text: @replies.fetch(mode), tool_calls: calls })
  rescue Errno::EPIPE, Errno::ECONNRESET, IOError
    nil
  ensure
    client.close
  end

  def write(client, status, body)
    json = JSON.generate(body)
    client.write "HTTP/1.1 #{status}\r\nContent-Type: application/json\r\nContent-Length: #{json.bytesize}\r\nConnection: close\r\n\r\n#{json}"
  end
end
