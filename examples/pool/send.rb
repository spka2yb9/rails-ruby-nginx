# frozen_string_literal: true

# リクエストを送り、送った時刻、レスポンスを受け取った時刻、ステータスコードを1行ずつ出力する。
#   ruby send.rb many <件数> <書き方>　0.03秒ずつずらして送る
#   ruby send.rb cause <原因>　先に遅くなる原因を作り、0.1秒後に申し込みを1件送る。その0.6秒後にMySQLの状態を調べる
require "json"
require "net/http"
require "mysql2"

def ask(id, path, method: "Post")
  sent = Time.now.to_f
  response = Net::HTTP.start("127.0.0.1", 9292, nil, read_timeout: 15) { |http| http.request(Net::HTTP.const_get(method).new(path, "X-Id" => id.to_s)) }
  puts({ id: id.to_s, sent:, got: Time.now.to_f, status: response.code.to_i }.to_json)
end
def database
  Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "recorder", password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")
end
RESERVE = "/events/12/reservations?account_id=1&style="
mode, *rest = ARGV
if mode == "many"
  count, style = rest
  Array.new(count.to_i) { |i| Thread.new { sleep 0.03 * i; ask(i + 1, RESERVE + style) } }.each(&:join)
else
  cause, = rest
  watch = database
  others =
    case cause
    when "thread" then Array.new(5) { Thread.new { ask("other", "/slow", method: "Get") } }
    when "pool" then Array.new(2) { Thread.new { ask("other", "#{RESERVE}within&wait=1.2") } }
    when "lock"
      held = Queue.new
      holder = Thread.new { database.then { |c| c.query("BEGIN"); c.query("SELECT * FROM events WHERE id = 12 FOR UPDATE"); held << 1; sleep 1.2; c.query("COMMIT") } }
      held.pop
      [holder]
    else []
    end
  sleep 0.1
  target = Thread.new { ask("target", "#{RESERVE}seat#{"&slow=1" if cause == "sql"}") }
  sleep 0.6
  at = Time.now.to_f
  mine = watch.thread_id
  list = watch.query("SHOW FULL PROCESSLIST").to_a.reject { |r| r["Id"] == mine || r["User"] != "recorder" }
  locks = watch.query("SELECT trx_state, trx_query FROM information_schema.innodb_trx WHERE trx_state = 'LOCK WAIT'").to_a
  puts({ watch: at, list: list.map { |r| r.slice("Command", "State", "Info") }, locks: }.to_json)
  [target, *others].each(&:join)
end
