# frozen_string_literal: true

#region event
class Event < ApplicationRecord
  def how_to_join
    raise NotImplementedError, "#{self.class} に how_to_join がありません"
  end

  def reminder
    raise NotImplementedError, "#{self.class} に reminder がありません"
  end
end
#endregion
