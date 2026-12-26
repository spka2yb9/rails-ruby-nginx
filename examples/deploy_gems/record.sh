#!/usr/bin/env bash
# 第69章の「gemが用意するタスク」。仮想マシンを1回起動し、capistrano3-pumaとcapistrano-sidekiqでデプロイした結果を記録する。12分ほどかかる。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash deploy_gems/record.sh　（準備は virtual_machine/run.sh の先頭を参照）
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/lab.src" "$work/vm"
printf 'instance-id: lab\nlocal-hostname: web01\n' > "$work/vm/meta-data"
cp "$here"/{inside.sh,probe.rb,reloads.rb,hook.rb} "$work/lab.src/"
cp "$here/phased/puma.rb" "$work/lab.src/phased.rb"
# 再起動の完了を待つタスクは、第69章で書いたものをそのまま使う
cp "$here/../rollout/capistrano/config/deploy.rb" "$work/lab.src/rollout.rb"
for name in app capistrano; do tar -cf "$work/lab.src/$name.tar" -C "$here/$name" .; done
BUNDLE_GEMFILE="$here/app/Gemfile" ruby -e 'require "bundler/setup"; puts Bundler.bundle_path.to_s.delete_suffix("/ruby/3.4.0")' > "$work/lab.src/gems"
LAB_RUBY=1 LAB_GEMFILE="$here/app/Gemfile" LAB_LIMIT=${LAB_LIMIT:-1500} LAB_NAME=rails-lab-deploy-gems bash "$here/../virtual_machine/run.sh" "$work/lab.src" "$work/vm"
if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/deploy_gems"; cp -r "$work/vm/out" "$LAB_WORK/deploy_gems"; cp "$work/vm/console.log" "$LAB_WORK/deploy_gems/"; fi
if [[ -e "$here/collect.rb" ]]; then ruby "$here/collect.rb" "$work/vm/out" > "$work/records.json"; cp "$work/records.json" "$here/records.json"; fi
