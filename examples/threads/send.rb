# frozen_string_literal: true

# 同時にリクエストを送り、送信した時刻とレスポンスを受け取った時刻を1行ずつ出力する。
#   ruby send.rb <件数> <処理の種類>
#   ruby send.rb slow　1件目は本文を1.5秒かけて送り、0.3秒後に2件目を送る
require "json"
require "socket"

def ask(id, path, body: nil, pause: 0)
  sent = Time.now.to_f
  socket = TCPSocket.new("127.0.0.1", 9292)
  socket.write "#{body ? "POST" : "GET"} #{path} HTTP/1.1\r\nHost: events.example.com\r\nX-Id: #{id}\r\nConnection: close\r\n"
  socket.write "Content-Length: #{body.bytesize}\r\n" if body
  socket.write "\r\n"
  if body
    socket.write body[0, body.size / 2]
    sleep pause
    socket.write body[body.size / 2..]
  end
  whole = Time.now.to_f
  socket.read
  puts({ id:, sent:, whole:, got: Time.now.to_f }.to_json)
end

if ARGV[0] == "slow"
  [Thread.new { ask(1, "/short", body: "x" * 20, pause: 1.5) }, Thread.new { sleep 0.3; ask(2, "/short") }].each(&:join)
else
  ready = Queue.new
  threads = Array.new(ARGV[0].to_i) { |i| Thread.new { ready.pop; ask(i + 1, "/#{ARGV[1]}") } }
  ready.close
  threads.each(&:join)
end
