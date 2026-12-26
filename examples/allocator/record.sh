#!/usr/bin/env bash
# メモリの割り当て方を変え、同じリクエストを処理した後のPumaのメモリ使用量を比べる。bash allocator/record.sh で実行する。
# jemalloc は、ライブラリのファイルを環境変数 JEMALLOC で指定する。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。allocator/record.sh の $LINENO 行目を確認してください。" >&2' ERR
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
jemalloc=${JEMALLOC:-/usr/lib/x86_64-linux-gnu/libjemalloc.so.2}
rss() { awk '/^VmRSS:/ {print $2}' "/proc/$puma_pid/status"; }
for try in 1 2 3; do
  for allocator in glibc arena jemalloc; do
    unset MALLOC_ARENA_MAX LD_PRELOAD
    case $allocator in
      arena) export MALLOC_ARENA_MAX=2 ;;
      jemalloc) export LD_PRELOAD=$jemalloc ;;
    esac
    start_puma puma.log -b tcp://127.0.0.1:9292 -t 5:5 "$here/config.ru"
    unset MALLOC_ARENA_MAX LD_PRELOAD
    for step in 0 1 2 3 4; do
      [[ $step == 0 ]] || ruby "$here/send.rb" $((step * 500)) 500
      printf '%s\t%s\t%s\t%s\n' $allocator $try $((step * 500)) "$(rss)" >> rss.tsv
    done
    stop_puma
  done
done
ruby -rjson -e '
  rows = File.readlines("rss.tsv", chomp: true).map { |l| l.split("\t") }
  runs = rows.group_by(&:first).map do |allocator, list|
    tries = list.group_by { |r| r[1] }.values.map { |t| t.map { |r| (r[3].to_i / 1024.0).round } }
    {allocator:, tries:, rss: tries.sort_by(&:last)[1]} # 最後の値が中央の回を使う
  end
  puts JSON.pretty_generate({ruby: RUBY_VERSION, puma: "7.2.0", glibc: `ldd --version`[/\d+\.\d+$/], requests: [0, 500, 1000, 1500, 2000], runs:})
' > result.json
