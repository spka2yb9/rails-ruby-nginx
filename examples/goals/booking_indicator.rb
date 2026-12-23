# frozen_string_literal: true

# アクセスログの1行。status はステータスコード、ms はレスポンスタイム（ミリ秒）
Line = Data.define(:method, :path, :status, :ms)

module BookingIndicator
  #region rate
  HANDLED = [200, 303, 409, 422].freeze
  BOOKING = %r{\A/events/\d+/reservations\z}

  # 分母にするリクエスト
  def self.booking?(line)
    line.method == "POST" && line.path.match?(BOOKING)
  end

  # 成功に数えるリクエスト
  def self.good?(line, within: nil)
    HANDLED.include?(line.status) && (within.nil? || line.ms <= within)
  end

  def self.rate(lines, within: nil)
    bookings = lines.select { booking?(_1) }
    return if bookings.empty?

    bookings.count { good?(_1, within:) }.fdiv(bookings.size)
  end
  #endregion

  #region percentile
  def self.percentile(times, percent)
    sorted = times.sort
    position = (sorted.size * percent / 100r).ceil
    sorted[position - 1]
  end
  #endregion

  #region budget
  # SLOが99.5%なら、slo に 995r / 1000 を渡す
  def self.error_budget(total, slo)
    (total * (1 - slo)).floor
  end
  #endregion
end
