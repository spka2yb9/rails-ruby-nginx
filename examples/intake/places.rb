# 同じルールをモデルに書いた場合のコード。予約の受付処理に書いた場合は booking_intake.rb と同じ。
module Places
  NAME = proc do
    #region name
    validates :name, presence: true
    #endregion
  end

  CLOSED = proc do
    #region closed
    validate do
      errors.add(:base, "締め切りを過ぎています") unless event.open_for_changes?
    end
    #endregion
  end

  LOG = proc do
    #region log
    after_create { changes_log.create!(action: "booked", actor: account) }
    #endregion
  end
end
