#!/usr/bin/env bash
# 第15章「時刻を固定するテスト」の記録。examples/ で bash record.sh clock_zones を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 同じRubyのコードを、タイムゾーンが日本時間のPCと、UTCのサーバーの2通りで実行する。
set -euo pipefail
cd "$(dirname "$0")"
pc=$(TZ=Asia/Tokyo bundle exec ruby zone.rb)
server=$(TZ=UTC bundle exec ruby zone.rb)
printf '{"pc": %s, "server": %s}' "$pc" "$server" | ruby -rjson -e 'puts JSON.pretty_generate(JSON.parse($stdin.read))' >records.json
