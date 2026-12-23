require "csv"

# 同じファイルを3つの方法で読む。どれも [メールアドレス, 名前] の配列を返す。
module Reading
  #region split
  def self.split(text)
    text.lines.drop(1).map { |line| line.chomp.split(",") }
  end
  #endregion

  #region csv
  def self.csv(text)
    CSV.parse(text, headers: true).map { |row| [row["email"], row["name"]] }
  end
  #endregion
end
