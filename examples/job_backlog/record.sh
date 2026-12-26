#!/usr/bin/env bash
# お知らせのジョブがたまったときに、予約確認メールが届くまでの時間を比べる。record.sh job_backlog で実行する。
set -euo pipefail
bash notices/with_redis.sh job_backlog
