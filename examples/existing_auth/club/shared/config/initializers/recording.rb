# 記録を読みやすくするため、開発環境でSQLに付くコメントを出さない。メールは送信しない。
Rails.application.config.active_record.query_log_tags_enabled = false
Rails.application.config.action_mailer.delivery_method = :test
Rails.application.config.action_mailer.default_url_options = {host: "localhost"}
