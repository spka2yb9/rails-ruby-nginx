# frozen_string_literal: true

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

#region model
class OutboundMessage < ApplicationRecord
  belongs_to :reservation
  validates :state, inclusion: {in: %w[pending sent failed unknown]}
end
#endregion

class Reservation
  has_many :outbound_messages
end

module OutboxTable
  def self.create
    ActiveRecord::Schema.define do
      #region table
      create_table :outbound_messages do |t|
        t.references :reservation, foreign_key: true, null: false
        t.string :kind, null: false
        t.string :state, null: false, default: "pending"
        t.integer :attempts, null: false, default: 0
        t.string :provider_id
        t.timestamps
        t.index [:reservation_id, :kind], unique: true
      end
      #endregion
    end
  end
end
