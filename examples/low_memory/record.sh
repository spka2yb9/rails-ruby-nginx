#!/usr/bin/env bash
# 第65章の「メモリ不足とOOM Killer」。メモリが2GBの仮想マシンを起動するので、4分ほどかかる。準備は virtual_machine/run.sh の先頭を参照。
# 使い方　LAB_IMAGE=<Ubuntu 24.04のイメージ> bash low_memory/record.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}"); trap 'rm -rf -- "$work"' EXIT
LAB_RUBY=1 bash "$here/../virtual_machine/run.sh" "$here" "$work"
if [[ -e "$work/out/failed" ]]; then cat "$work/out/failed" >&2; exit 1; fi
if [[ -n "${LAB_WORK:-}" ]]; then rm -rf "$LAB_WORK/low_memory"; cp -r "$work/out" "$LAB_WORK/low_memory"; fi
ruby "$here/collect.rb" "$work/out" > "$work/records.json"
cp "$work/records.json" "$here/records.json"
