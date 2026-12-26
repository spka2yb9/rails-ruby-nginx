# frozen_string_literal: true

#region event
class Event < ApplicationRecord
  enum :kind, { venue: "venue", online: "online", workshop: "workshop" },
       validate: true
  store_accessor :details, :place, :rain_contact, :join_url, :recording_until,
                 :material_fee, :belongings
end
#endregion
