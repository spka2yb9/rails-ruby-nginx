class Event < ApplicationRecord
  belongs_to :organizer, class_name: "Account"
  has_many :reservations

  #region year
  # 4月に始まる年度で絞り込む
  scope :in_fiscal_year, ->(year) do
    start = Time.zone.local(year, 4)
    where(starts_at: start...start.next_year)
  end
  #endregion
end
