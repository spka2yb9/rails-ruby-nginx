# frozen_string_literal: true

require_relative "../rollout/servers"

APP = Lab::Server.new("app02", 2)
RELEASES = {"v8" => ["20270707100000", "8月12日18時"], "v9" => ["20270709100000", "8月11日18時"]}.freeze
ENV_FILE = "/srv/events/shared/events.env"
OLD, NEW = %w[https://map-old.example.net https://maps.example.net]

RELEASES.each_value do |number, closes|
  dir = APP.path("events/releases/#{number}")
  FileUtils.mkdir_p("#{dir}/config")
  FileUtils.cp(Dir["rollout/app/{Gemfile,Gemfile.lock}"], dir)
  FileUtils.cp("rollout/app/config/puma.rb", "#{dir}/config")
  FileUtils.cp("old_server/config.ru", dir)
  File.write("#{dir}/closes", closes)
end
FileUtils.mkdir_p(APP.path("events/shared"))

link = ->(name) { APP.sh("ln -sfn /srv/events/releases/#{RELEASES[name].first} /srv/events/current") }
env = ->(url) { File.write(APP.path("events/shared/events.env"), "MAP_SERVICE_URL=#{url}\n") }
# systemdの EnvironmentFile と同じように、起動するときにだけファイルの値を渡す。
start = lambda do
  APP.start("env $(cat #{ENV_FILE}) bundle exec --gemfile=/srv/events/current/Gemfile puma -C /srv/events/current/config/puma.rb", "puma.log")
  Lab.wait("Puma") { APP.stats&.fetch("booted_workers") == 2 }
end
phased = lambda do
  phase = APP.stats["phase"]
  APP.sh("pkill -USR1 -f '^puma 7'")
  Lab.wait("phased restart") { (s = APP.stats) && s["phase"] == phase + 1 && s["old_workers"].zero? && s["booted_workers"] == 2 }
end
clear = -> { APP.sh("rm -rf /srv/nginx/cache/*") }
APP.nginx(<<~CONF)
  proxy_cache_path cache keys_zone=pages:1m;
  server {
    listen 127.0.0.1:8080;
    location / {
      proxy_pass http://127.0.0.1:9292;
      proxy_cache pages;
      proxy_ignore_headers Cache-Control;
      proxy_cache_valid 200 10m;
      add_header X-Cache-Status $upstream_cache_status;
    }
  }
CONF

causes = {
  "current" => -> { env.(NEW); link.("v8"); start.() },
  "worker" => -> { env.(NEW); link.("v8"); start.(); link.("v9") },
  "cache" => -> { env.(NEW); link.("v8"); start.(); APP.request(:get, "/events/12", port: 8080); link.("v9"); phased.() },
  "env" => -> { env.(OLD); link.("v9"); start.(); env.(NEW); phased.() }
}
actions = {
  "none" => -> {},
  "phased" => phased,
  "restart" => -> { APP.stop_puma; start.() },
  "clear" => clear,
  "deploy" => -> { link.("v9"); phased.() }
}
page = lambda do |port|
  response = APP.request(:get, "/events/12", port:)
  body = response.body.dup.force_encoding("UTF-8")
  {release: response["X-Events-Release"], cache: response["X-Cache-Status"], closes: body[/締め切り　(.+)/, 1], map: body[/地図　(.+)/, 1]}.compact
end
look = lambda do
  master = APP.sh("pgrep -f '^puma 7'")
  {current: APP.current, workers: APP.worker_dirs, puma: page.(9292), nginx: page.(8080),
   file: APP.sh("cat #{ENV_FILE}"), process: APP.sh("tr '\\0' '\\n' < /proc/#{master}/environ | grep ^MAP_")}
end

data = causes.to_h do |cause, prepare|
  [cause, actions.to_h do |name, action|
    clear.()
    prepare.()
    action.()
    seen = look.()
    APP.stop_puma
    [name, seen]
  end]
end
Lab.lap("記録の終了")
File.write("old_server/records.json", JSON.pretty_generate(data) + "\n")
