# frozen_string_literal: true

#region job
class InquirePaymentsJob < ApplicationJob
  # 1分ごとに実行し、結果が分からない決済をミナト決済に問い合わせる。
  def perform
    Payment.where(state: %w[processing unknown]).find_each(&:inquire)
  end
end
#endregion
