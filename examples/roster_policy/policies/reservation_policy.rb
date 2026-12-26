# frozen_string_literal: true

#region policy
class ReservationPolicy
  def initialize(account, reservation)
    @account = account
    @reservation = reservation
  end

  # 名前を変更できるのは、本人とイベントの主催者
  def update?
    owner? || organizer?
  end

  private

  def owner?
    @reservation.account == @account
  end

  def organizer?
    @reservation.event.organizer == @account
  end
end
#endregion

# Punditを入れてから追加する部分。
class ReservationPolicy
  #region scope
  def edit?
    update?
  end

  class Scope
    def initialize(account, scope)
      @account = account
      @scope = scope
    end

    # 本人の予約と、名簿で名前を見られる予約
    def resolve
      events = EventPolicy::Scope.new(@account, Event).resolve
      @scope.where(account: @account).or(@scope.where(event: events))
    end
  end
  #endregion
end
