#!/usr/bin/env bash
# 仮想マシンの中で、rootとして1回だけ実行する。capistrano3-pumaとcapistrano-sidekiqを使い、SSHで接続したステージングサーバーにデプロイする。
# 「ローカル」もデプロイ先も同じ仮想マシンで、デプロイ先の名前を web01 にしている。
out=/srv/out; mkdir -p $out
exec > $out/inside.log 2>&1
exec 9>> $out/inside.log; BASH_XTRACEFD=9; set -x
export HOME=/root DEBIAN_FRONTEND=noninteractive
apt-get update -q; apt-get install -yq --no-install-recommends nginx-light redis-server git libyaml-0-2 libffi8 libgmp10
ruby=$(echo /home/*/.rbenv/versions/3.4.8/bin); ln -s "$ruby"/{ruby,bundle} /usr/local/bin/
ln -s "$(cat /lab/gems)" /opt/gems
echo 'BUNDLE_PATH=/opt/gems' >> /etc/environment; export BUNDLE_PATH=/opt/gems
mkdir -p /etc/systemd/user.conf.d; printf '[Manager]\nDefaultEnvironment=BUNDLE_PATH=/opt/gems\n' > /etc/systemd/user.conf.d/lab.conf

useradd --create-home --shell /bin/bash deploy; echo 'deploy ALL=(root) NOPASSWD: ALL' > /etc/sudoers.d/deploy
ip address add 10.0.1.21/32 dev lo; echo '10.0.1.21 web01' >> /etc/hosts
ssh-keygen -q -t ed25519 -N '' -f /root/.ssh/id_ed25519
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh; install -o deploy -g deploy -m 600 /root/.ssh/id_ed25519.pub /home/deploy/.ssh/authorized_keys
ssh -o StrictHostKeyChecking=accept-new deploy@web01 true
install -d -o deploy -g deploy /srv/events /srv/git
cat > /etc/nginx/sites-enabled/default <<'NGINX'
server {
  listen 80;
  location / { proxy_pass http://127.0.0.1:9292; }
}
NGINX
systemctl restart nginx.service

# リポジトリを用意する。v は起動するバージョン、broken は足りない環境変数を読み込もうとして起動に失敗するバージョン。
# 末尾が p のものはphased restart用の config/puma.rb を使う。nodir はそこから directory の行を削除したもの。
# broken は、もとのバージョンのブランチを動かさないように、ブランチに属さないコミットの上に作る。
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.com GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.com
git init -q -b main /root/events; tar --no-same-owner -xf /lab/app.tar -C /root/events; cd /root/events
commit() { echo "$1" > VERSION; git add -A; git commit -q -m "$1"; git branch "$1"; echo "$(git rev-parse HEAD) $1" >> $out/revisions; }
broken() { git checkout -q --detach "$1"; sed -i 's/^    revision = /    config.x.map_url = ENV.fetch("MAP_URL")\n&/' config/application.rb; shift; for n; do commit "$n"; done; git checkout -q main; }
for n in v1 v2 v3 v4 v5; do commit $n; done
broken v5 broken1 broken2
cp /lab/phased.rb config/puma.rb; for n in v1p v2p v3p v4p v5p; do commit $n; done
broken v5p broken1p broken2p
sed -i '/^directory/d' config/puma.rb; for n in nodir1 nodir2; do commit $n; done
git clone -q --bare /root/events /srv/git/events.git; chown -R deploy /srv/git

mkdir /root/cap; tar --no-same-owner -xf /lab/capistrano.tar -C /root/cap; cp /root/events/Gemfile /root/events/Gemfile.lock /root/cap/; cd /root/cap; cp config/deploy.rb base.rb
# 使い方　cap 名前 タスク…　出力の1行ごとに時刻を付けて保存する
cap() { local name=$1; shift; { timeout 200 bundle exec cap staging "$@" 2>&1; echo "exit $?"; } | ruby -e '$stdout.sync = true; $stdin.each_line { puts format("%.2f %s", Time.now.to_f, it) }' > "$out/$name.cap"; }
# 使い方　use 設定名…　base.rb の後ろに設定を足して config/deploy.rb にする
use() {
  cp base.rb config/deploy.rb
  for name; do
    case $name in
      phased) echo 'set :puma_phased_restart, true' ;;
      socket) echo 'set :puma_enable_socket_service, true' ;;
      wait) echo 'set :puma_checks, 15'; sed -n '/^#region wait$/,/^#endregion$/p' /lab/rollout.rb; cat /lab/hook.rb ;;
    esac >> config/deploy.rb
  done
}
unit() { ssh deploy@web01 systemctl --user "$@"; }
state() { { unit show events_puma_staging.service -p ActiveState,SubState,MainPID,NRestarts; unit show events_sidekiq_staging.service -p ActiveState,SubState,MainPID,NRestarts; echo "current=$(cat /srv/events/current/REVISION)"; ps -u deploy -o pid,ppid,args; } > "$out/$1.state" 2>&1; }
# 使い方　scene 名前 ブランチ [タスク]　募集ページを開き続けながらデプロイし、終わった直後と、その8秒後の状態を記録する
scene() {
  rm -f /srv/stop; ruby /lab/probe.rb > "$out/$1.requests" & local probe=$!; sleep 2
  BRANCH=$2 cap "$1" "${3:-deploy}"; state "$1.now"; sleep 8; touch /srv/stop; wait $probe; state "$1.later"
}
quick() { BRANCH=$2 cap "$1" deploy; state "$1"; sleep 2; }

systemctl --version | head -1 > $out/versions; bundle exec puma --version >> $out/versions
use; cap tasks -T; bundle exec cap staging deploy --dry-run > $out/dry_run 2>&1
bundle exec cap -f Capfile.rails staging deploy --dry-run > $out/dry_run_rails 2>&1
cap install puma:install sidekiq:install
unit cat events_puma_staging.service > $out/puma.service; unit cat events_sidekiq_staging.service > $out/sidekiq.service
quick first v1; grep -q "exit 0" $out/first.cap || exit 1
{ systemctl status events_puma_staging; echo "exit $?"; } > $out/status_system 2>&1
{ unit status events_puma_staging --no-pager; echo "exit $?"; } > $out/status_user 2>&1
ls -l /srv/events/shared/log > $out/logs

# デフォルトの設定
scene restart v2
scene restart_broken broken1
scene rollback main deploy:rollback
# config/deploy.rb だけを変え、プリロードしたままphased restartを指定する
use phased; scene phased_preload v3; grep 'phased-restart called' /srv/events/shared/log/puma.log > $out/preload_log; use
# phased restart
quick to_phased v1p
use phased; scene phased v2p
use phased wait; scene phased_wait v3p
sudo -u deploy XDG_RUNTIME_DIR=/run/user/$(id -u deploy) ruby /lab/reloads.rb > $out/reloads 2> $out/reloads.err
use phased; scene phased_broken broken1p
use; quick recover1 v4p
use phased wait; scene phased_wait_broken broken2p
use; quick recover2 v5p
# config/puma.rb に directory を書かない場合
quick to_nodir nodir1
use phased; scene nodir nodir2
# ソケットユニットで待ち受ける場合。config/puma.rb はデフォルトのものに戻す
use; quick to_default v4
use socket; cap socket_install puma:stop puma:install puma:restart_socket puma:start; state socket_install; unit cat events_puma_staging.socket > $out/puma.socket
scene socket v5
scene socket_broken broken2
journalctl _UID=$(id -u deploy) -o short-unix --no-pager > $out/journal
# ログアウトした後もユーザーのサービスを動かし続ける設定をやめると、Pumaも停止する
use; unit disable --now events_puma_staging.socket; quick recover3 v5
answer() { curl -s -o /dev/null -w '%{http_code}\n' --max-time 5 http://127.0.0.1/events/7; }
{ answer; loginctl disable-linger deploy; sleep 20; loginctl list-users --no-legend; answer; } > $out/linger 2>&1
cp /srv/events/shared/log/*.log $out/ 2>/dev/null
