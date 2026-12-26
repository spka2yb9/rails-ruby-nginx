# frozen_string_literal: true

# 1秒かかるリクエストを、引数の件数だけ同時に送り、ステータスコードごとに数える。
require "net/http"
require "json"

results = Array.new(Integer(ARGV[0])) {
  Thread.new do
    Net::HTTP.new("127.0.0.1", 8080).get("/slow").code
  rescue EOFError, Errno::ECONNRESET
    "closed"
  end
}.map(&:value)
puts JSON.generate(results.tally)
