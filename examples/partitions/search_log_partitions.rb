# frozen_string_literal: true

# 検索の記録を月ごとのパーティションに分け、12か月分を残す。
module SearchLogPartitions
  KEEP = 12

  #region define
  # 日本時間の翌月1日0時を、保存されているUTCの日時にして境界にする。
  def self.define(month)
    limit = month.next_month.beginning_of_month.in_time_zone("Tokyo").utc.to_fs(:db)
    "PARTITION #{name(month)} VALUES LESS THAN ('#{limit}')"
  end

  def self.name(month) = month.strftime("p%Y%m")
  #endregion

  #region rotate
  def self.rotate(today = Date.current)
    names = current
    [today.next_month, today.next_month(2)].each do |month|
      change("ADD PARTITION (#{define(month)})") unless names.include?(name(month))
    end
    expired = names.select { |name| name < name(today.prev_month(KEEP)) }
    change("DROP PARTITION #{expired.join(", ")}") if expired.any?
  end

  # 今あるパーティションの名前を調べる。
  def self.current
    SearchLog.connection_pool.with_connection do |db|
      db.select_values(<<~SQL)
        SELECT PARTITION_NAME FROM information_schema.PARTITIONS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'search_logs'
        ORDER BY PARTITION_ORDINAL_POSITION
      SQL
    end
  end

  def self.change(sql)
    SearchLog.connection_pool.with_connection do |db|
      db.execute("SET SESSION lock_wait_timeout = 5")
      db.execute("ALTER TABLE search_logs #{sql}")
    end
  end
  #endregion
end
