# frozen_string_literal: true

# 開発環境へコピーする前に、復元したデータベースの個人情報を架空の値に変える。
#region anonymize
database = ApplicationRecord.connection_db_config.database
raise "#{database} では実行できません" unless database == "events_restore"

digest = BCrypt::Password.create("practice-only")
Account.find_each do |account|
  account.update!(email: "member-#{account.id}@example.invalid", password_digest: digest)
end
Reservation.find_each { |ticket| ticket.update!(name: "参加者#{ticket.id}", note: nil) }
Login.delete_all
#endregion
