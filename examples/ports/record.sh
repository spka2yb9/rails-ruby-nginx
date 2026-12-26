#!/usr/bin/env bash
# 第63章の「接続元のポート番号の数」。bash ports/record.sh で実行する。MySQLは使わない。Dockerが必要。
# 接続元に使えるポート番号を101個に減らしたコンテナから、別のコンテナに300回リクエストを送る（1個は、サーバーの起動を確認する接続で使う）。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
name=rails-lab-ports-$$ image=ruby:3.4.12-slim
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; docker network rm "$name" >/dev/null 2>&1 || true' EXIT
docker network create "$name" >/dev/null
docker run -d --rm --name "$name" --network "$name" --network-alias search -v "$here/connect.rb:/connect.rb:ro" "$image" ruby /connect.rb server >/dev/null
result=$(for way in each reuse; do
  timeout 60 docker run --rm --network "$name" --sysctl net.ipv4.ip_local_port_range='40000 40100' \
    -v "$here/connect.rb:/connect.rb:ro" "$image" ruby /connect.rb "$way"
done)
usual=$(docker run --rm "$image" cat /proc/sys/net/ipv4/ip_local_port_range)
ruby -rjson -e 'puts JSON.pretty_generate(usual: ARGV[1].split.map(&:to_i), runs: ARGV[0].lines.map { JSON.parse(_1) })' "$result" "$usual" > "$here/records.json"
cat "$here/records.json"
