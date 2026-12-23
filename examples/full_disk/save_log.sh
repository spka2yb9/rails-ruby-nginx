#!/usr/bin/env bash
#region script
# 使用率が上限以上のときだけ、ログを別のディスクに保存してから空にする。
set -euo pipefail
log=/srv/events/shared/log/production.log
keep=${1:?保存先のディレクトリを指定してください}
limit=${2:-80}
copy="$keep/$(hostname)-production.log"

used() { df --output=pcent /srv | tail -n 1 | tr -dc 0-9; }
stop() { echo "中止しました　$1" >&2; exit 1; }

if (( $(used) < limit )); then
  echo "使用率は$(used)%です。何もしません。"
  exit 0
fi
[[ "$(df --output=target "$keep" | tail -n 1)" != /srv ]] ||
  stop "保存先も /srv にあります"
[[ ! -e "$copy" ]] || stop "同じ名前のファイルがあります"
cp "$log" "$copy" || { rm -f "$copy"; stop "ログを保存できません"; }
cmp -s -n "$(stat -c %s "$copy")" "$log" "$copy" ||
  stop "保存した内容が元のログと違います"

truncate -s 0 "$log"
(( $(used) < limit )) || stop "ログを空にしても使用率が$(used)%です"
echo "保存して空にしました。使用率は$(used)%です。"
#endregion
