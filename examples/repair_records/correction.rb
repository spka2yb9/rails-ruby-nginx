# frozen_string_literal: true

module CorrectionTable
  def self.create
    ActiveRecord::Schema.define do
      #region table
      create_table :corrections do |t|
        t.references :target, polymorphic: true, null: false
        t.string :column_name, null: false
        t.string :from_value, null: false
        t.string :to_value, null: false
        t.string :reason, null: false
        t.string :evidence, null: false
        t.references :operator, null: false, foreign_key: {to_table: :accounts}
        t.references :reviewer, null: false, foreign_key: {to_table: :accounts}
        t.datetime :created_at, null: false
      end
      #endregion
    end
  end
end

#region model
class Correction < ApplicationRecord
  class Mismatch < StandardError; end

  belongs_to :target, polymorphic: true
  belongs_to :operator, class_name: "Account"
  belongs_to :reviewer, class_name: "Account"
  validates :reason, :evidence, presence: true
  validates :reviewer_id, comparison: {other_than: :operator_id}

  # ブロックの前後で値を確認し、変更と補正の記録を同じトランザクションで保存する。
  def self.record!(target, column, from:, to:, **details)
    target.with_lock do
      expect!(target, column, from)
      yield
      expect!(target.reload, column, to)
      create!(target:, column_name: column, from_value: from, to_value: to,
              **details)
    end
  end

  def self.expect!(target, column, value)
    now = target[column]
    raise Mismatch, "#{target.class} #{target.id} は #{now} です" if now != value
  end
end
#endregion
