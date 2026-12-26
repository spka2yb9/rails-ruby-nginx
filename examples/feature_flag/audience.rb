# frozen_string_literal: true

# 会員100人が申し込み画面を5回ずつ開いたときに、入力欄を表示する会員を記録する。
# APP_ROOT が割合の決め方を表す。FLIPPER を指定すると、自分で書いた Feature の代わりにFlipperを使う。
require_relative "boot"

srand(74) # rand の結果を、記録のたびに同じにする
members = Account.order(:id).to_a
feature = Feature.create_with(percentage: 0).find_or_create_by!(name: "car_visit")
enabled = ->(name, member) { Feature.enabled?(name, member) }
change = ->(percentage) { feature.update!(percentage:) }
hosts_only = -> { feature.update!(hosts: true) }
if ENV["FLIPPER"]
  require "flipper"
  require "flipper/adapters/active_record"
  # flipper-active_record が用意しているマイグレーションをそのまま使う
  template = "#{Gem.loaded_specs["flipper-active_record"].full_gem_path}/lib/generators/flipper/templates/migration.erb"
  migration_version = "[8.1]"
  eval(ERB.new(File.read(template)).result(binding))
  ActiveRecord::Migration.verbose = false
  CreateFlipperTables.new.migrate(:up)
  # アプリの起動時に読み込めば自動で入るモジュール。会員を区別する値（Account;3 など）を返す
  require "flipper/model/active_record"
  Account.include(Flipper::Model::ActiveRecord)
  #region hosts
  Flipper.register(:hosts) { |account, _context| account.host? }
  #endregion
  Flipper.configure { |config| config.adapter { Flipper::Adapters::ActiveRecord.new } }
  enabled = ->(name, member) { Flipper.enabled?(name, member) }
  change = ->(percentage) { Flipper.enable_percentage_of_actors(:car_visit, percentage) }
  hosts_only = -> { Flipper.enable_group(:car_visit, :hosts) }
end
opens = ->(times) { Array.new(times) { members.select { |m| enabled.(:car_visit, m) }.map(&:id) } }
result = [10, 50, 100].to_h do |percentage|
  change.(percentage)
  [percentage, opens.(5)]
end
result = result.transform_values(&:uniq) unless ENV["RANDOM_OPENS"] # 5回とも同じなら、1つにまとまる
# 主催者だけに公開した場合
change.(0)
hosts_only.()
result[:hosts] = opens.(1).first
if ENV["FLIPPER"]
  # 本文に載せるコマンドを1行ずつ実行し、戻り値を残す
  Flipper.disable(:car_visit)
  lines = File.readlines("#{__dir__}/flipper_commands.rb", chomp: true).grep(/\AFlipper/)
  result[:commands] = lines.map { |line| [line, eval(line).as_json] }
elsif !ENV["RANDOM_OPENS"]
  # 別のフラグを1割に公開した場合
  Feature.create!(name: "seat_map", percentage: 10)
  result[:other] = members.select { |m| enabled.(:seat_map, m) }.map(&:id)
  # フラグの名前を混ぜずに計算した場合。どのフラグでも同じ会員になる
  result[:id_only] = members.select { |m| Zlib.crc32(m.id.to_s) % 100 < 10 }.map(&:id)
  # 全員に公開してから20日たったフラグを、本文に載せるSQLで検索する
  feature.update_columns(percentage: 100, updated_at: 20.days.ago)
  result[:leftovers] = ActiveRecord::Base.connection.select_rows(File.read("#{__dir__}/leftovers.sql")).map { |row| row.first(2) }
end
puts JSON.generate(result)
