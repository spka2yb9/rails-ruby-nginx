#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。PumaとNginxをsystemdで起動し、メモリが足りなくなる操作を場面ごとに記録する。
echo -1000 > /proc/self/oom_score_adj # 記録するプログラムは、OOM Killerの対象から外す
out=/srv/out; mkdir -p $out /srv/events/config
exec > $out/inside.log 2>&1
set -x
cp /lab/* /srv/events/; mv /srv/events/puma.rb /srv/events/config/
useradd --system --shell /usr/sbin/nologin deploy
export DEBIAN_FRONTEND=noninteractive
apt-get update -q; apt-get install -yq --no-install-recommends libyaml-0-2 libffi8 libgmp10 nginx-light
ruby=$(echo /home/*/.rbenv/versions/3.4.8/bin); export PATH=$ruby:$PATH
cat > /etc/nginx/sites-enabled/default <<'NGINX'
server {
  listen 80;
  access_log /var/log/nginx/access.log;
  location / { proxy_pass http://127.0.0.1:9292; proxy_http_version 1.1; proxy_buffering off; }
}
NGINX
systemctl reload nginx || systemctl restart nginx
cat > /etc/systemd/system/puma.service <<UNIT
[Unit]
Description=Events Puma

[Service]
Type=exec
User=deploy
WorkingDirectory=/srv/events
Environment=PATH=$ruby:/usr/bin:/bin BUNDLE_GEMFILE=/srv/events/Gemfile RACK_ENV=production RAILS_ENV=production
Environment=RAILS_LOG_FILE=/srv/events/production.log ROWS=300000 WAY=all WORKERS=4
ExecStart=/usr/bin/env bundle exec puma -C config/puma.rb
Restart=on-failure
RestartSec=3s

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
{ uname -r; systemctl --version | head -1; nginx -v 2>&1; nproc; swapon --show | wc -l; systemctl show -p DefaultOOMPolicy --value; } > $out/server
ready() { for _ in {1..60}; do [[ $(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1/up) == 200 && $(pgrep -fc 'puma: cluster worker') == "$1" ]] && return 0; sleep 0.3; done; return 1; }
# scene <名前> <ワーカーの数> <ユニットに足す行…>
scene() {
  local name=$1 workers=$2 since; shift 2
  mkdir -p /etc/systemd/system/puma.service.d
  printf '%s\n' '[Service]' "$@" > /etc/systemd/system/puma.service.d/lab.conf
  : > /srv/events/csv.log; : > /srv/events/production.log; chown -R deploy /srv/events
  systemctl daemon-reload; systemctl reset-failed puma.service; systemctl restart puma.service
  ready "$workers" || { journalctl -u puma.service --no-pager | tail -40 > $out/failed; exit 1; }
  sleep 1; echo 3 > /proc/sys/vm/drop_caches; sleep 1
  free -m > $out/$name.free; since=$(date +%s.%N)
  vmstat -n 1 45 > $out/$name.vmstat & ruby /srv/events/load.rb 45 > $out/$name.load; wait
  journalctl -u puma.service -o short-unix --since "@$since" --no-pager > $out/$name.puma
  journalctl -k -o short-unix --since "@$since" --no-pager --grep 'killed process' > $out/$name.kernel
  systemctl show puma.service -p NRestarts -p OOMPolicy -p MemoryMax > $out/$name.show
  cp /srv/events/csv.log $out/$name.csv; cp /srv/events/production.log $out/$name.rails
}
scene stop 4
scene continue 4 OOMPolicy=continue
scene lines 4 Environment=WAY=lines
scene limit 4 OOMPolicy=continue MemoryMax=1200M
scene two 2 Environment=WORKERS=2
sync
