#!/usr/bin/env bash
# 第53章の記録。地図サービスのAPIキーを書いてから消したリポジトリを作り、Gitの履歴をBetterleaksで検査する。
# MySQLは使わないので、examples/ で bash secret_scan/record.sh と実行する。キーは形式だけが本物と同じ偽物を毎回作り、記録に残さない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_AUTHOR_NAME=担当者 GIT_AUTHOR_EMAIL=dev@example.test
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
key=AIza$(openssl rand -base64 60 | tr -dc A-Za-z0-9 | cut -c1-35)

# repository <名前> <キー>　キーを書いたコミットと、環境変数に移したコミットを作る。
repository() (
  git init -q -b main "$work/$1"; cd "$work/$1"; mkdir -p app/models
  printf 'class MapService\n  API_KEY = "%s"\nend\n' "$2" >app/models/map_service.rb
  git add .; GIT_AUTHOR_DATE=2027-07-01T10:00:00+0900 git commit -qm '地図サービスの呼び出しを追加'
  printf 'class MapService\n  API_KEY = ENV.fetch("MAP_API_KEY")\nend\n' >app/models/map_service.rb
  git add .; GIT_AUTHOR_DATE=2027-07-02T15:00:00+0900 git commit -qm 'APIキーを環境変数から読み込む'
)
# merged <名前> <キー>　2つのブランチのマージで、コンフリクトを直すときにキーを書き、次のコミットで消す。
merged() (
  git init -q -b main "$work/$1"; cd "$work/$1"
  echo 'KEY = nil' >map_service.rb; git add .; git commit -qm '地図サービスの呼び出しを追加'
  git switch -qc feature; echo 'KEY = ENV["MAP_KEY"]' >map_service.rb; git commit -qam '環境変数から読み込む'
  git switch -q main; echo 'KEY = ENV["MAP_API_KEY"]' >map_service.rb; git commit -qam '環境変数の名前を決める'
  git merge -q feature >/dev/null 2>&1 || true
  printf 'KEY = "%s"\n' "$2" >map_service.rb; git commit -qam 'マージする'
  echo 'KEY = ENV.fetch("MAP_API_KEY")' >map_service.rb; git commit -qam 'APIキーを環境変数から読み込む'
)
# scan <名前> [消すオプション]　本文に載せたコマンドを実行し、終了ステータスと、見つかった場所の表示を残す。
scan() {
  local status=0
  (cd "$work/$1" && sed "s/${2:-なし}//" "$here/scan.sh" | bash) >"$work/$1.out" 2>&1 || status=$?
  sed 's/\x1b\[[0-9;]*m//g' "$work/$1.out" | grep -E '^[┌│]' | grep -vE 'git\.(author|blob|committer|date|sha)|resource|url' >"$work/$1.txt" || true
  jq -n --argjson status "$status" --rawfile output "$work/$1.txt" '{$status, $output}'
}
repository known "$key"
repository dummy dummy-map-key
merged merged "$key"
git clone -q --depth 1 "file://$work/known" "$work/shallow"
jq -n --argjson known "$(scan known)" --argjson shallow "$(scan shallow)" --argjson dummy "$(scan dummy)" \
  --argjson merged "$(scan merged)" --argjson skipped "$(scan merged ' --include=merges')" '{$known, $shallow, $dummy, $merged, $skipped}' >"$work/records.json"
if grep -q "$key" "$work/records.json"; then echo "記録にキーが残っています" >&2; exit 1; fi
cp "$work/records.json" "$here/records.json"
cat "$here/records.json"
