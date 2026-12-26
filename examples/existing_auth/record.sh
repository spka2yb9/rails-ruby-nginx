#!/usr/bin/env bash
# 第13章「既存アプリの認証を読む」の記録。examples/ で bash record.sh existing_auth を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 自分で書いたログイン、Railsの認証ジェネレーター、Deviseの3つのアプリで、同じ操作を同じ順番で行う。
# アプリは一時ディレクトリに作り、最後に削除する。パスワードは毎回作り、Cookieやトークンの値と一緒に記録から除く。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile" BUNDLE_SILENCE_ROOT_WARNING=1

# generate <アプリ> <引数…>　ネットワークにつながらない状態でジェネレーターを実行し、出力を残す。
generate() { (cd "$work/$1" && unshare -Urn bin/rails generate "${@:2}") >>"$work/$1.txt" 2>&1; }
# operate <アプリ>　画面とモデルを追加し、アプリ専用のデータベースにマイグレーションを適用してから操作する。
operate() {
  cp -r "$here/club/shared/." "$here/club/$1/." "$work/$1/"
  # Railsは先の日時のマイグレーションを受け付けないので、ジェネレーターが作ったファイルの次になる日時を付ける。
  cp "$here/club/create_reservations.rb" "$work/$1/db/migrate/$(date -u -d '+1 minute' +%Y%m%d%H%M%S)_create_reservations.rb"
  find "$work/$1/app" -name '*.rb' -exec sed -i '/^ *#\(end\)\?region/d' {} +
  (cd "$work/$1" && export DATABASE_URL="mysql2://root:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/club_$1" \
    && bin/rails db:create db:migrate >/dev/null && bin/rails runner "$here/$1.rb" "$work/$1.json")
}
own() { RAILS_ENV=test bundle exec ruby "$here/own.rb" "$work/own.json" >/dev/null; }
generated() { generate generated authentication; operate generated; }
devise() { export RAILS_GROUPS=devise; generate devise devise:install; generate devise devise User; operate devise; (cd "$work/devise" && bin/rails routes -g sign_ >"$work/routes.txt"); }

(cd "$work" && unshare -Urn bundle exec rails new generated --name club --database=mysql --skip-bundle --skip-git --skip-docker --skip-kamal \
  --skip-ci --skip-rubocop --skip-brakeman --skip-bundler-audit --skip-bootsnap --skip-solid --skip-hotwire --skip-jbuilder \
  --skip-javascript --skip-thruster >/dev/null)
cp -r "$work/generated" "$work/devise"
own & generated & devise &
for job in $(jobs -p); do wait "$job"; done

bundle exec ruby "$here/collect.rb" "$work" >"$work/records.json"
cp "$work/records.json" "$here/records.json"
