# 実行記録を作るNginxを起動、停止する共通の関数。呼び出し元が作った一時ディレクトリの中で起動する。
nginx="${NGINX_BIN:-nginx}"
master=''
stop_nginx() {
  if [[ -n "$master" ]]; then
    kill -QUIT "$master" 2>/dev/null || true
    wait "$master" || true
    master=''
  fi
}
prepare_nginx() {
  "$nginx" -v 2>version
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=events.test' \
    -addext 'subjectAltName=DNS:events.test' -keyout key.pem -out cert.pem 2>cert.log
}
start_nginx() {
  "$nginx" -p "$work/" -c "$work/nginx.conf" -e stderr -t
  "$nginx" -p "$work/" -c "$work/nginx.conf" -e stderr -g 'daemon off;' &
  master=$!
  for attempt in {1..50}; do
    if ! kill -0 "$master" 2>/dev/null; then break; fi
    if ss -Hltnp 'sport = :8443' | grep -Fq "pid=$master,"; then return; fi
    sleep 0.1
  done
  echo '実行記録を作るNginxの起動を確認できませんでした。' >&2
  exit 1
}
