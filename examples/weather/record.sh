#!/usr/bin/env bash
# 天気予報サービスの遅れが、ほかの画面にどう影響するかを調べる。bash weather/record.sh で実行する。
# ほかの処理とポートが重ならないように、専用のネットワークの中で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。weather/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  export work; unshare -Urn bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
weather=''
trap 'stop_puma; [[ -z "$weather" ]] || kill "$weather"' EXIT
ip link set lo up
cd "$work"
ruby "$here/weather_server.rb" & weather=$!
until [[ -n "$(ss -Hltn 'sport = :9393')" ]]; do sleep 0.1; done
export WEATHER_HOST=127.0.0.1
for mode in before limited breaker; do
  : > app.jsonl
  WEATHER_MODE=$mode start_puma puma.log -b tcp://127.0.0.1:9292 -t 5:5 "$here/config.ru"
  ruby "$here/send.rb" > "$mode.client"
  cp app.jsonl "$mode.app"
  kill -KILL "$puma_pid"; wait "$puma_pid" 2>/dev/null || true; puma_pid=''
done
# スレッドが実行中のメソッドを調べる。workers を指定すると、マスタープロセスのスレッドだけが返る。
for workers in 0 2; do
  WEATHER_MODE=before start_puma puma.log -b tcp://127.0.0.1:9292 -w "$workers" -t 5:5 \
    -S "$work/puma.state" --control-url "unix://$work/pumactl.sock" --control-token token "$here/config.ru"
  for _ in 1 2 3 4 5; do curl -sm 3 -H 'X-Id: 1' http://127.0.0.1:9292/events/7 > curl.log & done
  sleep 1.5
  bundle exec pumactl -S "$work/puma.state" thread-backtraces | tail -n 1 > "threads-$workers.json"
  pkill -KILL -P "$puma_pid" || true
  kill -KILL "$puma_pid"; wait "$puma_pid" 2>/dev/null || true; puma_pid=''
done
# GETは、読み取りがタイムアウトすると自動で1回やり直す。
ruby -rnet/http -rjson -e '
  times = [{}, {max_retries: 0}].map do |extra|
    start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    begin
      Net::HTTP.start("127.0.0.1", 9393, open_timeout: 1, read_timeout: 1, **extra) { |http| http.get("/forecast") }
    rescue Net::ReadTimeout
      (Process.clock_gettime(Process::CLOCK_MONOTONIC) - start).round(1)
    end
  end
  puts JSON.generate(times)' > retries.json
ruby -rjson "$here/collect.rb" > result.json
