class CreateFeatures < ActiveRecord::Migration[8.1]
  def change
    create_table :features do |t|
      t.string :name, null: false, index: {unique: true}
      t.boolean :hosts, null: false, default: false
      t.integer :percentage, null: false, default: 0
      t.timestamps
    end
  end
end
