#!/usr/bin/env bash
# 第92章の「ステージング環境を開ける人を限る」。bash closed_staging/record.sh で実行する。MySQLとPumaは使わない。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。closed_staging/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  prepare_nginx
  export work; unshare -Urnm bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
trap stop_nginx EXIT
ip link set lo up; cd "$work"
sed "s|/etc/nginx/staging.htpasswd|staging.htpasswd|" "$here/nginx.conf" > nginx.conf
password=$(openssl rand -hex 12)
echo "team:$(openssl passwd -6 "$password")" > staging.htpasswd
start_nginx
: > result.tsv
# send <記録の名前> <curl のオプション…> <パス>
send() {
  local name=$1; shift
  local code; code=$(curl -q --noproxy '*' -s -D head -o /dev/null -w '%{http_code}' "${@:1:$#-1}" "http://127.0.0.1:8080${*: -1}")
  printf '%s\t%s\t%s\n' "$name" "$code" "$(sed -n 's/^WWW-Authenticate: \(.*\)\r$/\1/Ip' head)" >> result.tsv
}
send none /events/7
send right -u "team:$password" /events/7
send wrong -u team:x /events/7
send health /up
send webhook -X POST /webhooks/payments
send api -H 'Authorization: Bearer dummy' /api/v1/events/7
stop_nginx
ruby -rjson -e '
  rows = File.readlines("result.tsv", chomp: true).to_h { |l| n, c, a = l.split("\t"); [n, {status: c.to_i, asks: a}.compact] }
  log = File.readlines("logs/error.log", chomp: true).grep(/\[error\]/).map { |l| l[/\*\d+ (.*?), client:/, 1].sub(/: "\S*staging.htpasswd"/, ": \"/etc/nginx/staging.htpasswd\"") }
  puts JSON.pretty_generate(nginx: "1.30.6", requests: rows, log: log.uniq)' > result.json
