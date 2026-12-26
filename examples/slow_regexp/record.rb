# frozen_string_literal: true

# 第53章の「入力によって処理が終わらなくなる正規表現」。文字数を変えて、一致しない文字列の照合にかかる時間を測る。
require "json"

#region slow
QUOTED = /\A((["']?)\w+\2\s?)*\z/
#endregion
#region fast
WRITTEN_OUT = /\A((?:"\w+"|'\w+'|\w+)\s?)*\z/
#endregion

def seconds(pattern, length)
  text = "#{'a' * length}!"
  times = Array.new(3) do
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    raise "一致するはずのない文字列に一致しました" if pattern.match?(text)

    Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
  end
  times.sort[1].round(4)
end
[%("moon" 'star' sky), "moon", ""].each { |t| raise t unless QUOTED.match?(t) && WRITTEN_OUT.match?(t) }
raise if [QUOTED, WRITTEN_OUT].any? { |p| p.match?(%("moon')) }

slow = [16, 20, 24].map { |n| { length: n, seconds: seconds(QUOTED, n) } }
fast = { length: 50_000, seconds: seconds(WRITTEN_OUT, 50_000) }
Regexp.timeout = 1 # config.load_defaults 8.0 以降の値
error = begin
  QUOTED.match?("#{'a' * 40}!")
rescue Regexp::TimeoutError => e
  "#{e.class}: #{e.message}"
end
puts JSON.pretty_generate(
  ruby: RUBY_VERSION, linear: [QUOTED, WRITTEN_OUT].map { |p| Regexp.linear_time?(p) }, slow:, fast:, error:
)
