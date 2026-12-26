# 実行したINSERTの数を、標準出力とは別のファイルに書き出す。
require "active_support/notifications"
inserts = 0
ActiveSupport::Notifications.subscribe("sql.active_record") { |*, payload| inserts += 1 if payload[:sql].start_with?("INSERT") }
at_exit { File.write(ENV.fetch("COUNT_TO"), inserts) }
