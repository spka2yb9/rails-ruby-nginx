# frozen_string_literal: true

# Sidekiqのプロセスが起動時に読み込むファイル。環境変数 STOP があれば、ジョブを取り出した直後に強制終了する。
require_relative "../notices/boot"
require_relative "../confirmation_job/job"
ActiveSupport::Notifications.subscribe("perform_start.active_job") { Process.kill(:KILL, Process.pid); sleep } if ENV["STOP"]
