lock "3.20.0"
set :application, "events"
set :repo_url, "git@git.example.com:events.git"
set :branch, "main"
set :deploy_to, "/srv/events"
append :linked_files, "config/master.key" if ENV["LAB_LINKED"]

# 記録用。利用者の鍵と known_hosts を使わず、コンテナのポートに接続する。
set :ssh_options, {
  config: false, host_name: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  keys: [ENV.fetch("LAB_KEY")], user_known_hosts_file: ENV.fetch("LAB_KNOWN_HOSTS"),
  forward_agent: ENV["LAB_FORWARD"] == "1", use_agent: ENV["LAB_FORWARD"] == "1"
}
