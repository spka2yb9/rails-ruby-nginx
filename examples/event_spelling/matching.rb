# frozen_string_literal: true

class Event
  #region matching
  # 左の語を入力したときに、右の語も探す。
  SYNONYMS = { "天文" => %w[天体 星座], "かめら" => %w[写真] }.freeze

  def self.matching(input)
    words = SearchText.normalize(input).delete('"').split
    long, short = words.partition { |word| word.match?(/[\p{L}\p{N}]{2}/) }
    events = all
    if long.any?
      groups = long.map { |word| [word, *SYNONYMS[word]].map { %("#{_1}") } }
      query = groups.map { |group| "+(#{group.join(" ")})" }.join(" ")
      events = events.where("MATCH(search_text) AGAINST(? IN BOOLEAN MODE)", query)
    end
    short.reduce(events) do |found, word|
      found.where("search_text LIKE ?", "%#{sanitize_sql_like(word)}%")
    end
  end
  #endregion
end
