lock "3.20.0"
set :application, "events"
set :deploy_to, File.join(ENV.fetch("LAB_ROOT"), "events")
set :sshkit_backend, SSHKit::Backend::Local
append :linked_dirs, "log"

# Capistranoの標準のデプロイに、この処理を追加する。Pumaの起動と停止は含めない。
namespace :events do
  task :prepare do
    on roles(:app) do
      within release_path do
        execute :bundle, :check
      end
    end
    on primary(:db) do
      within release_path do
        execute "bin/rails", "db:prepare"
      end
    end
    on roles(:web) do
      within release_path do
        execute "bin/rails", "assets:precompile"
      end
    end
  end
end
after "deploy:updated", "events:prepare"

# 実行中のタスク名と、その時点のバージョンとリンク先を、教材の実行記録に残す。
%w[deploy:check deploy:updating events:prepare deploy:reverting deploy:publishing deploy:finished].each do |name|
  task name do
    linked = (current_path + "REVISION").read.strip if current_path.symlink?
    version = (release_path + "REVISION").read.strip if (release_path + "REVISION").file?
    log_link = (release_path + "log").symlink? && (release_path + "log").realpath == shared_path.join("log")
    File.open(File.join(ENV.fetch("LAB_ROOT"), "steps"), "a") do |f|
      f.puts [name, version || "-", log_link ? "shared/log" : "-", linked || "-"].join(" ")
    end
  end
end
