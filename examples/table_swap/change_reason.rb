# frozen_string_literal: true

#region migration
class ChangeReasonToTextInBookingChanges < ActiveRecord::Migration[8.1]
  def up
    return if column_exists?(:booking_changes, :reason, :text)

    raise "先に pt-online-schema-change で変更してください" if Rails.env.production?

    change_column :booking_changes, :reason, :text
  end

  def down = change_column(:booking_changes, :reason, :string)
end
#endregion
