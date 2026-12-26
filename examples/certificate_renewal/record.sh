#!/usr/bin/env bash
# 第24章の「証明書の期限と更新」。bash certificate_renewal/record.sh で実行する。MySQLは使わない。Dockerが必要。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
work=$(mktemp -d)
trap 'stop_nginx; rm -rf -- "$work"' EXIT
need_free 8443
prepare_nginx
cd "$work"
mkdir -p public/assets
printf '受付は18時からです。\n' > public/assets/guide.txt
cp "$here/../events.nginx.conf" nginx.conf
# issue <日数>　有効期限までの日数を指定して、秘密鍵と証明書を作る。0なら1時間前に期限が切れた証明書にする
issue() {
  ruby -ropenssl -e '
    days = Integer(ARGV[0])
    key = OpenSSL::PKey::RSA.new(2048)
    cert = OpenSSL::X509::Certificate.new
    cert.version, cert.serial, cert.public_key = 2, Time.now.to_i, key.public_key
    cert.subject = cert.issuer = OpenSSL::X509::Name.parse("/CN=events.test")
    cert.not_before = Time.now - 90 * 86_400
    cert.not_after = days.zero? ? Time.now - 3600 : Time.now + days * 86_400
    factory = OpenSSL::X509::ExtensionFactory.new(cert, cert)
    cert.add_extension(factory.create_extension("subjectAltName", "DNS:events.test"))
    File.write("key.pem", key.to_pem)
    File.write("cert.pem", cert.sign(key, "SHA256").to_pem)
  ' "$1"
}
in_file() { openssl x509 -noout -enddate -in cert.pem; }
from_server() { openssl s_client -connect 127.0.0.1:8443 -servername events.test </dev/null 2>/dev/null | openssl x509 -noout -enddate; }
step() { printf '%s\t%s\t%s\n' "$1" "$(in_file)" "$(from_server)" >> steps; }

issue 20; start_nginx; step before
issue 90; step replaced
nginx -s reload; sleep 1; step reloaded
# 期限の切れた証明書に置き換えると、curl は証明書を検証できない
issue 0; nginx -s reload; sleep 1
if curl -q --noproxy '*' --max-time 8 -sS --cacert cert.pem --resolve events.test:8443:127.0.0.1 \
  https://events.test:8443/assets/guide.txt > expired 2>&1; then exit 1; else [[ $? -eq 60 ]]; fi
[[ ! -s logs/access.log ]]
ruby -rjson -e '
  steps = File.readlines("steps", chomp: true).to_h { |line| name, *ends = line.split("\t"); [name, ends.map { _1.delete_prefix("notAfter=") }] }
  puts JSON.pretty_generate(steps:, expired: File.read("expired").lines.first.strip)
' > result.json
cp result.json "$here/records.json"
cat "$here/records.json"
