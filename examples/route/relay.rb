# frozen_string_literal: true

# 離れた場所からの通信を再現するプロキシ。受信したデータを、片道20ミリ秒遅らせて転送する。
require "socket"
port, target, delay = ARGV.map { |v| Float(v) }
server = TCPServer.new("127.0.0.1", port.to_i)
loop do
  Thread.new(server.accept) do |near|
    far = TCPSocket.new("127.0.0.1", target.to_i)
    [near, far].each { |s| s.setsockopt(Socket::IPPROTO_TCP, Socket::TCP_NODELAY, 1) }
    [[near, far], [far, near]].map do |from, to|
      queue = Queue.new
      Thread.new do
        loop do
          data = from.readpartial(65_536)
          queue << [Process.clock_gettime(Process::CLOCK_MONOTONIC) + delay, data]
        end
      rescue EOFError, SystemCallError, IOError
        queue << nil
      end
      Thread.new do
        while (item = queue.pop)
          wait = item[0] - Process.clock_gettime(Process::CLOCK_MONOTONIC)
          sleep wait if wait.positive?
          to.write(item[1])
        end
        to.close_write
      rescue SystemCallError, IOError
        nil
      end
    end.each(&:join)
  end
end
