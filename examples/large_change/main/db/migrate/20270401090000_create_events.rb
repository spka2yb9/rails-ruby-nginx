class CreateEvents < ActiveRecord::Migration[8.1]
  def change
    create_table(:accounts) { |t| t.string :email, null: false }
    create_table(:logins) { |t| t.references :account, null: false, foreign_key: true }
    create_table(:events) do |t|
      t.references :organizer, null: false, foreign_key: {to_table: :accounts}
      t.string :title, null: false
    end
    create_table(:reservations) do |t|
      t.references :event, null: false, foreign_key: true
      t.references :account, null: false, foreign_key: true
      t.string :name, null: false
      t.string :status, null: false, default: "confirmed"
    end
    create_table(:features) do |t|
      t.string :name, null: false, index: {unique: true}
      t.boolean :hosts, null: false, default: false
      t.integer :percentage, null: false, default: 0
    end
  end
end
