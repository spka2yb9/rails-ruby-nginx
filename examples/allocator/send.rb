# frozen_string_literal: true

# 10のスレッドから、合わせて ARGV[1] 件のリクエストを送る。番号は ARGV[0] から数える。
require "net/http"

first, count = ARGV.map(&:to_i)
queue = Queue.new((first...first + count).to_a).close
Array.new(10) do
  Thread.new do
    Net::HTTP.start("127.0.0.1", 9292) do |http|
      while (id = queue.pop)
        http.get("/#{id}").value
      end
    end
  end
end.each(&:join)
