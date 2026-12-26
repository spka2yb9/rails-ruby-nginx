# frozen_string_literal: true

class Event < ApplicationRecord
  scope :joinable_online, -> { where(type: "OnlineEvent") }
end
