class ExpenseRequest < ApplicationRecord
  class Conflict < StandardError; end
  has_many :approvals

  # 課長の判断を保存する。action は reviewed（承認）か returned（差し戻し）
  def decide!(approver:, action:)
    with_lock do
      raise Conflict, state unless state == "submitted"

      update!(state: action)
      approvals.create!(approver:, action:, amount:)
    end
  end

  # 申請者は、支払いが終わるまで金額を変更できる。
  def change_amount!(amount)
    with_lock do
      raise Conflict, state if state == "paid"

      update!(amount:)
    end
  end

  # 期限を過ぎた申請を、次の経理担当に進める。
  def self.handle_overdue!
    where(state: "submitted", due_at: ..Time.current).find_each do |request|
      request.update!(state: "reviewed")
    end
  end
end
