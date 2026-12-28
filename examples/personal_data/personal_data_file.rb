# frozen_string_literal: true

#region file
class PersonalDataFile
  STATUSES = {"confirmed" => "予約中", "cancelled" => "キャンセル済み"}.freeze
  ACTIONS = {
    "booked" => "申し込み", "renamed" => "名前の変更", "cancelled" => "キャンセル"
  }.freeze

  def initialize(account)
    @account = account
  end

  def to_h
    bookings = @account.reservations.order(:id).map { |ticket| booking(ticket) }
    {"メールアドレス" => @account.email, "予約" => bookings}
  end

  private

  def booking(ticket)
    {
      "予約番号" => ticket.id,
      "イベント" => ticket.event.title,
      "名前" => ticket.name,
      "貸し出しメモ" => ticket.note,
      "状態" => STATUSES.fetch(ticket.status),
      "変更" => ticket.changes_log.order(:id).map { |change| history(change) }
    }
  end

  # 操作した人の会員IDは書かず、本人か主催者かだけを書く
  def history(change)
    actor = change.actor_id == @account.id ? "本人" : "主催者"
    "#{ACTIONS.fetch(change.action)}（#{actor}）"
  end
end
#endregion
