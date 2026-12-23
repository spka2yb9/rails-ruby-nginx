#!/usr/bin/env bash
#region script
log=/srv/events/shared/log/production.log
cp "$log" "$1/"
truncate -s 0 "$log"
echo "終わりました。"
#endregion
