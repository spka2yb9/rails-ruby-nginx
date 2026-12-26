#!/usr/bin/env bash
# 第78章の「ブラウザでの表示時間」。bash page_speed/record.sh で実行する。MySQLは使わない。DockerとChromeが必要。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。page_speed/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
export work; work=$(mktemp -d)
trap 'stop_nginx; stop_puma; rm -rf -- "$work"' EXIT
prepare_nginx
free_port() { ruby -rsocket -e 'puts TCPServer.new("127.0.0.1", 0).addr[1]'; }
mkdir -p "$work/public/assets/events" "$work/photos"
cat "$here/../../src/index.css" "$here/../../src/course.css" "$here/page.css" > "$work/public/assets/application.css"

# 1　写真を描き、縮小する。
node "$here/photo.mjs" "$work/photos/drawn.jpg"
docker image inspect rails-lab-vips >/dev/null 2>&1 || docker build -q -t rails-lab-vips "$here" >/dev/null
docker run --rm --user "$(id -u):$(id -g)" -v "$here:/lab:ro" -v "$work/photos:/w" rails-lab-vips ruby /lab/resize.rb > "$work/photo.json"
cp "$work"/photos/sky.{jpg,webp} "$work/public/assets/events/"

# 2　gzipを使わない設定と使う設定で、募集ページを開く。
cd "$work"
export NGINX_PORT PUMA_PORT RAILS_LOG_FILE="$work/rails.log"
PUMA_PORT=$(free_port)
PUMA_READY="http://127.0.0.1:$PUMA_PORT/up" start_puma puma.log -e production -t 5:5 -b "tcp://127.0.0.1:$PUMA_PORT" "$here/config.ru"
measure() { # <gzipのonかoff> <結果のファイル> <条件…>
  NGINX_PORT=$(free_port)
  sed "s/gzip on;/gzip $1;/; s/NGINX_PORT/$NGINX_PORT/; s/PUMA_PORT/$PUMA_PORT/" "$here/nginx.conf" > nginx.conf
  start_nginx; node "$here/measure.mjs" "${@:3}" > "$2"; stop_nginx
}
measure off plain.json original small size
: > rails.log
measure on rest.json gzip lazy
grep -o 'Completed 200 OK in .*' rails.log | sed 's/ | GC:.*/)/' | sort -t' ' -k5 -V | awk '{ line[NR] = $0 } END { print line[int((NR + 1) / 2)] }' > log
ruby -rjson -e '
  read = ->(name) { JSON.parse(File.read(name)) }
  plain, rest = read["plain.json"], read["rest.json"]
  puts JSON.pretty_generate(chrome: rest["chrome"], log: File.read("log").strip, photo: read["photo.json"], scenes: plain["results"].merge(rest["results"]))
' > result.json
cp result.json "$here/records.json"
cat "$here/records.json"
