# frozen_string_literal: true

#region base
bind "tcp://127.0.0.1:9292"
tag "events"
workers 2
threads 5, 5
stdout_redirect "/srv/events/shared/log/puma.log",
  "/srv/events/shared/log/puma.log", true
#endregion
#region control
state_path "/srv/events/shared/puma.state"
state_permission 0o600
activate_control_app "unix:///srv/events/shared/control.sock"
#endregion
