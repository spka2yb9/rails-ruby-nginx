#!/usr/bin/env bash
# record.sh gateway から呼び出す。引数は、使い捨てのMySQLのコンテナ名。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。gateway/record.sh の $LINENO 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?}" "${LAB_PASSWORD:?}" "${1:?}"
here=$(cd "$(dirname "$0")" && pwd)
export work; work=$(mktemp -d); silent=''
source "$here/../waiting_tools/tools.sh"
trap 'stop_nginx; stop_puma; [[ -z "$silent" ]] || kill "$silent"; rm -rf -- "$work"' EXIT
need_free 8080 9292 9294
cd "$work"; prepare_nginx
bundle exec ruby "$here/../route/seed.rb"
configure() { sed "s/PORT/$1/; s/BUFFERING/$2/; s#FILES#$work#" "$here/nginx.conf" > nginx.conf; [[ -z "${3:-}" ]] || sed -i '/#region rosters/,/#endregion/d' nginx.conf; }
send() { curl -q --noproxy '*' --max-time 12 -sS -H 'Host: events.example.com' "$@"; }
clean() { : > app.events; : > rails.log; : > logs/access.log; : > logs/clock.log; : > logs/error.log; }
site=http://127.0.0.1:8080
export RAILS_LOG_FILE="$work/rails.log"

# 1　写真の送信方法を切り替え、回線の遅いユーザーとほかのユーザーのリクエストを同時に送る。スレッドは1本。
#    accel では、Railsがファイルの場所だけを返し、Nginxが同じ大きさのファイルを読み込んで送信する。
mkdir -p private/photos; head -c 104848000 /dev/zero > private/photos/12.zip
for buffering in on off accel; do
  path=photos.zip; [[ $buffering != accel ]] || path=photos
  configure 9292 "${buffering/accel/on}"
  # 1秒のタイムアウトは3の記録だけで使う。ここで使うと、募集ページが504になることがある。
  sed -i 's/proxy_read_timeout 1s/proxy_read_timeout 10s/' nginx.conf
  start_puma puma.log -t 1:1 -b tcp://127.0.0.1:9292 "$here/config.ru"
  # 起動して最初のリクエストだけにかかる時間を含めないように、同じURLを一度ずつ開いてから測る。
  start_nginx; for url in events/12 "events/12/$path"; do send -o /dev/null -H 'X-Member: 5' "$site/$url"; done; clean
  start=$(date +%s.%N)
  send -o "photos.$buffering" -H 'X-Member: 5' --limit-rate 40M "$site/events/12/$path" & slow=$!
  sleep 0.5; asked=$(date +%s.%N)
  send -f -o /dev/null "$site/events/12"; served=$(date +%s.%N)
  wait $slow; received=$(date +%s.%N)
  [[ $(stat -c %s "photos.$buffering") -eq 104848000 ]]; rm "photos.$buffering"
  { echo "$start start"; echo "$asked asked"; echo "$served served"; echo "$received received"; cat app.events; } > "buffer.$buffering"
  if [[ $buffering == accel ]]; then
    # ログインしていない人のリクエストと、ファイルの場所を直接指定したリクエスト
    for url in events/12/photos private/photos/12.zip; do send -o /dev/null -w '%{http_code}\n' "$site/$url"; done > guard
  fi
  stop_nginx; stop_puma
done

# 2　アップロードするファイルのサイズと、上限の設定
: > size.tsv
for limit in default large; do
  configure 9292 on "$([[ $limit == large ]] || echo no)"
  start_puma puma.log -t 5:5 -b tcp://127.0.0.1:9292 "$here/config.ru"
  start_nginx
  for size in 200000 2000000 12000000; do
    head -c "$size" /dev/zero > upload.csv; clean
    code=$(send -o /dev/null -w '%{http_code}' -H 'Content-Type: text/csv' --data-binary @upload.csv "$site/events/12/rosters" 2>/dev/null || true)
    printf '%s\t%s\t%s\t%s\t%s\n' "$limit" "$size" "$code" "$(grep -c upload app.events || true)" "$(cut -c1-400 logs/error.log | tail -1)" >> size.tsv
  done
  stop_nginx; stop_puma
done

# 3　同じ申し込みを、7つの条件で送る。
ruby "$here/silent.rb" > silent.log & silent=$!
sleep 1
rows() { docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$database" mysql -h127.0.0.1 -urecorder -N rails_lab_recording -e 'SELECT COUNT(*) FROM reservations'; }
database=$1
for case in ok read closed app client refused connect; do
  port=9292; query=''; limit=12
  case $case in
    read) query='?wait=2' ;; closed) query='?die=1' ;; app) query='?pay=1' ;; client) query='?wait=0.8'; limit=0.4 ;;
    connect) port=9294 ;;
  esac
  configure $port on
  if [[ $case == refused || $case == connect ]]; then stop_puma
  else start_puma puma.log -w 2 -t 5:5 -b tcp://127.0.0.1:9292 "$here/config.ru"; fi
  start_nginx
  if [[ -n "$puma_pid" ]]; then for _ in {1..10}; do send -o /dev/null "$site/events/12" & done; send -o /dev/null -X POST "$site/events/12/reservations?pay=1"; send -o /dev/null -X POST "$site/events/12/reservations?pay=1"; sleep 0.4; fi
  before=$(rows); clean; lines=$(wc -l < puma.log)
  start=$(date +%s.%N)
  code=$(send --max-time $limit -o body -w '%{http_code} %{time_total}' -X POST "$site/events/12/reservations$query" 2>curl.err || true)
  done_at=$(date +%s.%N)
  # 画面を閉じた時刻は、curlが測った時間から求める。curlの終了を待った後の時刻を使うと、Nginxが気づいた時刻より後になる。
  [[ $case != client ]] || done_at=$(ruby -e 'puts ARGV.sum(&:to_r).to_f' "$start" "${code#* }")
  sleep 1.6
  mkdir "$case"; { echo "$start start"; echo "$done_at got"; } > "$case/user"
  echo "${code% *}" > "$case/code"; echo $(( $(rows) - before )) > "$case/saved"; cp curl.err "$case/"
  mv app.events rails.log logs/access.log logs/clock.log logs/error.log "$case/"
  tail -n +$((lines + 1)) puma.log | grep Worker > "$case/puma" || true
  stop_nginx; stop_puma
done
ruby -rjson "$here/collect.rb" > result.json
cp result.json "$here/records.json"; cat result.json
