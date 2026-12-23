# frozen_string_literal: true

module PaymentTables
  def self.create
    ActiveRecord::Schema.define do
      #region table
      add_column :reservations, :held_until, :datetime

      create_table :payments do |t|
        t.references :reservation, foreign_key: true, null: false
        t.integer :amount, null: false
        t.string :state, null: false, default: "processing"
        t.string :provider_id
        t.string :idempotency_key, null: false, index: {unique: true}
        t.timestamps
      end
      #endregion

      #region events
      create_table :payment_events do |t|
        t.string :provider_event_id, null: false, index: {unique: true}
        t.string :reference, null: false
        t.string :kind, null: false
        t.datetime :received_at, null: false
      end
      #endregion
    end
  end
end
