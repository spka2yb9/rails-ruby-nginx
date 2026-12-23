#!/usr/bin/env bash
# record.sh aftermath から呼び出す。デプロイが途中で失敗した後と、ロールバックや再デプロイの後に残るものを記録する。
# POINT=migrate のように、1つだけ指定することもできる。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby aftermath/record.rb ${POINT:-migrate switch done}
