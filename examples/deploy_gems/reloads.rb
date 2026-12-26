# frozen_string_literal: true

# systemctl reload が終わるまでの秒数と、2つのワーカーが入れ替わるまでの秒数を5回測り、JSONで出力する。deploy ユーザーで実行する。
require "json"
now = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC) }
stats = -> { JSON.parse(`curl -s --unix-socket /srv/events/shared/control.sock http://localhost/stats`) }
rows = Array.new(5) do
  phase = stats.call["phase"]
  from = now.call
  system("systemctl", "--user", "reload", "events_puma_staging", exception: true)
  returned = now.call - from
  state = `systemctl --user is-active events_puma_staging`.strip
  sleep 0.1 until stats.call.then { it["phase"] > phase && it["old_workers"].zero? && it["booted_workers"] == it["workers"] }
  replaced = now.call - from
  sleep 1
  {returned: returned.round(2), state:, replaced: replaced.round(1), last: `systemctl --user is-active events_puma_staging`.strip}
end
puts JSON.generate(rows)
