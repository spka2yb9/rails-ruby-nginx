#!/usr/bin/env bash
# 第86章の「ログの分割」。bash log_rotation/record.sh で実行する。MySQLは使わない。Dockerと、logrotateとRubyを取得するためのネットワークが必要。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
docker run --rm --name rails-lab-logrotate -v "$here:/lab:ro" ubuntu:24.04 timeout 500 bash /lab/inside.sh > "$here/records.new"
mv "$here/records.new" "$here/records.json"
cat "$here/records.json"
