#!/usr/bin/env bash
# 第25章の「サーバーからリポジトリを読めるようにする」。bash repo_access/record.sh で実行する。
# 2つのコンテナでSSHのサーバーを動かし、手元のCapistranoから接続する。鍵は記録のたびに作り、終わったら消す。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d -p "${LAB_WORK:-/tmp}")
name=rails-lab-repo-$$
stop() {
  docker stop -t 1 "$name-git" "$name-web01" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  [[ -z "${SSH_AGENT_PID:-}" ]] || kill "$SSH_AGENT_PID"
  rm -rf -- "$work"
}
trap stop EXIT
unset SSH_AUTH_SOCK SSH_AGENT_PID
docker build -q -t rails-lab-ssh "$here" >/dev/null
docker network create "$name" >/dev/null
docker run -d --rm --name "$name-git" --network "$name" --network-alias git.example.com rails-lab-ssh >/dev/null
docker run -d --rm --name "$name-web01" --network "$name" -p 127.0.0.1::22 rails-lab-ssh >/dev/null
on() { local host=$1 user=$2; shift 2; docker exec -i -u "$user" -w "/home/$user" "$name-$host" "$@"; }
allow() { on "$1" "$2" sh -c 'umask 077; mkdir -p .ssh; cat > .ssh/authorized_keys'; }

on git git sh -c 'git init -q --bare -b main events.git && git clone -q events.git first 2>/dev/null && cd first &&
  git -c user.name=tanto -c user.email=tanto@example.com commit -q --allow-empty -m "最初のコミット" && git push -q origin HEAD:main'
for key in tanto other; do ssh-keygen -q -t ed25519 -N '' -C "$key" -f "$work/$key"; done
allow web01 deploy < "$work/tanto.pub"

export LAB_KNOWN_HOSTS="$work/known_hosts" BUNDLE_GEMFILE="$here/Gemfile"
LAB_PORT=$(docker port "$name-web01" 22/tcp | cut -d: -f2); export LAB_PORT
for _ in {1..40}; do (exec 3<>"/dev/tcp/127.0.0.1/$LAB_PORT") 2>/dev/null && break; sleep 0.25; done
mkdir "$work/out"
# cap <記録の名前> <ローカルの秘密鍵> <鍵のエージェントを転送するか>
cap() {
  local code=0
  (cd "$work" && rm -rf app && mkdir app && cp -r "$here"/{Capfile,config} app && cd app &&
    LAB_KEY="$work/$2" LAB_FORWARD="$3" COLUMNS=200 bundle exec cap staging deploy:check) > "$work/out/$1.txt" 2>&1 || code=$?
  echo "$code" > "$work/out/$1.exit"
}

cap login other 0                                   # web01 に登録していない鍵
cap none tanto 0                                    # リポジトリを読む鍵がない
eval "$(ssh-agent -s)" >/dev/null
ssh-add -l > "$work/out/agent_empty.txt" 2>&1 || true
cap empty tanto 1                                   # エージェントを転送するが、鍵を読み込んでいない
allow git git < "$work/tanto.pub"
ssh-add -q "$work/tanto"
ssh-add -l > "$work/out/agent_added.txt"
cap agent tanto 1                                   # デプロイする人の鍵を使う
on web01 deploy ssh-keygen -q -t ed25519 -N '' -C deploy@web01 -f .ssh/id_ed25519
on web01 deploy cat .ssh/id_ed25519.pub | allow git git
cap deploy_key tanto 0                              # web01 で作った鍵を使う
LAB_LINKED=1 cap linked tanto 0                     # 共有するファイルを web01 に置き忘れた
ruby "$here/collect.rb" "$work/out" > "$work/records.json"
[[ -z "${LAB_KEEP:-}" ]] || cp -r "$work/out" "$LAB_KEEP"
cp "$work/records.json" "$here/records.json"
