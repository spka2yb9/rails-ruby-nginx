# frozen_string_literal: true

#region migration
class AddPublicIdToReservations < ActiveRecord::Migration[8.1]
  def change
    add_column :reservations, :public_id, :string, limit: 36
  end
end

# 次のマイグレーション（別のファイル）
class AddPublicIdIndexToReservations < ActiveRecord::Migration[8.1]
  def change
    add_index :reservations, :public_id, unique: true
  end
end
#endregion

#region model
class Reservation < ApplicationRecord
  before_create { self.public_id = SecureRandom.uuid }

  def to_param = public_id
end
#endregion

#region controller
@reservation = @account.reservations.find_by!(public_id: params[:id])
#endregion
