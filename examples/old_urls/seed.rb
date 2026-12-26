# frozen_string_literal: true

# 第92章の移行を実行し、募集ページと前のURLの確認に使うデータを残す。
require_relative "../legacy_import/setup"
Dir.mktmpdir do |dir|
  OldSystem.new.write(dir)
  LegacyImport.new(Satoyama.reset, dir).run
end
Event.where(starts_at: nil).find_each { |event| event.update!(starts_at: event.closes_at + 1.hour) }
puts JSON.generate(events: LegacyRow.where(kind: "event").where.not(record_id: nil).count)
