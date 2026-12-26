# frozen_string_literal: true

# Sidekiqのプロセスが読み込む。実行したジョブの種類と時刻を、1行ずつファイルに残す。
require "json"
require "sidekiq"
require "sidekiq-cron"

#region cron
Sidekiq::Cron.configure do |config|
  config.cron_poll_interval = Integer(ENV.fetch("CRON_POLL_INTERVAL", "30"))
end
#endregion

Sidekiq.configure_server do |config|
  # 記録を短い時間で終えるため、時刻を過ぎたジョブを2秒ごとに探す
  config.average_scheduled_poll_interval = 2
  config.on(:startup) { Sidekiq::Cron::Job.create(name: "daily", cron: "*/10 * * * * *", class: "RecordJob", args: ["cron"]) }
end

class RecordJob
  include Sidekiq::Job

  sidekiq_retry_in { 12 }
  def perform(kind)
    # リトライを試すジョブは、最初の1回だけ失敗させる
    raise "メールサーバーに接続できません" if kind == "retry" && !File.exist?(ENV.fetch("EXECUTED") + ".failed") && File.write(ENV.fetch("EXECUTED") + ".failed", "")
    File.write(ENV.fetch("EXECUTED"), JSON.generate([kind, Time.now.to_f]) + "\n", mode: "a")
  end
end
