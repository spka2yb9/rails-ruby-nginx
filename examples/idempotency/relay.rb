# frozen_string_literal: true

require "puma"
require "puma/server"
require "net/http"

# RackのアプリをPumaで起動し、待ち受けているポート番号を返す。
module WebServer
  def self.run(app)
    server = Puma::Server.new(app, nil, {log_writer: Puma::LogWriter.null, min_threads: 0, max_threads: 5})
    port = server.add_tcp_listener("127.0.0.1", 0).addr[1]
    server.run
    port
  end
end

# 送信側と受信側の間に置くプロキシ。cut で接続を切断する位置を指定する。
#   :before リクエストを転送する前に切断　:after レスポンスを返す前に切断　:slow レスポンスを2秒遅らせる
class Relay
  attr_reader :port
  attr_accessor :cut

  def initialize(to)
    @to, @server = to, TCPServer.new("127.0.0.1", 0)
    @port = @server.addr[1]
    Thread.new { loop { Thread.new(@server.accept) { |s| serve(s) } } }
  end

  private

  def serve(client)
    head = client.gets("\r\n\r\n")
    request = head + client.read(head[/^content-length: (\d+)/i, 1].to_i).to_s
    return if @cut == :before
    answer = TCPSocket.open("127.0.0.1", @to) { |s| s.write(request); s.read }
    return if @cut == :after
    sleep 2 if @cut == :slow
    client.write(answer)
  rescue Errno::EPIPE, Errno::ECONNRESET
    nil
  ensure
    client.close
  end
end

# タイムアウトを1秒に設定してHTTPリクエストを送信し、レスポンスを返す。
module Call
  def self.request(port, request)
    http = Net::HTTP.new("127.0.0.1", port)
    http.open_timeout = http.read_timeout = 1
    http.request(request)
  end

  def self.json(port, verb, path, body = nil, **headers)
    request = Net::HTTP.const_get(verb.capitalize).new(path, {"Content-Type" => "application/json", **headers.compact.transform_keys(&:to_s)})
    request.body = JSON.generate(body) if body
    request(port, request)
  end
end
