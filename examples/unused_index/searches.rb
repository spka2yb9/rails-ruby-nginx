# frozen_string_literal: true

# 第80章　インデックスのあるカラムを、違う書き方の条件で検索する。
class ByDate < Reservation
  #region date
  scope :received_on, ->(day) { where("DATE(created_at) = ?", day) }
  #endregion
end

class ByRange < Reservation
  #region range
  scope :received_on, ->(day) { where(created_at: day.all_day) }
  #endregion
end

class Account
  #region either
  scope :with_code_or_email, ->(text) do
    where(member_code: text).or(where(email: text))
  end
  #endregion
end

# 担当者がMySQLに接続し、自分で書いたSQL
TYPED = "SELECT * FROM accounts WHERE member_code = 40200"
