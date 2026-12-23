#!/usr/bin/env bash
# record.sh preload から呼び出す。MySQLを使わないので、bash preload/record.sh だけでも実行できる。
# ほかの処理とポートが重ならないように、専用のネットワークの中で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。preload/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  export work; unshare -Urn bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
stock=''
trap 'stop_puma; [[ -z "$stock" ]] || kill "$stock"' EXIT
ip link set lo up
cd "$work"
get() { curl -q -s --max-time 10 "http://127.0.0.1:9292$1"; }
# 使い方 boot <PRELOAD> <EAGER>　起動し、2つのワーカーの準備が終わるまで待つ。
boot() {
  : > loads.tsv; : > workers.tsv
  PRELOAD=$1 EAGER=$2 start_puma puma.log -C "$here/puma.rb" "$here/config.ru"
  until [[ $(grep -c booted puma.log) == "${WORKERS:-2}" ]]; do sleep 0.1; done
}
# どちらのワーカーも $2 の行を記録するまで、リクエストを2件ずつ送る。
both() { until [[ $(awk -v n="$2" '$2 == n {print $1}' loads.tsv | sort -u | wc -l) == 2 ]]; do get "$1" >/dev/null & get "$1" >/dev/null; wait $!; done; }

# 1　preload_app! と eager_load の組み合わせを変え、どのプロセスが読み込んだかを調べる。
for preload in 1 0; do
  for eager in 1 0; do
    boot $preload $eager
    cp loads.tsv "loads.$preload.$eager.boot"
    both /event served
    cp loads.tsv "loads.$preload.$eager.served"; cp workers.tsv "workers.$preload.$eager"; echo "$puma_pid" > "parent.$preload.$eager"
    stop_puma
  done
done

# 2　起動、読み取り、GC、書き換えの後のメモリ使用量
measure() {
  for pid in "$puma_pid" $(sort -k2 workers.tsv | cut -f1); do
    awk -v step="$1" '/^(Rss|Pss):/ {printf "%s\t%s\t%s\n", step, $1, $2}' "/proc/$pid/smaps_rollup"
  done >> "memory.$2"
}
for preload in 1 0; do
  boot $preload 1; both /event served; measure boot $preload
  for act in read gc write; do both "/memory?act=$act" $act; measure $act $preload; done
  stop_puma
done

# 3　接続とスレッドを、マスタープロセスで用意する場合とワーカーで用意する場合
ruby "$here/stock_server.rb" & stock=$!
until [[ -n "$(ss -Hltn 'sport = :9393')" ]]; do sleep 0.1; done
for start in parent worker; do
  export START=$start; boot 1 1
  ruby "$here/ask.rb" > "ask.$start"
  for _ in 1 2 3 4; do get /vacancy & done > "vacancy.$start"; wait $(jobs -p | grep -vE "^($puma_pid|$stock)$") || true
  grep -A1 WARNING puma.log > "warning.$start" || true
  stop_puma
done
unset START

# 4　ログイン中のユーザーの名前を保存する場所
: > viewer.tsv
for threads in 5 1; do
  WORKERS=0 THREADS=$threads boot 0 1 2>/dev/null
  for store in shared thread current; do
    if [[ $threads == 5 ]]; then
      get "/viewer?store=$store&name=ito&wait=0.6" > first & one=$!
      sleep 0.2; get "/viewer?store=$store&name=aoki" > second; wait $one
      printf 'overlap\t%s\t%s\t%s\n' $store "$(cat first)" "$(cat second)" >> viewer.tsv
    else
      get "/viewer?store=$store&name=ito" > first; get "/viewer?store=$store" > second
      printf 'after\t%s\t%s\t%s\n' $store "$(cat first)" "$(cat second)" >> viewer.tsv
    fi
  done
  stop_puma
done
ruby -rjson "$here/collect.rb" > result.json
