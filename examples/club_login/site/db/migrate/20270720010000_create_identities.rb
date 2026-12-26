class CreateIdentities < ActiveRecord::Migration[8.1]
  #region change
  def change
    create_table :identities do |t|
      t.references :account, null: false, foreign_key: true
      t.string :issuer, null: false
      t.string :subject, null: false, collation: "utf8mb4_bin"
      t.timestamps
      t.index [:issuer, :subject], unique: true
    end
    add_reference :logins, :identity, foreign_key: true
  end
  #endregion
end
