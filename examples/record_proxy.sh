#!/usr/bin/env bash
# 転送先は、record_server.sh が起動してPIDを確認したPumaだけにする。
set -euo pipefail
: "${LAB_PORT:?bash record.sh proxy から実行してください}"
examples=$(cd "$(dirname "$0")" && pwd)
source "$examples/record_https.sh"
work=$(mktemp -d)
trap 'stop_nginx; rm -rf -- "$work"' EXIT
cd "$work"
mkdir -p logs tmp public/assets
printf '受付は18時からです。\n' > public/assets/guide.txt
[[ -z "$(ss -Hltn 'sport = :8443 or sport = :9293')" ]] ||
  { echo '8443番ポートか9293番ポートが、ほかのプロセスで使われています。' >&2; exit 1; }
request() {
  curl -q --noproxy '*' --max-time 8 -siS --cacert cert.pem \
    --resolve "$1:8443:127.0.0.1" "https://$1:8443/$2"
}
prepare_nginx
# 接続の拒否と、証明書のホスト名の不一致。どちらもHTTPのリクエストを送る前にエラーになる。
if request events.test events/7 >connection 2>&1; then exit 1; else [[ $? -eq 7 ]]; fi
cp "$examples/events.nginx.conf" nginx.conf
start_nginx
if request other.test events/7 >certificate 2>&1; then exit 1; else [[ $? -eq 60 ]]; fi
[[ ! -s logs/access.log ]]
request events.test events/7 >event
request events.test events/8 >absent
request events.test assets/guide.txt >asset
request events.test assets/missing.txt >missing
stop_nginx
# リクエストを送るURLは変えずに、転送先のポート番号だけを変える。
sed -i 's/127.0.0.1:9292/127.0.0.1:9293/' nginx.conf
start_nginx
request events.test events/7 >bad7
request events.test events/8 >bad8
for event in 7 8; do
  curl -q --noproxy '*' --max-time 8 -siS "http://127.0.0.1:9292/events/$event" >"direct$event"
done
stop_nginx
ruby -rjson - > result.json <<'RUBY'
def marked(file, pattern)
  File.read(file)[pattern] || abort("出力に見つかりませんでした　#{file} #{pattern}")
end
lines = File.readlines("logs/access.log", chomp: true)
abort("アクセスログの行数が想定と違います") unless lines.size == 6
def observation(file, line, path, status, upstream, body)
  head = marked(file, /^HTTP\/1\.1 #{status}\b[ A-Za-z]*/)
  expected = "GET #{path} #{status} upstream=#{upstream} upstream_status=#{upstream == '-' ? '-' : status}"
  abort("アクセスログの内容が想定と違います　#{file}") unless line == expected
  { head:, body: marked(file, body), access: line }
end
record = {
  nginx: marked("version", %r{nginx/[\d.]+}),
  connection: marked("connection", /curl: \(7\) Failed to connect to events\.test(?::| port )8443/),
  certificate: marked("certificate", /curl: \(60\) SSL: no alternative certificate subject name matches target host ?name ['"]other\.test['"]/),
  event: observation("event", lines[0], "/events/7", 200, "127.0.0.1:9292", /天体観測会/),
  absent: observation("absent", lines[1], "/events/8", 404, "127.0.0.1:9292", /このイベントはありません/),
  asset: observation("asset", lines[2], "/assets/guide.txt", 200, "-", /受付は18時からです。/),
  missing: observation("missing", lines[3], "/assets/missing.txt", 404, "-", /(?<=<title>)404 Not Found/),
  missingError: marked("logs/error.log", %r{public/assets/missing\.txt" failed \(2: No such file or directory\)}),
  bad7: observation("bad7", lines[4], "/events/7", 502, "127.0.0.1:9293", /(?<=<title>)502 Bad Gateway/),
  bad8: observation("bad8", lines[5], "/events/8", 502, "127.0.0.1:9293", /(?<=<title>)502 Bad Gateway/),
  connectError: marked("logs/error.log", /connect\(\) failed \(111: Connection refused\) while connecting to upstream/),
}
%w[direct7 direct8].zip([:event, :absent]).each do |file, key|
  %i[head body].each { |field| marked(file, Regexp.new(Regexp.escape(record[key][field]))) }
end
puts JSON.pretty_generate(record)
RUBY
cp result.json "$examples/proxy_records.json"
cat result.json
