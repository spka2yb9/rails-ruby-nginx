# frozen_string_literal: true

#region migration
class CreateLegacyRows < ActiveRecord::Migration[8.1]
  def change
    create_table :legacy_rows do |t|
      t.references :organization, null: false, foreign_key: true
      t.string :kind, null: false    # event、member、booking
      t.string :old_id, null: false  # 前のシステムの番号
      t.bigint :record_id            # 移した先のID
      t.string :reason               # 移さなかった理由
      t.integer :paid_amount         # 前のシステムの入金額
      t.boolean :added, null: false, default: false
      t.timestamps
      t.index [:organization_id, :kind, :old_id], unique: true
    end
  end
end
#endregion
