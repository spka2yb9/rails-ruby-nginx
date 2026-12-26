# frozen_string_literal: true

# Solid Queueのプロセス。環境変数 STOP があれば、ジョブを取り出した直後に、実行しているプロセスだけを強制終了する。
require_relative "boot"
ActiveSupport::Notifications.subscribe("perform_start.active_job") { Process.kill(:KILL, Process.pid); sleep } if ENV["STOP"]
if (path = ENV["SQL_LOG"])
  ActiveSupport::Notifications.subscribe("sql.active_record") { |*, payload| File.write(path, payload[:sql].tr("\n", " ") + "\n", mode: "a") }
end
SolidQueue::Supervisor.start(config_file: File.join(__dir__, "queue.yml"), skip_recurring: true)
