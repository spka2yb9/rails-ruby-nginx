# frozen_string_literal: true

require "json"

# 現在のスレッドが使ったCPU時間
def (CPU = Object.new).now = Process.clock_gettime(Process::CLOCK_THREAD_CPUTIME_ID)

#region work
# I/O待ちの代わり。待っている間はCPUを使わない。
WAIT = ->(seconds) { sleep seconds }
# CPUで計算を続ける処理。このスレッドが使ったCPU時間で、終わりを判定する。
CALC = lambda do |seconds|
  start = CPU.now
  nil until CPU.now - start > seconds
end
#endregion

KINDS = {
  "wait" => -> { WAIT.(0.3) },
  "calc" => -> { CALC.(0.3) },
  "both" => -> { WAIT.(0.15); CALC.(0.15) }
}.freeze

run(lambda do |env|
  kind = env["PATH_INFO"].delete_prefix("/")
  return [200, {}, ["ok"]] if kind == "up"

  start = Time.now.to_f
  KINDS[kind]&.call
  line = { id: env["HTTP_X_ID"], pid: Process.pid, thread: Thread.current.name[/\d+$/].to_i, start:, end: Time.now.to_f }
  File.write("app.jsonl", "#{line.to_json}\n", mode: "a")
  [200, {}, [Process.pid.to_s]]
end)
