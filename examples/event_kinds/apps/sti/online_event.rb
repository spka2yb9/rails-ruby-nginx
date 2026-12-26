# frozen_string_literal: true

class OnlineEvent < Event
  validates :join_url, :recording_until, presence: true

  def how_to_join
    "オンライン"
  end
end
