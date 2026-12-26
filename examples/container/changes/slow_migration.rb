# ほかのコンテナが起動するまで終わらない、時間のかかるマイグレーションの代わり
class AddPlaceToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :place, :string
    reversible { |dir| dir.up { execute "SELECT SLEEP(12)" } }
  end
end
