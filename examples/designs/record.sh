#!/usr/bin/env bash
# インポートの状態、通知の3つの設計案、送信用のオブジェクトの渡し方を記録する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby designs/record.rb
