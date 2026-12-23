#region register
class RosterRegistration
  # rows は [メールアドレス, 名前] の配列。登録できた予約を返す。
  def self.call(event, rows)
    rows.filter_map do |email, name|
      guest = Account.find_by!(email:)
      event.with_lock do
        next unless event.open_for_changes?
        confirmed = event.reservations.confirmed
        next if confirmed.exists?(account: guest)
        next if confirmed.count >= event.capacity

        event.reservations.create!(account: guest, name:, source: "csv")
             .tap { |t| t.changes_log.create!(action: "booked", actor: event.organizer) }
      end
    end
  end
end
#endregion
