# frozen_string_literal: true

# ロードバランサーと同じように、開いたままの接続でリクエストを2件送る。引数は、1件目が返ってから2件目を送るまでの秒数。
require "json"
require "socket"

MARGIN = 0.05
def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
def connect = TCPSocket.new("127.0.0.1", 8080)

# 相手が接続を閉じていれば、読み取れる状態になっている
def usable?(socket) = IO.select([socket], nil, nil, 0).nil?

# ステータスコードを返す。レスポンスの前に接続が閉じられたら nil を返す
def send_request(socket, method, after = "idle")
  socket.write("#{method} /events/7?after=#{after} HTTP/1.1\r\nHost: events.example.com\r\nContent-Length: 0\r\n\r\n")
  status = socket.gets&.split&.at(1)
  return if status.nil?

  chunked = false
  length = 0
  while (line = socket.gets.chomp) != ""
    chunked = true if line.match?(/\Atransfer-encoding: chunked/i)
    length = line.split.last.to_i if line.match?(/\Acontent-length:/i)
  end
  if chunked
    loop { size = socket.gets.to_i(16); socket.read(size + 2); break if size.zero? }
  else
    socket.read(length)
  end
  Integer(status)
rescue Errno::ECONNRESET, Errno::EPIPE
  nil
end

# 何も送らない接続を、Nginxが何秒後に閉じるか
idle = Thread.new do
  socket = connect
  send_request(socket, "GET")
  zero = now
  IO.select([socket], nil, nil, 8) && (now - zero).round(2)
end
rows = ARGV.map { |seconds|
  Thread.new do
    seconds = Integer(seconds)
    socket = connect
    first = send_request(socket, "GET", seconds)
    zero = now
    # 確認した直後に相手が閉じる場合も調べるため、少し前に確認し、少し後に送る
    sleep(zero + seconds - MARGIN - now)
    reused = usable?(socket)
    sleep(zero + seconds + MARGIN - now)
    socket = connect unless reused
    second = send_request(socket, "POST", seconds)
    {seconds:, first:, reused:, second:}
  end
}.map(&:value)
puts JSON.generate({margin: MARGIN, rows:, closed: idle.value})
