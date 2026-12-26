# frozen_string_literal: true

# 日本時間の2027年1月1日0時より前の検索の記録を、1,000行ずつ削除する。
module Purge
  def self.batches
    #region batches
    SearchLog.where(created_at: ...Time.zone.local(2027, 1))
             .in_batches(of: 1000).delete_all
    #endregion
  end
end
