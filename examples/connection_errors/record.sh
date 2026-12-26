#!/usr/bin/env bash
set -euo pipefail
timeout 330 bundle exec ruby connection_errors/record.rb
