class ExpenseRequest < ApplicationRecord
  class Conflict < StandardError; end
  has_many :approvals
  has_many :reminders

  # 課長の判断を保存する。seen は、課長が開いた画面の lock_version
  def decide!(approver:, action:, seen:)
    raise Conflict, state unless state == "submitted"

    transaction do
      update!(state: action, lock_version: seen)
      approvals.create!(approver:, action:, amount:)
    end
  end

  # 金額を変更した申請は、課長の承認からやり直す。
  def change_amount!(amount, seen:)
    raise Conflict, state if state == "paid"

    update!(amount:, state: "submitted", lock_version: seen)
  end

  # 期限を過ぎても状態は変えず、代理承認者に送る連絡を1件だけ登録する。
  def self.handle_overdue!
    where(state: "submitted", due_at: ..Time.current).find_each do |request|
      request.reminders.find_or_create_by!(account_id: request.deputy_id)
    end
  end
end
