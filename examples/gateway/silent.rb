# frozen_string_literal: true

# 接続を受け付けないサーバー。accept待ちのキュー（backlog）を先に埋めて、新しい接続に応答がない状態を作る。
require "socket"
server = Socket.new(:INET, :STREAM)
server.setsockopt(:SOCKET, :REUSEADDR, true)
server.bind(Addrinfo.tcp("127.0.0.1", 9294))
server.listen(0)
held = Array.new(3) { Socket.new(:INET, :STREAM).tap { |s| s.connect_nonblock(Addrinfo.tcp("127.0.0.1", 9294), exception: false) } }
$stdout.puts "ready #{held.size}"
$stdout.flush
sleep
