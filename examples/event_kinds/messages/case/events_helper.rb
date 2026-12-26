# frozen_string_literal: true

module EventsHelper
  #region join
  def how_to_join(event)
    case event.kind
    when "venue" then "集合場所は#{event.place}です"
    when "online" then "参加URLを前日に送ります"
    when "visit" then "#{event.place}の教室に集まってください"
    end
  end
  #endregion

  #region reminder
  def reminder(event)
    case event.kind
    when "venue" then "雨天時は#{event.rain_contact}で連絡します"
    when "online" then "参加URLは #{event.join_url} です"
    end
  end
  #endregion

  #region raising
  def reminder_or_raise(event)
    case event.kind
    when "venue" then "雨天時は#{event.rain_contact}で連絡します"
    when "online" then "参加URLは #{event.join_url} です"
    else raise ArgumentError, "#{event.kind} の案内がありません"
    end
  end
  #endregion
end
