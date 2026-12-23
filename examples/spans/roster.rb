# frozen_string_literal: true

# 当日の受付で使う名簿。同姓同名の参加者を探す。
class PairwiseRoster
  #region pairwise
  def initialize(tickets)
    @tickets = tickets
  end

  def marks
    @tickets.to_h { |ticket| [ticket.id, same_name?(ticket)] }
  end

  def same_name?(ticket)
    @tickets.any? do |other|
      other != ticket && tidy(other.name) == tidy(ticket.name)
    end
  end

  # 全角と半角、空白の有無をそろえる
  def tidy(name)
    name.unicode_normalize(:nfkc).delete(" ")
  end
  #endregion
end

class TalliedRoster < PairwiseRoster
  #region tallied
  def marks
    names = @tickets.to_h { |ticket| [ticket.id, tidy(ticket.name)] }
    counts = names.values.tally
    names.transform_values { |name| counts[name] > 1 }
  end
  #endregion
end
