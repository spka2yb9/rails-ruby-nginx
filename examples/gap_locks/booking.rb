# frozen_string_literal: true

# 同じ会員の予約がまだないことを確認してから追加する、2つのメソッド。何をロックするかだけが違う。
class Event
  #region missing
  def reserve_unless_found!(account, name)
    transaction do
      reservations.lock.find_by(confirmed_account_id: account.id) ||
        reservations.create!(account: account, name: name)
    end
  end
  #endregion

  #region event
  def reserve_with_event_lock!(account, name)
    with_lock do
      reservations.find_by(confirmed_account_id: account.id) ||
        reservations.create!(account: account, name: name)
    end
  end
  #endregion
end
