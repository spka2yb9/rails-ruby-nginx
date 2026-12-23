#!/usr/bin/env bash
# record.sh columns から呼び出す。予約テーブルを変更しながら、バージョンごとの動作、分割したバックフィル、ロック待ちを記録する。
set -euo pipefail
export MYSQL_CONTAINER="$1" RAILS_ENV=test
exec bundle exec ruby columns/record.rb
