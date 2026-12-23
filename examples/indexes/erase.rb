# frozen_string_literal: true

# 昨年度に終了したイベントの予約から、備考を削除する処理
ERASERS = {
  offset: ->(finished) {
    #region offset
    offset = 0
    loop do
      ids = finished.where.not(note: nil).order(:id).limit(1000).offset(offset).ids
      break if ids.empty?

      Reservation.where(id: ids).update_all(note: nil)
      offset += 1000
    end
    #endregion
  },
  batches: ->(finished) {
    #region batches
    finished.where.not(note: nil).in_batches(of: 1000) do |batch|
      batch.update_all(note: nil)
    end
    #endregion
  }
}.freeze

# 予約番号と名前をCSVに出力する処理
EXPORTS = {
  each: ->(finished, csv) {
    #region each
    finished.each { |ticket| csv << [ticket.id, ticket.name] }
    #endregion
  },
  find_each: ->(finished, csv) {
    #region find_each
    finished.find_each { |ticket| csv << [ticket.id, ticket.name] }
    #endregion
  },
  pluck: ->(finished, csv) {
    #region pluck
    finished.in_batches(of: 1000) do |batch|
      batch.pluck(:id, :name).each { |row| csv << row }
    end
    #endregion
  }
}.freeze
