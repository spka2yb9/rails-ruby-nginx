lock "3.20.0"
set :application, "events"
set :repo_url, "/srv/git/events.git"
set :branch, ENV.fetch("BRANCH", "main")
set :deploy_to, "/srv/events"
set :keep_releases, 20
append :linked_dirs, "log", "tmp/pids", "tmp/sockets"
# 記録用。gemは先にサーバーへ用意してあるので、インストール先を変えない。
set :bundle_path, nil
set :bundle_config, {}
set :puma_bind, "tcp://127.0.0.1:9292"
