# frozen_string_literal: true

class Event
  #region matching
  # 入力をスペースで区切り、すべての語を含むイベントを探す。
  def self.matching(input)
    words = input.delete('"').split(/[[:space:]]+/).reject(&:empty?)
    # 文字か数字が2つ続かない語は、2文字ずつのインデックスでは見つからない。
    long, short = words.partition { |word| word.match?(/[\p{L}\p{N}]{2}/) }
    events = all
    if long.any?
      query = long.map { |word| %(+"#{word}") }.join(" ")
      events = events.where("MATCH(title, description) AGAINST(? IN BOOLEAN MODE)", query)
    end
    short.reduce(events) do |found, word|
      pattern = "%#{sanitize_sql_like(word)}%"
      found.where("title LIKE :pattern OR description LIKE :pattern", pattern:)
    end
  end
  #endregion
end
