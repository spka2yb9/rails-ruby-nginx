# frozen_string_literal: true

class EventPolicy
  def initialize(account, event)
    @account = account
    @event = event
  end

  #region roster
  # 名簿を見られるのは、イベントの主催者と受付を手伝うスタッフ
  def roster?
    @event.organizer == @account || @event.staff?(@account)
  end
  #endregion

  #region columns
  # 名簿に載せる項目。メールアドレスは主催者だけに見せる
  def roster_columns
    columns = {"予約番号" => "reservations.id", "名前" => "reservations.name"}
    columns["メールアドレス"] = "accounts.email" if @event.organizer == @account
    columns
  end
  #endregion

  class Scope
    def initialize(account, scope)
      @account = account
      @scope = scope
    end

    # 主催するイベントと、受付を手伝うイベント。
    def resolve
      staffed = EventStaff.where(account: @account).select(:event_id)
      @scope.where(organizer: @account).or(@scope.where(id: staffed))
    end
  end
end
