#!/usr/bin/env bash
# 第76章の「サーバーに接続できる人」。仮想マシンを1回起動し、公開鍵の登録、置き換え、sudoの許可を記録する。3分ほどかかる。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash server_access/record.sh　（準備は virtual_machine/run.sh の先頭を参照）
# 鍵は記録のたびに作り、終わったら消す。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/lab.src/keys" "$work/vm"
printf 'instance-id: lab\nlocal-hostname: app03\n' > "$work/vm/meta-data"
for name in kato matsumoto ishii github-actions; do ssh-keygen -q -t ed25519 -N '' -C "$name" -f "$work/lab.src/keys/$name"; done
cd "$work/lab.src"
# 手で足してきた今の一覧と、リポジトリに置く一覧
cat keys/{kato,ishii,github-actions,matsumoto}.pub > now_app01
cat keys/{kato,ishii,github-actions}.pub > now_app03
cat keys/{kato,matsumoto,github-actions}.pub > deploy_keys
cp "$here"/{inside.sh,deploy_sudo,deploy_sudo_typo} .
tar -cf keys.tar keys; rm -r keys
ruby "$here/first_boot.rb" "$here/user_data.yaml" "$here/../infra/nginx/events.conf" deploy_keys "$here/../virtual_machine/user-data" > "$work/vm/user-data"
bash "$here/../virtual_machine/run.sh" "$work/lab.src" "$work/vm"
if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/server_access"; cp -r "$work/vm/out" "$LAB_WORK/server_access"; cp "$work/vm/console.log" "$LAB_WORK/server_access/"; fi
ruby "$here/collect.rb" "$work/vm/out" > "$work/records.json"
cp "$work/records.json" "$here/records.json"
