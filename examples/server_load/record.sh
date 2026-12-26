#!/usr/bin/env bash
# 第86章の「CPUとディスクの待ち」。仮想マシンを起動するので、8分ほどかかる。準備は virtual_machine/run.sh の先頭を参照。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash server_load/record.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); export LAB_NAME=rails-lab-vm-load LAB_LIMIT=1200
trap 'docker stop -t 1 "$LAB_NAME" >/dev/null 2>&1 || true; wait; rm -rf -- "$work"' EXIT
# 本文と同じ大きさ（MB）のログが入ったディスクを作る
mkdir "$work/logs"
sizes=(246 391 383 178 120 120 120)
for n in "${!sizes[@]}"; do
  name=production.log; [[ $n == 0 ]] || name+=".$n"
  { yes "Completed 200 OK in 12ms (ActiveRecord: 3.1ms)" || true; } | head -c "${sizes[$n]}M" > "$work/logs/$name"
done
PATH=$PATH:/usr/sbin:/sbin mke2fs -q -t ext4 -d "$work/logs" "$work/slow.raw" 2G; rm -r "$work/logs"
bash "$here/../virtual_machine/run.sh" "$here" "$work" & run=$!
# 仮想マシンのコンソールに「LAB:」で始まる行が出たら、割り当てるCPUを0.6個分に減らす
while kill -0 $run 2>/dev/null; do
  if grep -q 'LAB: ' "$work/console.log" 2>/dev/null; then docker update --cpus 0.6 "$LAB_NAME" >/dev/null; break; fi
  sleep 1
done
wait $run
if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/server_load"; cp -r "$work/out" "$LAB_WORK/server_load"; fi
ruby "$here/collect.rb" "$work/out" > "$work/records.json"
cp "$work/records.json" "$here/records.json"
