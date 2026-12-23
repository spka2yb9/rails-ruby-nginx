#!/usr/bin/env bash
# 待っている人に席を案内する処理を試作し、案内中の席をほかの人が予約できるかどうかを記録する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby spike/record.rb
