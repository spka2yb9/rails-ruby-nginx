#!/usr/bin/env bash
# 第76章の「パスワードとAPIキー」。仮想マシンを1回起動し、中で2回再起動する。5分ほどかかる。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash server_secrets/record.sh　（準備は virtual_machine/run.sh の先頭を参照）
# AWSには接続せず、AWSのAPIの代わりをする Moto をDockerで起動する。仮想マシンにはAWS CLI（/usr/local/aws-cli）も渡す。値は記録のたびに作り、JSONには残さない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); mkdir -p "$work/lab.src" "$work/vm"
id=$(docker run -d --rm motoserver/moto:latest); trap 'docker rm -f "$id" >/dev/null; rm -rf -- "$work"' EXIT
cp "$here"/{events-secrets,secrets.conf,parameter_store.sh,hash.sh,config.ru,puma.rb,state.sh,inside.sh,after.sh} "$work/lab.src/"
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$id" > "$work/lab.src/moto"
LAB_RUBY=1 LAB_REBOOT=1 LAB_FILES="usr/local/aws-cli usr/local/bin/aws" LAB_NAME=rails-lab-secrets bash "$here/../virtual_machine/run.sh" "$work/lab.src" "$work/vm"
if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/server_secrets"; cp -r "$work/vm/out" "$LAB_WORK/server_secrets"; cp "$work/vm/console.log" "$LAB_WORK/server_secrets/"; fi
if [[ -e "$work/vm/out/failed" ]]; then cat "$work/vm/out/failed" >&2; exit 1; fi
ruby "$here/collect.rb" "$work/vm/out" "$(aws --version | grep -o 'aws-cli/[0-9.]*' | cut -d/ -f2)" > "$work/records.json"
cp "$work/records.json" "$here/records.json"
