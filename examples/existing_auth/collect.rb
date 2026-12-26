# frozen_string_literal: true

# 3つのアプリの記録と、ジェネレーターが作ったコードを1つのJSONにまとめる。
require "json"

work = ARGV.fetch(0)
apps = %w[own generated devise].to_h { |name| [name, JSON.parse(File.read("#{work}/#{name}.json"))] }
# ファイル名の日時は実行するたびに変わるので、言葉に置き換える。
output = ->(name) { File.read("#{work}/#{name}.txt").gsub(/\d{14}(?=_)/, "（日時）").lines(chomp: true) }
code = ->(name, path) { File.read("#{work}/#{name}/#{path}") }

puts JSON.pretty_generate(
  versions: {rails: "8.1.2", devise: "5.0.4"},
  apps:,
  generator: output.call("generated"),
  files: {
    authentication: code.call("generated", "app/controllers/concerns/authentication.rb"),
    sessions: code.call("generated", "app/controllers/sessions_controller.rb"),
    passwords: code.call("generated", "app/controllers/passwords_controller.rb"),
    current: code.call("generated", "app/models/current.rb"),
    migration: File.read(Dir["#{work}/generated/db/migrate/*_create_sessions.rb"].first)
  },
  devise_files: output.call("devise").grep(/\A +(create|insert|route)/),
  devise_routes: File.readlines("#{work}/routes.txt", chomp: true),
  # 初期化ファイルにはランダムな値も入っているので、本文で使う設定だけを残す。
  settings: code.call("devise", "config/initializers/devise.rb").lines(chomp: true).grep(/config\.(remember_for|timeout_in|password_length|maximum_attempts|reset_password_within) = /)
)
