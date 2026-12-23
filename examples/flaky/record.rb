# frozen_string_literal: true

# テストデータの作り方、テストダブルの種類、レイヤーごとのテストで見つかる不具合を記録する。
require "factory_bot"
require "tempfile"
require_relative "../designs/setup"
require_relative "../intake/trial"
require_relative "mail_server"

HERE = __dir__
TABLES = [Account, Event, Reservation].freeze
data = {**VERSIONS, factory_bot: FactoryBot::VERSION, data: [], fourth: [], doubles: [], layers: []}
def clear_all = [Login, BookingChange, Reservation, Visit, Event, ApiClient, Account].each(&:delete_all)
def failure_of
  yield
  nil
rescue StandardError => e
  "#{e.class.name.demodulize}: #{e.message}"
end

# 作り方とクリーンアップの方法を変えて、実行されたINSERTと、残った行を数える。
FactoryBot.definition_file_paths = ["#{HERE}/../test_runs/project/spec/factories"]
FactoryBot.find_definitions
include FactoryBot::Syntax::Methods
other = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "recorder",
                           password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording")
inserts = []
ActiveSupport::Notifications.subscribe("sql.active_record") do |*, payload|
  inserts << payload[:sql][/INSERT INTO `(\w+)`/, 1] if payload[:sql].start_with?("INSERT")
end
ways = {
  "build" => -> { [build(:reservation)] },
  "build_stubbed" => -> { [build_stubbed(:reservation)] },
  "create" => -> { [create(:reservation)] },
  "list" => -> { create_list(:reservation, 3) },
  "shared" => lambda do
    event = create(:event)
    create_list(:reservation, 3, event:)
  end
}
count = ->(ask) { TABLES.map(&:table_name).to_h { |t| [t, ask["SELECT COUNT(*) FROM #{t}"]] } }
inside = -> { count[->(sql) { db.uncached { db.select_value(sql) } }] }
outside = -> { count[->(sql) { other.query(sql, as: :array).first.first }] }
ways.each do |way, make|
  %w[none rollback].each do |cleanup|
    clear_all
    inserts.clear
    entry = {way:, cleanup:}
    test = lambda do
      tickets = make.call
      entry.update(persisted: tickets.first.persisted?, inserts: inserts.tally, events: tickets.map(&:event).uniq.size,
                   inside: inside.call, outside: outside.call)
    end
    if cleanup == "none"
      test.call
    else
      ActiveRecord::Base.transaction(joinable: false) { test.call && raise(ActiveRecord::Rollback) }
    end
    data[:data] << entry.update(after: inside.call)
  end
end
# 定員3人のイベントに予約を3件用意したつもりで、4人目が申し込む。
%w[list shared].each do |way|
  clear_all
  event = ways[way].call.first.event
  error = failure_of { BookingIntake.call(event:, account: create(:account), name: "4人目", source: "web") }
  data[:fourth] << {way:, booked: event.reservations.count, error:}
end
clear_all
PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }

# テストダブルの種類と、送信用のクラスの変更を組み合わせる。実際の送信結果は、本物のクラスからローカルのSMTPサーバーに送信して調べる。
sending = File.join(HERE, "../designs/sending")
load File.join(HERE, "../designs/by_case/reservation.rb")
kinds = {"double" => "doubles/double_spec.rb", "instance_double" => "doubles/instance_double_spec.rb",
         "list" => "../designs/sending/injected_spec.rb", "smtp" => "doubles/smtp_spec.rb"}
[nil, "renamed", "argument", "lost"].each do |change|
  patches = change ? [File.join(HERE, "changes/#{change}.diff")] : []
  kinds.each do |kind, spec|
    real = Tempfile.new("real")
    examples = Trial.run(base: sending, spec: File.join(HERE, spec), patches:, lib: "{mailboxes,injected}.rb") do
      reset_events
      server = TestMailServer.start
      ENV["SMTP_PORT"] = server.port
      error = failure_of { BookingNotice.deliver(Reservation.find(1)) }
      File.write(real.path, JSON.generate({error:, letters: server.letters}))
    end
    data[:doubles] << {kind:, change:, passed: examples.all? { |e| e[:passed] },
                       message: examples.filter_map { |e| e[:message] }.first, real: JSON.parse(File.read(real.path))}
  end
end

# 不具合を1つずつ入れて、どのレイヤーのテストが失敗するかを調べる。
Dir.mktmpdir("layers-") do |base|
  FileUtils.cp_r(File.join(HERE, "../designs/by_case/."), base)
  FileUtils.cp([File.join(HERE, "../intake/gathered/booking_intake.rb"), File.join(HERE, "../public_api/base_controller.rb")], base)
  [nil, "capacity", "deadline", "organizer", "status", "recipient", "actor"].each do |bug|
    patches = bug ? [File.join(HERE, "changes/#{bug}.diff")] : []
    %w[intake request notice].each do |layer|
      examples = Trial.run(base:, spec: File.join(HERE, "layers/#{layer}_spec.rb"), patches:)
      data[:layers] << {bug:, layer:, examples:}
    end
  end
end
raise "不具合がないのに失敗しました" if data[:layers].first(3).any? { |l| l[:examples].any? { |e| !e[:passed] } }

File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts "データの作り方#{data[:data].size}通り、テストダブル#{data[:doubles].size}通り、レイヤーと不具合#{data[:layers].size}通りを記録しました"
