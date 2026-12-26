#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。CPUとディスクの使い方を変えて、vmstat とロードアベレージを記録する。
out=/srv/out log=/srv/events/shared/log; mkdir -p $out $log /var/incident
exec > $out/inside.log 2>&1
set -x
mount -o ro /dev/vde $log
{ uname -r; nproc; } > $out/server
apt-get update -q; apt-get install -yq --no-install-recommends rsync
# measure <名前> [any]  PCで動くほかの処理にCPUを使われた（stが5%以上の）記録は使わず、取り直す。any なら1回だけ取る
calm() { awk 'NR > 3 && $17 >= 5 { bad = 1 } END { exit bad }' $out/$1.vmstat; }
measure() {
  for _ in {1..40}; do
    vmstat -n 1 6 > $out/$1.vmstat
    [[ ${2:-} == any ]] || calm $1 && break
  done
  cat /proc/loadavg > $out/$1.load
  top -b -n 1 | sed -n '1p;3p' > $out/$1.top; ps -eo state,args | grep '^[RD] ' | grep -v 'ps -eo\|\[' > $out/$1.ps
}
# count <名前> <番号>  まだ読んでいない古いログから、500を数え終わるまでの時間（秒）
count() { local from; from=$(date +%s.%N); grep -c ' 500 ' $log/production.log.$2 >/dev/null; echo "$(date +%s.%N) - $from" | awk '{print $1 - $3}' > $out/$1.count; }
copy() { local f; for f in production.log production.log.1 production.log.2 production.log.3; do cp $log/$f /var/incident/ & done; }
stop() { kill $(jobs -p); wait; echo 3 > /proc/sys/vm/drop_caches; } 2>/dev/null # 読み込んだログをメモリから消し、次もディスクから読ませる
for _ in {1..30}; do [[ $(awk '{print ($1 < 0.3)}' /proc/loadavg) == 1 ]] && break; sleep 5; done
measure idle; count idle 4
# 1秒に2MBまでに制限して、1つずつ別のディスクへコピーする。1分たってから測る
rsync --bwlimit=2m $log/production.log.1 /var/incident/again & sleep 60; measure limited; count limited 6; stop
# 4つのログを同時にコピーする。取り直すときは、コピーも始め直す
for _ in {1..6}; do copy; sleep 60; measure disk any; stop; calm disk && break; done
copy; count disk 5; stop
# 圧縮を続ける4つのプロセスを、2つのCPUで動かす
for _ in 1 2 3 4; do gzip -9 < /dev/zero > /dev/null & done; sleep 60; measure busy; stop
# 仮想マシンに割り当てるCPUを0.6個分に減らし、圧縮を続けるプロセスを2つ動かす
echo 'LAB: CPUの割り当てを減らす' > /dev/ttyS0; sleep 8
for _ in 1 2; do gzip -9 < /dev/zero > /dev/null & done; sleep 15; measure steal any; stop
sync
