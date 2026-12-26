#!/usr/bin/env bash
# 引き継いだ受講管理アプリを調べるコマンドを実行し、出力を記録する。bash takeover/record.sh で実行する。Dockerが必要。
# Rails 7.2のgemは、BUNDLE_PATH か一時ディレクトリにインストールする。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export WORK=$(mktemp -d) SERVER= MYSQL_ROOT_PASSWORD="$(openssl rand -hex 18)"
trap '[[ -z "$SERVER" ]] || docker stop "$SERVER" >/dev/null; rm -rf -- "$WORK"' EXIT
export PATH="$(dirname "$(cd "$here/.." && ruby -e 'print RbConfig.ruby')"):/usr/bin:$PATH"
export BUNDLE_PATH="${BUNDLE_PATH:-$WORK/gems}" BUNDLE_GEMFILE= GIT_CONFIG_GLOBAL=/dev/null
cp -r "$here/app" "$WORK/courses"
SERVER=$(docker run --rm -d --label rails-lab=dev --tmpfs /var/lib/mysql -p 127.0.0.1::3306 \
  --add-host courses.example.com:127.0.0.1 -e MYSQL_ROOT_PASSWORD mysql:8.0.39)
(cd "$WORK/courses" && bundle install --quiet)
export DB_PORT="$(docker port "$SERVER" 3306/tcp | cut -d: -f2)"
ruby "$here/record.rb"
