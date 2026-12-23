#!/usr/bin/env bash
# record.sh threads から呼び出す。MySQLを使わないので、bash threads/record.sh だけでも実行できる。
# ほかの処理とポートが重ならないように、専用のネットワークの中で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。threads/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  export work; unshare -Urn bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
trap 'stop_puma' EXIT
ip link set lo up
cd "$work"
puma() { start_puma puma.log -b tcp://127.0.0.1:9292 "$@" "$here/config.ru"; }

# 1　ワーカーを1つ強制終了し、マスタープロセスが代わりを起動するまで
puma -w 2 -t 5:5 --tag events
list() { { ps -o pid=,ppid=,args= -p "$puma_pid"; ps --ppid "$puma_pid" -o pid=,ppid=,args= | grep puma; } > "ps.$1"; }
hit() { for _ in 1 2 3; do curl -q -s http://127.0.0.1:9292/short; echo; done > "hit.$1"; }
until [[ $(grep -c booted puma.log) == 2 ]]; do sleep 0.1; done
list before
victim=$(awk '/worker 0/ {print $1}' ps.before)
lines=$(wc -l < puma.log)
kill -KILL "$victim"; hit during
until [[ $(grep -c booted puma.log) == 3 ]]; do sleep 0.05; done
list after; hit later; tail -n +$((lines + 1)) puma.log > again.log
stop_puma

# 2　ワーカー数とスレッド数を変え、リクエストを同時に送る。どのリクエストの処理も0.3秒かかる。
for shape in 1x1 1x5 2x5; do
  if [[ $shape == 1* ]]; then w=0; else w=2; fi
  puma -w $w -t "${shape#*x}:${shape#*x}"
  for n in 4 12 24; do
    : > app.jsonl; ruby "$here/send.rb" $n wait > client.jsonl
    mkdir -p queue; mv app.jsonl "queue/$shape.$n.app"; mv client.jsonl "queue/$shape.$n.client"
  done
  stop_puma
done

# 3　処理の種類と、ワーカー数、スレッド数を変える。ほかの処理の影響を減らすため、3回測って最も短い回を使う。
for shape in 1x1 1x4 2x2 4x1; do
  if [[ $shape == 1* ]]; then w=0; else w=${shape%x*}; fi
  puma -w $w -t "${shape#*x}:${shape#*x}"
  mkdir -p kind
  for kind in wait calc both; do
    for try in 1 2 3; do
      : > app.jsonl; ruby "$here/send.rb" 4 $kind > client.jsonl
      mv app.jsonl "kind/$shape.$kind.$try.app"; mv client.jsonl "kind/$shape.$kind.$try.client"
    done
  done
  stop_puma
done

# 4　本文を1.5秒かけて送るリクエストがある場合。スレッドは1本。
for queue in true false; do
  echo "queue_requests $queue" > "$queue.rb"
  puma -C "$queue.rb" -t 1:1
  : > app.jsonl; ruby "$here/send.rb" slow > "slow.$queue.client"; mv app.jsonl "slow.$queue.app"
  stop_puma
done
ruby -rjson "$here/collect.rb" > result.json
