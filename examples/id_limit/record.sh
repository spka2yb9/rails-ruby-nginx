#!/usr/bin/env bash
set -euo pipefail
timeout 110 bundle exec ruby id_limit/record.rb
