# frozen_string_literal: true

# 予約アプリ、決済サービス、データベースで起きたことを、1つのファイルに順番どおりに書き出す。
# どのプロセスも追記モードで開くので、行の順番は書き込んだ順番になる。
class Trace
  LANES = {"primary" => "booking_db", "billing" => "billing_db"}.freeze

  # kill は、プロセスを停止する位置。[何回目のCOMMITか, :start または :finish]
  def initialize(path, kill: nil)
    @file, @kill, @commits = File.open(path, "a"), kill, 0
  end

  def note(lane, text) = @file.syswrite(JSON.generate([lane, text]) + "\n")

  def start(_, _, payload)
    return unless payload[:sql] == "COMMIT"
    @commits += 1
    halt if @kill == [@commits, :start]
  end

  def finish(_, _, payload)
    sql = payload[:sql].delete("`")
    note(LANES.fetch(payload[:connection].pool.db_config.name), fill(sql, payload)) if sql.match?(/\A(BEGIN|COMMIT|ROLLBACK|UPDATE|INSERT)/)
    halt if sql == "COMMIT" && @kill == [@commits, :finish]
  end

  def watch(&) = ActiveSupport::Notifications.subscribed(self, "sql.active_record", &)

  private

  def halt
    note("app", "SIGKILL")
    Process.kill(:KILL, Process.pid)
    sleep
  end

  def fill(sql, payload)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    sql.gsub("?") { payload[:connection].quote(values.shift) }.gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-07-20 09:00:00'")
  end
end
