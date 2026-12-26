#!/usr/bin/env bash
# 第96章の「サーバーの更新」。仮想マシンを2回起動し、Ubuntuの自動更新の前後を記録する。1回に10分ほどかかる。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のサーバー用のイメージ> bash server_update/record.sh
# イメージは https://cloud-images.ubuntu.com/releases/noble/release-20261017/ の ubuntu-24.04-server-cloudimg-amd64.img を使う。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); trap 'rm -rf -- "$work"' EXIT
for scene in ${LAB_SCENES:-default kept}; do
  mkdir -p "$work/$scene.lab" "$work/$scene"
  cp "$here"/{inside.sh,state.sh,after.sh,needrestart.conf,config.ru,puma.rb,probe.rb} "$work/$scene.lab/"; echo "$scene" > "$work/$scene.lab/scene"
  LAB_RUBY=1 LAB_REBOOT=1 LAB_NAME="rails-lab-update-$scene" bash "$here/../virtual_machine/run.sh" "$work/$scene.lab" "$work/$scene"
  if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/server_update_$scene"; cp -r "$work/$scene/out" "$LAB_WORK/server_update_$scene"; cp "$work/$scene/console.log" "$LAB_WORK/server_update_$scene/"; fi
  if [[ -e "$work/$scene/out/failed" ]]; then cat "$work/$scene/out/failed" >&2; exit 1; fi
  rm -f "$work/$scene"/{disk.qcow2,lab.tar}
done
if [[ -d "$work/default/out" && -d "$work/kept/out" ]]; then
  ruby "$here/collect.rb" "$work/default/out" "$work/kept/out" > "$work/records.json"; cp "$work/records.json" "$here/records.json"
fi
