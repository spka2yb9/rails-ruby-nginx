#region roll
namespace :puma do
  task :roll do
    on roles(:web), in: :sequence do |host|
      within current_path do
        state = "#{shared_path}/puma.state"
        want = capture(:cat, "REVISION")
        execute :bundle, :exec, :pumactl, "-S", state, "phased-restart"
        done = fetch(:puma_checks, 30).times.any? do
          sleep 1
          lines = capture(:bundle, :exec, :pumactl, "-S", state, "stats").lines
          stats = JSON.parse(lines.last)
          head = capture(:curl, "-sI", "-H", "Host:events.example.com",
                         "-H", "X-Forwarded-Proto:https",
                         "http://127.0.0.1:9292/events/7")
          stats["booted_workers"] == stats["workers"] &&
            stats["old_workers"].zero? && head.include?(want)
        end
        raise "#{host}　Pumaの再起動が完了しません" unless done
      end
    end
  end
end
after "deploy:published", "sidekiq:restart"
after "sidekiq:restart", "puma:roll"
#endregion
