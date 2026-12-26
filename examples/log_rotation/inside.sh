#!/usr/bin/env bash
# record.sh がコンテナの中で実行する。設定ごとにログを分割し、書いた行がどのファイルに残ったかを数える。
set -euo pipefail
dir=/srv/events/shared/log
{ apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq logrotate ruby; } >/dev/null 2>&1
useradd -m deploy
install -d -o deploy -g deploy -m 775 "$dir"

# /etc/logrotate.conf から読み込まれる、アプリの設定だけを残す
rm -f /etc/logrotate.d/*
force() { logrotate --force /etc/logrotate.conf; }

# rotate <名前>　標準入力の設定で1回分割する
rotate() {
  cat > /etc/logrotate.d/events; chmod 644 /etc/logrotate.d/events
  rm -f "$dir"/* /var/lib/logrotate/status /tmp/written
  # 1日分の120MBのログ
  runuser -u deploy -- ruby -e 'line = "Completed 200 OK in 12ms (Views 3.1ms)\n"; File.write(ARGV[0], line * (120_000_000 / line.bytesize))' "$dir/production.log"
  runuser -u deploy -- ruby /lab/writer.rb &
  local writer=$!; sleep 1
  local status=0; force 2>/tmp/error || status=$?
  local at; at=$(stat -c %s "$dir/production.log"); sleep 1
  pkill -TERM -P "$writer" -f writer.rb || kill -TERM "$writer"; wait "$writer" || true
  ruby -rjson -e '
    name, status, at, dir = ARGV
    lines = ->(file) { File.exist?(file) ? File.foreach(file).filter_map { |l| l[/line=(\d+)/, 1]&.to_i } : [] }
    now, old = lines.("#{dir}/production.log"), lines.("#{dir}/production.log.1")
    written = Integer(File.read("/tmp/written"))
    puts JSON.generate(name:, status: Integer(status), error: File.read("/tmp/error").strip, written:, kept: (now | old).size,
      after: now.size, old_last: old.max, size: File.size("#{dir}/production.log"), files: Dir.children(dir).sort)
  ' "$1" "$status" "$at" "$dir" >> /tmp/runs
}

rotate rename < <(sed '/copytruncate/d' /lab/events)
rotate no_su < <(sed '/^ *su /d' /lab/events)
# Ubuntuの /etc/logrotate.conf にある「su root adm」も消して、su がどこにもない設定を試す
cp /etc/logrotate.conf /tmp/logrotate.conf; sed -i '/^su /d' /etc/logrotate.conf
rotate no_global_su < <(sed '/^ *su /d' /lab/events)
cp /tmp/logrotate.conf /etc/logrotate.conf
rotate copytruncate < /lab/events

# 20回分割して、残るファイルを調べる
rm -f "$dir"/* /var/lib/logrotate/status
for i in $(seq 20); do runuser -u deploy -- sh -c "echo day=$i >> $dir/production.log"; force; done
runuser -u deploy -- sh -c "echo today >> $dir/production.log"
ruby -rjson -e '
  puts JSON.pretty_generate(version: `logrotate --version 2>&1`[/[\d.]+/], defaults: File.readlines("/etc/logrotate.conf", chomp: true).grep(/\A[a-z]/), runs: File.readlines("/tmp/runs").map { JSON.parse(_1) },
    kept_files: Dir.children(ARGV[0]).sort_by { |f| f[/\d+/].to_i })
' "$dir"
