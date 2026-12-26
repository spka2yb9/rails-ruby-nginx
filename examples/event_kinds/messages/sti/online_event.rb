# frozen_string_literal: true

#region online
class OnlineEvent < Event
  validates :join_url, :recording_until, presence: true

  def how_to_join
    "参加URLを前日に送ります"
  end

  def reminder
    "参加URLは #{join_url} です"
  end
end
#endregion
