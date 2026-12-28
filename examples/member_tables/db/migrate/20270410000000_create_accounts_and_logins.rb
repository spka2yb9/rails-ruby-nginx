class CreateAccountsAndLogins < ActiveRecord::Migration[8.1]
  def change
    create_table :accounts do |t|
      t.string :email, null: false, index: {unique: true}
      t.string :password_digest, null: false
      t.timestamps
    end

    create_table :logins do |t|
      t.references :account, null: false, foreign_key: true
      t.datetime :expires_at, null: false
      t.timestamps
    end

    add_reference :reservations, :account, foreign_key: true
    add_reference :events, :organizer, foreign_key: {to_table: :accounts}
  end
end
