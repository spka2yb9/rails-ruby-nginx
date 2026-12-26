# frozen_string_literal: true

class Event < ApplicationRecord
  enum :kind, { venue: "venue", online: "online", workshop: "workshop" }, validate: true
end
