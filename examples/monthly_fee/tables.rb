# frozen_string_literal: true

module FeeTables
  def self.create
    ActiveRecord::Schema.verbose = false
    ActiveRecord::Schema.define do
      %i[monthly_payments subscriptions accounts].each { |name| drop_table name, if_exists: true, force: :cascade }
      create_table(:accounts) { |t| t.string :email, null: false }

      #region tables
      create_table :subscriptions do |t|
        t.references :account, foreign_key: true, null: false, index: {unique: true}
        t.string :provider_id, index: {unique: true} # ミナト決済の契約のID
        t.string :idempotency_key, null: false, index: {unique: true}
        t.datetime :paid_until, null: false # 支払い済みの期間の終わり
        t.datetime :cancelled_at            # 解約を受け付けた日時
        t.timestamps
      end

      create_table :monthly_payments do |t|
        t.references :subscription, foreign_key: true, null: false
        t.date :month, null: false          # 何月分か。その月の1日を保存する
        t.integer :amount, null: false
        t.string :provider_id, null: false  # ミナト決済の支払いのID
        t.index [:subscription_id, :month], unique: true
      end
      #endregion
    end
  end
end
