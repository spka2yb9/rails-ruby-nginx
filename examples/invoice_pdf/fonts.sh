#!/usr/bin/env bash
# Ubuntu 24.04のコンテナに日本語のフォントのパッケージを入れ、前後で使えるフォントを調べる。
set -euo pipefail
docker run --rm ubuntu:24.04 bash -euc '
export DEBIAN_FRONTEND=noninteractive
{ apt-get update; apt-get install -y --no-install-recommends fontconfig; } >/dev/null 2>&1
fc-list :lang=ja family | sort -u
echo --
apt-get install -y --no-install-recommends fonts-noto-cjk >/dev/null 2>&1
fc-list :lang=ja family | sort -u' | jq -Rn '[inputs] | {before: .[:index("--")], after: .[index("--") + 1:]}'
