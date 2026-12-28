lock "3.20.0"
set :application, "events"
set :repo_url, "git@git.example.com:events.git"
set :branch, ENV.fetch("BRANCH", "main")
set :deploy_to, "/srv/events"
#region linked
append :linked_dirs, "log", "tmp/pids", "public/assets"
#endregion

#region prepare
namespace :events do
  task :prepare do
    on roles(:app) do
      within(release_path) { execute :bundle, :check }
    end
    on primary(:db) do
      within(release_path) { execute "bin/rails", "db:migrate" }
    end
    on roles(:web) do
      within(release_path) { execute "bin/rails", "assets:precompile" }
    end
  end
end
after "deploy:updated", "events:prepare"
#endregion

#region restart
namespace :puma do
  task :restart do
    on roles(:web), in: :sequence do
      within current_path do
        execute :bundle, :exec, :pumactl, "-S", "#{shared_path}/puma.state",
                "phased-restart"
      end
    end
  end
end
#endregion

#region wait
namespace :puma do
  task :wait do
    on roles(:web), in: :sequence do |host|
      within current_path do
        want = capture(:cat, "REVISION")
        done = fetch(:puma_checks, 30).times.any? do
          sleep 1
          lines = capture(:bundle, :exec, :pumactl, "-S",
                          "#{shared_path}/puma.state", "stats").lines
          stats = JSON.parse(lines.last)
          head = capture(:curl, "-sI", "-H", "Host:events.example.com",
                         "-H", "X-Forwarded-Proto:https",
                         "http://127.0.0.1:9292/events/7")
          stats["booted_workers"] == stats["workers"] &&
            stats["old_workers"].zero? && head.include?(want)
        end
        raise "#{host}　Pumaの再起動が完了しません" unless done
        info "#{host}　新しいリリースで応答しています"
      end
    end
  end
end
#endregion

#region sidekiq
namespace :sidekiq do
  task :restart do
    on roles(:job) do
      execute :pkill, "-TERM", "-f", "'^sidekiq 7'"
    end
  end
end
#endregion

#region hooks
after "deploy:published", "puma:restart"
after "puma:restart", "puma:wait"
after "puma:wait", "sidekiq:restart"
#endregion
