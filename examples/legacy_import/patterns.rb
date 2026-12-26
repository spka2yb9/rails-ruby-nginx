# frozen_string_literal: true

#region count
rows = CSV.read("bookings.csv", headers: true)
rows.map { |row| row["入金額"].gsub(/\d+/, "9") }.tally
#endregion
