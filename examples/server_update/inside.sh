#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。NginxとPumaを動かしたままUbuntuの自動更新を実行し、前後の状態を記録する。
# /lab/scene が kept なら、NginxとPumaを自動で再起動しない設定を加え、手で再起動した後と、マシンを再起動した後も記録する。
out=/srv/out; mkdir -p $out /srv/events/config
exec > $out/inside.log 2>&1
set -x
systemctl stop apt-daily.timer apt-daily-upgrade.timer
cp /lab/{config.ru,no_database.rb,probe.rb,Gemfile,Gemfile.lock} /srv/events/; cp /lab/puma.rb /srv/events/config/
useradd --system --shell /usr/sbin/nologin deploy; chown -R deploy /srv/events
export DEBIAN_FRONTEND=noninteractive
apt-get update -q; export NEEDRESTART_SUSPEND=1
apt-get install -yq --no-install-recommends nginx-light libyaml-0-2 libffi8 libgmp10
# 毎日更新しているサーバーに、OpenSSLとカーネルの修正が届いた日と同じ状態にする。カーネルは新しいパッケージが必要なので upgrade では変わらない。
apt-mark hold libssl3t64 openssl; apt-get upgrade -yq; apt-mark unhold libssl3t64 openssl
unset NEEDRESTART_SUSPEND
ruby=$(echo /home/*/.rbenv/versions/3.4.8/bin)
cat > /etc/nginx/sites-enabled/default <<'NGINX'
server {
  listen 80;
  location / { proxy_pass http://127.0.0.1:9292; }
}
NGINX
cat > /etc/systemd/system/puma.service <<UNIT
[Unit]
Description=Events Puma

[Service]
Type=exec
User=deploy
WorkingDirectory=/srv/events
Environment=PATH=$ruby:/usr/bin:/bin BUNDLE_GEMFILE=/srv/events/Gemfile RACK_ENV=production RAILS_ENV=production
ExecStart=/usr/bin/env bundle exec puma -C config/puma.rb
Restart=on-failure
RestartSec=3s

[Install]
WantedBy=multi-user.target
UNIT
[[ $(cat /lab/scene) == kept ]] && cp /lab/needrestart.conf /etc/needrestart/conf.d/events.conf
systemctl daemon-reload; systemctl enable --now puma.service; systemctl restart nginx.service
ready() { for _ in {1..150}; do [[ $(curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1/up) == 200 ]] && return 0; sleep 0.2; done; return 1; }
ready || { journalctl -u puma.service --no-pager | tail -40 > $out/failed; exit 1; }
. /lab/state.sh
state before
cp /etc/apt/apt.conf.d/{20auto-upgrades,50unattended-upgrades} $out/; systemctl cat apt-daily-upgrade.timer > $out/timer
$ruby/ruby /srv/events/probe.rb > $out/requests & sleep 3
date +%s.%N > $out/started; unattended-upgrade -v > $out/upgrade 2>&1; date +%s.%N > $out/finished
sleep 10; touch /srv/stop; wait
cp /var/log/apt/history.log /var/log/unattended-upgrades/*.log $out/
journalctl -u puma.service -u nginx.service -o short-unix --no-pager > $out/journal
ready; state upgraded
[[ $(cat /lab/scene) == kept ]] || exit 0
systemctl restart nginx.service puma.service; sleep 1; ready; state restarted
cat > /etc/systemd/system/after.service <<'UNIT'
[Service]
Type=oneshot
ExecStart=/bin/bash /lab/after.sh

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable after.service; sync; systemctl reboot; sleep 120
