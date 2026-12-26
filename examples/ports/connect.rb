# frozen_string_literal: true

# ruby connect.rb server　　　　1行届くたびに ok と返すサーバー
# ruby connect.rb each / reuse　同じ接続先に300回リクエストを送る。each は毎回接続を作り直し、reuse は1本の接続を使う
require "json"
require "socket"

if ARGV[0] == "server"
  server = TCPServer.new("0.0.0.0", 9200)
  loop { Thread.new(server.accept) { |socket| socket.puts("ok") while socket.gets; socket.close } }
end

connect = -> { TCPSocket.new("search", 9200) }
ask = ->(socket) { socket.puts("GET"); socket.gets or raise EOFError }
begin
  connect.call.close
rescue Errno::ECONNREFUSED, Socket::ResolutionError
  sleep 0.2
  retry
end
done, error = 0, nil
kept = connect.call if ARGV[0] == "reuse"
300.times do
  socket = kept || connect.call
  ask.(socket)
  socket.close unless kept
  done += 1
rescue SystemCallError => e
  error = "#{e.class}: #{e.message}"
  break
end
waiting = File.readlines("/proc/net/tcp").count { |line| line.split[3] == "06" }
puts JSON.generate(way: ARGV[0], done:, error:, waiting:, range: File.read("/proc/sys/net/ipv4/ip_local_port_range").split.map(&:to_i))
