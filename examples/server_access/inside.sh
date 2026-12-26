#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。最初の起動で登録された内容を調べ、公開鍵の一覧とsudoの許可を変えながら接続する。
out=/srv/out; mkdir -p $out
exec > $out/inside.log 2>&1
{ cloud-init --version 2>&1; sudo --version | head -1; ssh -V 2>&1; } > $out/versions
home=/home/deploy/.ssh
stat -c '%U %a' $home/authorized_keys > $out/first_boot; ssh-keygen -lf $home/authorized_keys >> $out/first_boot
{ systemctl is-active nginx; nginx -T 2>/dev/null | grep client_max_body_size; } > $out/first_boot_nginx
grep -v '^#' /etc/sudoers.d/90-cloud-init-users > $out/ubuntu_sudo
tar -xf /lab/keys.tar -C /root; chmod 600 /root/keys/*
# 接続元と接続先に、教材のサブネットと同じ範囲のアドレスを使う。10.0.0.25は踏み台サーバーの代わり
for address in 10.0.0.25 10.0.1.11 10.0.1.13; do ip address add $address/32 dev lo; done
printf '10.0.1.11 app01\n10.0.1.13 app03\n' >> /etc/hosts
printf '[Service]\nExecStart=/usr/bin/sleep infinity\n' > /etc/systemd/system/puma.service
systemctl daemon-reload; systemctl start puma.service

# 使い方　connect 鍵の名前 サーバー コマンド
connect() { timeout 20 ssh -b 10.0.0.25 -i "/root/keys/$1" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o LogLevel=ERROR "deploy@$2" "$3" 2>&1; echo "exit $?"; }
# 使い方　try 場面の名前 サーバー　4人分の鍵で接続する
try() {
  local since; since=$(date '+%F %T'); sleep 1
  for person in kato matsumoto ishii github-actions; do connect $person "$2" whoami > "$out/$1.$person"; done
  sleep 1; journalctl -t sshd --since "$since" -o cat > "$out/$1.log"
}
# 使い方　put 一覧 所有者 権限
put() { install -o "$2" -g "$2" -m "$3" "/lab/$1" $home/authorized_keys; }
put now_app01 deploy 600; try now_app01 app01
put now_app03 deploy 600; try now_app03 app03
# 接続している間に一覧を置き換える
connect ishii app03 'sleep 5; whoami' > $out/session & sleep 2; put deploy_keys deploy 600; wait
try applied app03
put deploy_keys root 600; try root_owner app03
put deploy_keys deploy 664; try group_writable app03
put deploy_keys deploy 666; try all_writable app03
# 1つのコマンドだけを許可した鍵
printf '#!/bin/sh\necho 集計を出力しました\n' > /usr/local/bin/export-daily; chmod 755 /usr/local/bin/export-daily
{ cat /lab/deploy_keys; printf 'restrict,command="/usr/local/bin/export-daily" '; cat /root/keys/ishii.pub; } > /lab/with_command
put with_command deploy 600; connect ishii app03 whoami > $out/forced
put deploy_keys deploy 600
ssh-keygen -lf /lab/deploy_keys > $out/fingerprints

for name in deploy_sudo deploy_sudo_typo; do { visudo -cf /lab/$name; echo "exit $?"; } > $out/$name.check 2>&1; done
# 使い方　commands 場面の名前　Pumaの再起動と、Nginxの停止を試す
commands() {
  connect kato app03 'sudo -n -l' > "$out/$1.list"
  connect kato app03 'sudo -n systemctl restart puma.service' > "$out/$1.restart"
  connect kato app03 'sudo -n systemctl stop nginx.service' > "$out/$1.stop"
  systemctl is-active nginx > "$out/$1.nginx"
}
commands sudo_none
install -m 440 /lab/deploy_sudo /etc/sudoers.d/deploy; commands sudo_one
install -m 440 /lab/deploy_sudo_typo /etc/sudoers.d/deploy; commands sudo_typo
echo 'deploy ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/deploy; commands sudo_all
