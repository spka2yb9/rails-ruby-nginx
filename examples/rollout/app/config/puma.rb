directory "/srv/events/current"
environment "production"
bind "tcp://#{ENV.fetch("BIND_ADDRESS", "127.0.0.1")}:9292"
workers 2
threads 5, 5
prune_bundler
tag "events"
state_path "/srv/events/shared/puma.state"
state_permission 0o600
activate_control_app "unix:///srv/events/shared/control.sock", {no_token: true}
