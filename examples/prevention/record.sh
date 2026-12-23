#!/usr/bin/env bash
# record.sh prevention から呼び出す。誤ったSQLの実行のしかたと、修正する前後のテストの結果を記録する。
set -eEuo pipefail
trap 'echo "記録を中断しました。prevention/record.sh の $LINENO 行目を確認してください。" >&2' ERR
container="${1:-$MYSQL_CONTAINER}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export MYSQL_PWD="$LAB_PASSWORD" BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test
# エラーの行も、結果の行と同じ順番で出力する。
sql() { docker exec -i -e MYSQL_PWD "$container" sh -c 'exec mysql -h127.0.0.1 -urecorder --unbuffered rails_lab_recording "$@" 2>&1' sh "$@"; }
count() { sql -N -e "SELECT COUNT(*) FROM reservations WHERE event_id = 12 AND status = '$1'"; }

# 件数の行とエラーの行だけを残し、実行時間を取り除く。
way() { # 名前 SQLのファイル mysqlコマンドのオプション
  sql < prevention/reservations.sql > /dev/null
  { sql -vvv "${@:3}" < "$2" || true; } | sed -nE 's/ \([0-9.]+ sec\)//; s/^ERROR ([0-9]+).*/ERROR \1/; /rows? affected|^Rows matched|^ERROR/p' > "$work/out"
  jq -n --arg name "$1" --rawfile output "$work/out" --argjson confirmed "$(count confirmed)" --argjson cancelled "$(count cancelled)" \
    '{name: $name, output: ($output | rtrimstr("\n")), confirmed: $confirmed, cancelled: $cancelled}' >> "$work/ways"
}
way plain restore_point/wrong.sql
way safe restore_point/wrong.sql --safe-updates
way transaction prevention/transaction.sql --force
echo "UPDATE reservations SET status = 'cancelled';" > "$work/no_where.sql"
way no_where "$work/no_where.sql" --safe-updates
key=$(sql -e "EXPLAIN UPDATE reservations SET status = 'cancelled' WHERE event_id = 12\G" | sed -nE 's/^ +key: //p')

# テストの出力から、所要時間と続けて出力される空行を取り除く。
spec() { # ファイル 修正したコードを読み込むか
  sql -e 'DROP DATABASE rails_lab_recording; CREATE DATABASE rails_lab_recording'
  FIXED="$2" bundle exec rspec "prevention/$1_spec.rb" --no-color --format documentation > "$work/spec" || true
  sed -E '/^Finished in /d' "$work/spec" | cat -s | jq -Rs 'gsub("^\\s+|\\s+$"; "")'
}
page_before=$(spec completion_page "") page_after=$(spec completion_page 1)
job_before=$(spec inquire_payments_job "") job_after=$(spec inquire_payments_job 1)

jq -n --slurpfile ways "$work/ways" --arg key "$key" \
  --argjson page "[$page_before, $page_after]" --argjson job "[$job_before, $job_after]" \
  '{ways: $ways, key: $key, page: {before: $page[0], after: $page[1]}, job: {before: $job[0], after: $job[1]}}' > "$work/records.json"
jq -e '(.page.before | contains("2 examples, 2 failures")) and (.page.after | contains("2 examples, 0 failures"))
  and (.job.before | contains("1 example, 1 failure")) and (.job.after | contains("1 example, 0 failures"))' "$work/records.json" > /dev/null
mv "$work/records.json" prevention/records.json
