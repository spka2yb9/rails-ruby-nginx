#!/usr/bin/env bash
# APIキーを書いたコミットと、それを消したコミットを作り、Gitの履歴からキーを探す。キーはダミーで、日時と名前は固定する。
set -euo pipefail
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_AUTHOR_NAME=担当者 GIT_AUTHOR_EMAIL=dev@example.test
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
git init -q -b main "$1"; cd "$1"
commit() { GIT_AUTHOR_DATE=$1 GIT_COMMITTER_DATE=$1 git commit -q -m "$2"; }
mkdir -p app/models
printf 'class MapService\n  API_KEY = "dummy-map-key"\nend\n' >app/models/map_service.rb
git add .; commit 2027-07-01T10:00:00+0900 '地図サービスの呼び出しを追加'
printf 'class MapService\n  API_KEY = ENV.fetch("MAP_API_KEY")\nend\n' >app/models/map_service.rb
git add .; commit 2027-07-02T15:00:00+0900 'APIキーを環境変数から読み込む'
now=$(git grep -n dummy-map-key || true)
log=$(git log --oneline -S dummy-map-key)
first=$(git rev-list --max-parents=0 --abbrev-commit HEAD)
jq -n --arg now "$now" --arg log "$log" --arg first "$first" --arg show "$(git show --format='%h %s' "$first")" '{now: $now, log: $log, first: $first, show: $show}'
