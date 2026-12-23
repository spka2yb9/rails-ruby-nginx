class WeeklyDigestJob < ActiveJob::Base
  #region perform
  def perform(account_id, organization_id)
    account = Account.find(account_id)
    rows = Reservation.where(created_at: 1.week.ago..).includes(:event)
    DigestMailer.weekly(account, rows.to_a).deliver_now
  end
  #endregion
end
