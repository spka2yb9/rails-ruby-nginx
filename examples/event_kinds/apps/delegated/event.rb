# frozen_string_literal: true

class Event < ApplicationRecord
  #region relations
  delegated_type :detail, types: %w[VenueDetail StreamDetail], dependent: :destroy
  #endregion
  scope :joinable_online, -> { stream_details }

  #region way
  def how_to_join
    detail.how_to_join
  end
  #endregion
end
