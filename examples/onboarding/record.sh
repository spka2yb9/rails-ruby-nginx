#!/usr/bin/env bash
# 環境構築の手順書どおりに進めて止まった所の出力と、直した手順書で最後まで進むことを記録する。
# 前のバージョンのRubyには、rbenvでインストールしたRuby 3.3.0を使う。
set -euo pipefail
bundle exec ruby onboarding/record.rb
