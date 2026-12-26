# frozen_string_literal: true

#region normalize
module SearchText
  # 全角と半角、大文字と小文字、カタカナとひらがなの違いをなくす。
  def self.normalize(text)
    text.unicode_normalize(:nfkc).downcase.tr("ァ-ヶ", "ぁ-ゖ")
  end
end
#endregion

class Event
  #region save
  before_save do
    self.search_text = SearchText.normalize("#{title} #{description}")
  end
  #endregion
end
