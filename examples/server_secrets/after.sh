#!/usr/bin/env bash
# マシンを再起動した後に動く。1回目は何も変えずに、2回目はSecrets Managerに接続できない状態で起動したときを記録する。
exec >> /srv/out/after.log 2>&1
set -x
. /lab/state.sh
if [[ $(cat /srv/phase) == rebooted ]]; then
  ready; state rebooted
  systemctl enable block.service; echo blocked > /srv/phase; sync; systemctl reboot; sleep 120
fi
sleep 40; state blocked
journalctl -b -u puma.service -o cat --no-pager > /srv/out/blocked.log
nft delete table inet lab; began=$(date +%s.%N); ready; echo "$(date +%s.%N) $began" | awk '{printf "%.1f", $1 - $2}' > /srv/out/recovered.seconds
state recovered
tar -cf /dev/vdd -C /srv out; sync; systemctl poweroff
