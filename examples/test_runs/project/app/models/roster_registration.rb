class RosterRegistration
  def self.call(event, rows)
    rows.filter_map do |email, name|
      BookingIntake.call(event:, account: Account.find_by!(email:), name:, source: "csv")
    rescue Reservation::Closed, Reservation::Conflict
      nil
    end
  end
end
