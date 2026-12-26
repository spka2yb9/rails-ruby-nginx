# 写真の縮小を試すイメージ。Railsと、画像を変換するlibvips、libvipsの vips コマンドを入れる。
FROM ruby:3.4.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libyaml-dev libvips42t64 libvips-tools && rm -rf /var/lib/apt/lists/*
RUN gem install --no-document rails:8.1.2 image_processing:1.14.0 sqlite3
