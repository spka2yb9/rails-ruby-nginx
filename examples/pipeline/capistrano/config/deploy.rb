lock "3.20.0"
set :application, "events"
set :repo_url, ENV.fetch("LAB_REPOSITORY")
#region branch
set :branch, ENV.fetch("BRANCH", "main")
#endregion
set :deploy_to, "#{ENV.fetch('LAB_SERVERS')}/#{fetch(:stage)}"
# 記録用。SSHで接続せず、同じマシンの一時ディレクトリにデプロイする。
set :sshkit_backend, SSHKit::Backend::Local
# 記録用。LAB_GATE のファイルができるまで、アセットの準備に時間がかかっている状態を再現する。
task :prepare do
  400.times { ENV["LAB_GATE"].nil? || File.exist?(ENV["LAB_GATE"]) ? break : sleep(0.05) }
end
after "deploy:updated", "prepare"
