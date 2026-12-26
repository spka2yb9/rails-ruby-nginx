#!/usr/bin/env bash
# OpenSearch を1台だけ起動し、イベントを同期する場面を記録する。認証とTLSは使わない。
set -euo pipefail
if [ "$(awk '/MemAvailable/ {print int($2 / 1024)}' /proc/meminfo)" -lt 4000 ]; then echo '空きメモリが足りません' >&2; exit 1; fi
search=$(docker run --rm -d --label rails-lab=dev -p 127.0.0.1::9200 -e discovery.type=single-node \
  -e DISABLE_SECURITY_PLUGIN=true -e DISABLE_INSTALL_DEMO_CONFIG=true -e OPENSEARCH_JAVA_OPTS='-Xms512m -Xmx512m' \
  opensearchproject/opensearch:3.10.1)
trap 'docker stop -t 2 "$search" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
for attempt in {1..20}; do
  port=$(docker port "$search" 9200/tcp 2>/dev/null | cut -d: -f2 || true)
  [[ -n "$port" ]] && break
  sleep 0.3
done
export OPENSEARCH_URL="http://127.0.0.1:${port:?OpenSearchのポートを取得できませんでした}" SEARCH_CONTAINER="$search"
started() { curl -sf -m 2 "$OPENSEARCH_URL/_cluster/health" >/dev/null; }
for attempt in {1..240}; do started && break; sleep 0.5; done
started || { echo 'OpenSearchが起動しませんでした' >&2; exit 1; }
BUNDLE_GEMFILE="$PWD/event_index/Gemfile" timeout 120 bundle exec ruby event_index/record.rb
