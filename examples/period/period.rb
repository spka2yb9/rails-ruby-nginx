# frozen_string_literal: true

# イベントの時間帯。終了時刻ちょうどは含まない。
Period = Data.define(:starts_at, :ends_at) do
  def initialize(starts_at:, ends_at:)
    raise ArgumentError, "終了が開始以前です" if ends_at <= starts_at
    super
  end

  def hours = (ends_at - starts_at) / 3600
  def range = starts_at...ends_at
  def overlap?(other) = range.overlap?(other.range)
end
