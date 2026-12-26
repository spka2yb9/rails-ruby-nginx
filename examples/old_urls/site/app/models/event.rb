class Event < ActiveRecord::Base
  belongs_to :organization

  def open? = closes_at.future?
end
