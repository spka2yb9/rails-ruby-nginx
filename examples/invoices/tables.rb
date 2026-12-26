# frozen_string_literal: true

module InvoiceTables
  def self.create
    ActiveRecord::Schema.verbose = false
    ActiveRecord::Schema.define do
      %i[invoice_lines invoices prices usages customers].each { |name| drop_table name, if_exists: true }
      create_table(:customers) { |t| t.string :name, null: false }
      create_table :usages do |t|
        t.references :customer, foreign_key: true, null: false
        t.date :used_on, null: false
        t.string :item, null: false
        t.integer :quantity, null: false
      end

      #region prices
      create_table :prices do |t|
        t.string :item, null: false
        t.date :starts_on, null: false     # 適用開始日
        t.integer :unit_price, null: false # 消費税を含む料金
        t.integer :tax_rate, null: false
        t.boolean :reduced, null: false    # 軽減税率の対象か
        t.index [:item, :starts_on], unique: true
      end
      #endregion

      #region invoices
      create_table :invoices do |t|
        t.references :customer, foreign_key: true, null: false
        t.date :month, null: false      # 対象の月の1日
        t.integer :version, null: false # 1が最初の請求書、2から後が訂正
        t.string :customer_name, null: false
        t.string :issuer, null: false   # 発行した会社の名前と登録番号
        t.date :issued_on, null: false
        t.index [:customer_id, :month, :version], unique: true
      end

      create_table :invoice_lines do |t|
        t.references :invoice, foreign_key: true, null: false
        t.date :used_on, null: false
        t.string :item, null: false
        t.integer :quantity, null: false
        t.integer :unit_price, null: false
        t.integer :tax_rate, null: false
        t.boolean :reduced, null: false
      end
      #endregion
    end
  end
end
