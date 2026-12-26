#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。Secrets Managerの値を取り出してからPumaを起動し、値を変えた前後を記録する。
out=/srv/out; mkdir -p $out /srv/events/config /srv/values /etc/events
exec > $out/inside.log 2>&1
set -x
cp /lab/{config.ru,no_database.rb,Gemfile,Gemfile.lock} /srv/events/; cp /lab/puma.rb /srv/events/config/
useradd --system --shell /usr/sbin/nologin deploy; chown -R deploy /srv/events
export DEBIAN_FRONTEND=noninteractive
apt-get update -q; apt-get install -yq --no-install-recommends jq nftables libyaml-0-2 libffi8 libgmp10
ruby=$(echo /home/*/.rbenv/versions/3.4.8/bin)
# AWSの代わりをするMotoの場所。本物のAWSでは、サーバーのIAMロールと、リージョンごとの接続先を使う
moto=$(cat /lab/moto)
printf 'AWS_ENDPOINT_URL=http://%s:5000\nAWS_ACCESS_KEY_ID=dummy\nAWS_SECRET_ACCESS_KEY=dummy\n' "$moto" > /srv/moto.env
set -a; . /srv/moto.env; AWS_PAGER=; AWS_REGION=ap-northeast-1; set +a
# パスワードの代わりの値。引用符がないとシェルが別の意味に読む文字を含める
printf %s "a&\$b #\"$(openssl rand -hex 8)" > /srv/values/before; printf %s "c;\$d \\ $(openssl rand -hex 8)" > /srv/values/after
secret() { jq -n --rawfile value "/srv/values/$1" '{DB_PASSWORD: $value, RAILS_MASTER_KEY: "0"}'; }
aws secretsmanager create-secret --name events/production --secret-string "$(secret before)" > /dev/null; echo before > /srv/values/current
echo RAILS_ENV=production > /etc/events/production.env
install -m 755 /lab/events-secrets /usr/local/bin/events-secrets
cat > /etc/systemd/system/puma.service <<UNIT
[Unit]
Description=Events Puma
Wants=network-online.target
After=network-online.target

[Service]
Type=exec
User=deploy
WorkingDirectory=/srv/events
Environment=PATH=$ruby:/usr/local/bin:/usr/bin:/bin BUNDLE_GEMFILE=/srv/events/Gemfile RACK_ENV=production
EnvironmentFile=/srv/moto.env
EnvironmentFile=/etc/events/production.env
ExecStart=/usr/bin/env bundle exec puma -C config/puma.rb
Restart=on-failure
RestartSec=3s

[Install]
WantedBy=multi-user.target
UNIT
mkdir -p /etc/systemd/system/puma.service.d; cp /lab/secrets.conf /etc/systemd/system/puma.service.d/
. /lab/state.sh
systemctl daemon-reload; systemctl enable --now puma.service
ready || { journalctl -u puma.service --no-pager | tail -40 > $out/failed; exit 1; }
state started
stat -c '%U %G %a' /run/events/secrets.env > $out/mode; stat -f -c %T /run/events > $out/filesystem

aws secretsmanager put-secret-value --secret-id events/production --secret-string "$(secret after)" > /dev/null; echo after > /srv/values/current
state changed

master=$(systemctl show -p MainPID --value puma.service); workers=$(pgrep -P "$master" | xargs)
kill -USR1 "$master"
for _ in {1..100}; do now=$(pgrep -P "$master" | xargs); [[ $(comm -12 <(tr ' ' '\n' <<< "$workers" | sort) <(tr ' ' '\n' <<< "$now" | sort) | wc -l) == 0 && $(wc -w <<< "$now") == 2 ]] && break; sleep 0.2; done
sleep 1; ready; echo "$workers -> $now" > $out/workers; state phased

# 接続を試みたパケットを捨てる。NATゲートウェイやセキュリティグループの設定を間違えたときと同じで、返事がない
cat > /usr/local/bin/lab-block <<BLOCK
#!/bin/sh
nft add table inet lab; nft add chain inet lab out '{ type filter hook output priority 0; }'; nft add rule inet lab out ip daddr $moto drop
BLOCK
chmod +x /usr/local/bin/lab-block; lab-block
began=$(date +%s.%N); systemctl restart puma.service; ready; echo "$(date +%s.%N) $began" | awk '{printf "%.1f", $1 - $2}' > $out/offline.seconds
state offline; journalctl -u puma.service -o cat --no-pager | grep -i 'timeout\|endpoint' | tail -3 > $out/offline.log
# 接続を待つ時間を指定しないと、AWS CLIは1回に60秒待つ。systemdが起動を待つ90秒を超え、前のファイルがあっても起動できない
sed 's/--cli-connect-timeout 5 --cli-read-timeout 5 //' /lab/events-secrets > /usr/local/bin/events-secrets
began=$(date +%s.%N); systemctl restart puma.service; echo "$(date +%s.%N) $began" | awk '{printf "%.1f", $1 - $2}' > $out/unlimited.seconds
systemctl stop puma.service; journalctl -u puma.service -o cat --no-pager | grep 'timed out' | tail -1 > $out/unlimited.log
install -m 755 /lab/events-secrets /usr/local/bin/events-secrets
nft delete table inet lab

began=$(date +%s.%N); systemctl restart puma.service; ready; echo "$(date +%s.%N) $began" | awk '{printf "%.1f", $1 - $2}' > $out/restarted.seconds
state restarted

# deploy だけの権限で、Pumaが使っている値のハッシュを調べる
runuser -u deploy -- bash -c "$(sed -n '/^#region hash$/,/^#endregion$/p' /lab/hash.sh)" > $out/hash 2>&1
label "$(sha256sum < /srv/values/after | cut -d' ' -f1)" > $out/hash.expected
printf 'DB_PASSWORD=%s\n' "$(cat /srv/values/after)" | sha256sum | cut -c1-12 >> $out/hash.expected
# cronのスクリプトと同じ方法で読む
runuser -u deploy -- env -i PATH=/usr/bin:/bin sh -c 'set -a; . /etc/events/production.env; . /run/events/secrets.env; printenv DB_PASSWORD' | tr -d '\n' | sha256sum | cut -d' ' -f1 > $out/cron.sha; label "$(cat $out/cron.sha)" > $out/cron
# Parameter Storeに同じ値を1つずつ保存し、取り出す部分だけを置き換えたスクリプトで、同じファイルになるかを調べる
cp /run/events/secrets.env /srv/values/file
aws ssm put-parameter --name /events/production/DB_PASSWORD --type SecureString --value "$(cat /srv/values/after)" > /dev/null
aws ssm put-parameter --name /events/production/RAILS_MASTER_KEY --type SecureString --value 0 > /dev/null
awk 'FNR == NR { if (!/^#/) new = new $0 "\n"; next } /^aws secretsmanager/ { printf "%s", new; skip = 2; next } skip { skip--; next } { print }' /lab/parameter_store.sh /lab/events-secrets > /usr/local/bin/events-parameters
bash /usr/local/bin/events-parameters; echo $? > $out/parameters.status
cmp <(sort /srv/values/file) <(sort /run/events/secrets.env) && echo same > $out/parameters; cat /usr/local/bin/events-parameters > $out/events-parameters
# 一重引用符を含む値では、前のファイルを残して失敗する
aws secretsmanager put-secret-value --secret-id events/production --secret-string '{"DB_PASSWORD":"it'"'"'s"}' > /dev/null
/usr/local/bin/events-secrets > $out/quote.log 2>&1; echo $? > $out/quote.status; in_file > $out/quote.file
aws secretsmanager put-secret-value --secret-id events/production --secret-string "$(secret after)" > /dev/null

# ユーザーごとのsystemdでは、先頭に + を付けたコマンドもそのユーザーで動く
uid=$(id -u deploy); printf '[Service]\nType=oneshot\nExecStart=+/bin/sh -c "id -un > %%t/who"\n' > /etc/systemd/user/who.service
loginctl enable-linger deploy; for _ in {1..50}; do [[ -S /run/user/$uid/systemd/private ]] && break; sleep 0.2; done
runuser -u deploy -- env XDG_RUNTIME_DIR=/run/user/$uid systemctl --user start who.service; cat /run/user/$uid/who > $out/who; loginctl disable-linger deploy

cat > /etc/systemd/system/after.service <<'UNIT'
[Unit]
After=network-online.target

[Service]
Type=oneshot
ExecStart=/bin/bash /lab/after.sh
TimeoutStartSec=300

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/block.service <<'UNIT'
[Unit]
After=network-online.target
Before=puma.service
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/lab-block

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable after.service; echo rebooted > /srv/phase; sync; systemctl reboot; sleep 120
