#!/usr/bin/env bash
# record.sh status から呼び出す。MySQLを使わないので、bash status/record.sh だけでも実行できる。
# ほかのプロセスやポートが混ざらないように、専用のネットワークとプロセスの一覧の中で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。status/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  export work; unshare -Urnpf --mount-proc bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
trap 'stop_puma' EXIT
ip link set lo up; mount -t tmpfs tmpfs /srv
umask 022
state=/srv/events/shared/puma.state log=/srv/events/shared/log/puma.log site=http://127.0.0.1:9292/events/12
processes="ps -eo user,pid,ppid,args | grep '[p]uma'"
ports="ss -ltn | grep -E 'Recv-Q|:929'"
control="bundle exec pumactl -S $state"
spare="$control stats | tail -n 1 | jq -c '.worker_status[] | {index, booted} + (.last_status | {busy_threads, backlog, pool_capacity})'"
page="curl -sS --max-time 2 -o /dev/null -w '%{http_code}\n' $site"

# アプリのディレクトリを作り直し、設定ファイルをコピーする。2つ目以降の引数で始まる行は、設定から削除する。
site_of() {
  out="$work/$1"; mkdir -p "$out"; cd /; rm -rf /srv/events
  mkdir -p /srv/events/shared/log /srv/events/releases/20270701090000/config; ln -s releases/20270701090000 /srv/events/current; cd /srv/events/current
  cp "$here/config.ru" .; cp "$here/puma.rb" config/; for line in "${@:2}"; do sed -i "/^$line/d" config/puma.rb; done
}
boot() { PUMA_READY="${1:-$site}" start_puma "$out/start.log" -C config/puma.rb; until [[ $(grep -c booted $log) -ge 2 ]]; do sleep 0.1; done; }
# 使い方 run <名前> <コマンド>　コマンドと、ターミナルに出力された内容を記録する。
run() { { echo "$2"; bash -c "$2" 2>&1 || true; } > "$out/out.$1"; }
# ほかのユーザーの代わりに実行する。権限がなくてもファイルを読める管理者の特権（ケイパビリティ）を外し、読み取りを拒否させる。
other() { { echo "$2"; setpriv --bounding-set=-all --inh-caps=-all bash -c "$2" 2>&1 || true; } > "$out/out.$1"; }
stats() { $control stats | tail -n 1; }
# ワーカーの状態がマスタープロセスに届くまで待つ。
checked() { stats | jq -r '[.worker_status[].last_checkin] | min'; }
fresh() { local was; was=$(checked); until [[ "$(checked)" != "$was" ]]; do sleep 0.2; done; }
ask() { for _ in $(seq "$1"); do curl -q -s -o /dev/null --max-time "$(($2 + 8))" "$site?wait=$2" & done; }
kill_all() { kill -KILL $(pgrep -f puma) || true; wait || true; puma_pid=''; }

# 1　stateファイルの権限
for permission in default narrow; do
  site_of "permission.$permission" "$([[ $permission == default ]] && echo state_permission || echo NONE)"
  boot; run ps "$processes"; run ls "ls -l $state"; run cat "cat $state"
  # ほかのユーザーの代わりに実行する間は、「その他のユーザー」に許可された権限だけを残す。
  if [[ $permission == default ]]; then chmod 444 $state; other other.cat "cat $state"; other stop "$control stop"
  else chmod 000 $state; other other.cat "cat $state"; other other.stop "$control stop"; chmod 600 $state; run stop "$control stop"; fi
  wait "$puma_pid" || true; puma_pid=''; run after "$processes"
done
# 古いstateファイルが残っている状態で、権限を指定して起動する。
site_of permission.old; echo '---' > $state; boot; run ls "ls -l $state"; stop_puma

# 2　コントロールサーバーとstateファイルの設定の有無
site_of control.none activate_control_app; boot; run status "$control status"; run stats "$control stats"; stop_puma
site_of control.url state_; boot
run status "bundle exec pumactl -F config/puma.rb status"; run stats "bundle exec pumactl -F config/puma.rb stats"; stop_puma
site_of control.both; boot; fresh; run ps "$processes"; run status "$control status"; run stats "$control stats"
run jq "$control stats | tail -n 1 | jq '{workers, booted_workers, old_workers}'"; stop_puma

# 3　リクエストの件数を変え、送った直後と、次にワーカーの状態が届いた後の値を比べる。
# 使い方 load <件数> <条件>　ワーカーへの振り分けは毎回変わるので、本文で説明する状態になるまで、起動からやり直す。
load() {
  while :; do
    site_of "load.$1"; boot; fresh
    ask "$1" 9; sleep 0.5; stats > "$out/soon.json"
    fresh; stats > "$out/later.json"; kill_all
    if jq -e "[.worker_status[].last_status] | $2" "$out/later.json" > /dev/null; then break; fi
  done
}
load 4 'map(.busy_threads) == [2, 2]'
load 10 'map(.backlog) == [1, 0]'
load 14 'all(.backlog > 0)'

# 4　応答しなくなる原因を4通り用意し、同じコマンドを実行する。
look() { run ps "$processes"; run ss "$ports"; run curl "$page"; run status "$control status"; run stats "$spare"; run log "grep '^\[' $log | tail -n 4"; }
site_of case.busy; boot; fresh; ask 14 20; sleep 1; fresh; look; kill_all
site_of case.boot; sed -i '3i ENV.fetch("MEMBER_SERVICE_URL")' config.ru; sed -i '/^workers/a preload_app! false' config/puma.rb
bundle exec puma -C config/puma.rb > "$out/start.log" 2>&1 & puma_pid=$!
sleep 6; for _ in 1 2 3; do curl -q -s -o /dev/null --max-time 25 $site & done; sleep 0.5
# ワーカーは起動に失敗するたびに作り直される。2つとも動いている瞬間が記録できるまで、ps を実行し直す。
look; until [[ $(grep -c 'cluster worker' "$out/out.ps") -eq 2 ]]; do run ps "$processes"; done; kill_all
site_of case.port; sed -i 's/9292/9293/' config/puma.rb; boot http://127.0.0.1:9293/; fresh; look; stop_puma
site_of case.down; boot; fresh; kill_all; look
cd "$work"; ruby -rjson "$here/collect.rb" > result.json
