# frozen_string_literal: true

module OrganizationBackfill
  module_function

  #region run
  def run
    Event.where(organization_id: nil).find_each do |event|
      ids = Membership.where(account_id: event.organizer_id).pluck(:organization_id)
      next unless ids.one?
      Event.where(id: event.id, organization_id: nil)
           .update_all(organization_id: ids.first)
    end
    Event.where(organization_id: nil).order(:id).pluck(:id, :title)
  end
  #endregion

  # 比べるための例。所属が2つ以上あっても、先に登録された団体を割り当てる。
  #region first
  def run_first
    Event.where(organization_id: nil).find_each do |event|
      first = Membership.where(account_id: event.organizer_id).order(:id).first
      event.update_columns(organization_id: first.organization_id) if first
    end
    Event.where(organization_id: nil).order(:id).pluck(:id, :title)
  end
  #endregion

  # 名簿を開ける会員のIDを、イベントごとに返す。移行の前は主催者、移行の後は団体に所属する担当者。
  #region viewers
  def viewers(by:)
    Event.order(:id).to_h do |event|
      ids = [event.organizer_id] if by == :organizer
      ids ||= Membership.where(organization_id: event.organization_id).pluck(:account_id)
      [event.id, ids.sort]
    end
  end
  #endregion
end
