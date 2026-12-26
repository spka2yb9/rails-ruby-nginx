#!/usr/bin/env bash
# マシンを再起動した後の状態を記録し、結果をディスクに書いて電源を切る。
for _ in {1..150}; do [[ $(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1/up) == 200 ]] && break; sleep 0.2; done
. /lab/state.sh
state rebooted
tar -cf /dev/vdd -C /srv out; sync; systemctl poweroff
