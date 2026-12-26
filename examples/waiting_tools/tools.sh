# 第11部の実行結果を記録するときに共通で使う関数。呼び出し元が作った一時ディレクトリ $work の中だけで動かす。
# Nginxは、Dockerのイメージ nginx:1.30.6 から実行ファイルとライブラリを取り出して動かす。
tools=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
export BUNDLE_GEMFILE="$tools/Gemfile"
unset DATABASE_URL RAILS_MASTER_KEY WEB_CONCURRENCY PORT RAILS_MAX_THREADS
nginx_pid='' puma_pid=''

need_free() {
  for port in "$@"; do
    [[ -z "$(ss -Hltn "sport = :$port")" ]] || { echo "${port}番ポートを使用中です。" >&2; exit 1; }
  done
}
prepare_nginx() {
  mkdir -p "$work/bin" "$work/logs" "$work/tmp"
  local image
  image=$(docker create nginx:1.30.6)
  docker cp "$image:/usr/sbin/nginx" "$work/bin/" >/dev/null
  docker run --rm --entrypoint ldd nginx:1.30.6 /usr/sbin/nginx | grep -oE '/[^ ]+' |
    while read -r lib; do docker cp -L "$image:$lib" "$work/bin/" >/dev/null; done
  docker rm "$image" >/dev/null
}
nginx() { "$work/bin/ld-linux-x86-64.so.2" --library-path "$work/bin" "$work/bin/nginx" -p "$work/" -c "$work/nginx.conf" -e "$work/logs/error.log" "$@"; }
start_nginx() {
  nginx -t 2>"$work/logs/check" || { cat "$work/logs/check" >&2; exit 1; }
  rm -f "$work/logs/nginx.pid"
  nginx
  until [[ -s "$work/logs/nginx.pid" ]]; do sleep 0.05; done
  nginx_pid=$(cat "$work/logs/nginx.pid")
}
stop_nginx() {
  [[ -n "$nginx_pid" ]] || return 0
  kill -QUIT "$nginx_pid" 2>/dev/null || true
  while kill -0 "$nginx_pid" 2>/dev/null; do sleep 0.1; done
  nginx_pid=''
}
make_certificate() {
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=$1" \
    -addext "subjectAltName=DNS:$1" -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
}
# start_puma <Pumaのログ> <puma のオプション…>
start_puma() {
  local log=$1; shift
  bundle exec puma "$@" >"$log" 2>&1 &
  puma_pid=$!
  for _ in {1..150}; do
    if curl -q --noproxy '*' -s -o /dev/null --max-time 1 "${PUMA_READY:-http://127.0.0.1:9292/up}"; then return 0; fi
    kill -0 "$puma_pid" 2>/dev/null || break
    sleep 0.2
  done
  head -14 "$log" >&2; echo 'Pumaが起動しませんでした。' >&2; exit 1
}
stop_puma() {
  [[ -n "$puma_pid" ]] || return 0
  kill -TERM "$puma_pid" 2>/dev/null || true
  wait "$puma_pid" 2>/dev/null || true
  puma_pid=''
}
