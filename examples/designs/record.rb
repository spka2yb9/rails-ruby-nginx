# frozen_string_literal: true

require "socket"
require_relative "setup"
require_relative "../intake/trial"
%w[flags state].each { |f| require_relative "states/#{f}" }

HERE = __dir__
data = {**VERSIONS, states: [], moves: [], typos: [], designs: {}, trials: [], sending: [], specs: []}

# インポートの状態を、真偽値の3つのカラムと、状態を表す1つのカラムで比べる。
#region flag_table
ActiveRecord::Schema.define do
  create_table :flag_imports do |t|
    t.boolean :running, null: false, default: false
    t.boolean :failed, null: false, default: false
    t.boolean :finished, null: false, default: false
  end
end
#endregion
#region state_table
ActiveRecord::Schema.define do
  create_table :state_imports do |t|
    t.string :state, null: false, default: "uploaded"
  end
end
#endregion
def failure_of
  yield
  nil
rescue StandardError => e
  "#{e.class.name.demodulize}: #{e.message}"
end
{"clean" => %i[start! finish!], "retry" => %i[start! fail! start! finish!],
 "again" => %i[start! finish! start!], "skip" => %i[finish!]}.each do |story, jobs|
  {"flags" => FlagImport, "state" => StateImport}.each do |way, model|
    import = model.create!
    note = ->(job, error) { {job:, error:, row: import.reload.attributes.except("id"), label: import.label} }
    data[:states] << {story:, way:, steps: [note[nil, nil], *jobs.map { |job| note[job, failure_of { import.public_send(job) }] }]}
  end
end
StateImport::MOVES.each_key do |state|
  %i[start! finish! fail!].each do |job|
    import = StateImport.create!(state:)
    error = failure_of { import.public_send(job) }
    data[:moves] << {from: state, job:, to: error ? nil : import.reload.state}
  end
end
# 状態の値を打ち間違えた場合。
class PlainImport < ActiveRecord::Base; self.table_name = "state_imports"; end
class EnumImport < ActiveRecord::Base
  self.table_name = "state_imports"
  #region enum
  enum :state, {uploaded: "uploaded", running: "running",
                failed: "failed", finished: "finished"}
  #endregion
end
{"plain" => PlainImport, "validates" => StateImport, "enum" => EnumImport}.each do |way, model|
  import = model.create!
  error = failure_of { import.update!(state: "finish") }
  data[:typos] << {way:, error:, saved: PlainImport.find(import.id).state}
end

# 通知の3つの設計案に、同じ仕様変更を加える。
%w[by_case by_class by_caller].each do |design|
  base = File.join(HERE, design)
  data[:designs][design] = Dir.children(base).sort
  [nil, "kiosk", "place", "summary"].each do |request|
    patch = request && File.join(HERE, "changes", "#{request}_#{design}.diff")
    tags = request == "summary" ? %w[base ~each summary] : ["base", request].compact
    examples = Trial.run(base:, spec: File.join(HERE, "notice_spec.rb"), patches: [patch].compact, tags:)
    failed = examples.reject { |e| e[:passed] }
    raise "#{design} #{request} #{failed}" if failed.any?
    data[:trials] << {design:, request:, files: patch ? Trial.numstat(patch) : [], examples:}
  end
end

# メールを受信するだけのSMTPサーバー。届いたメールの宛先と本文を記録する。
RECEIVED = []
SERVER = TCPServer.new("127.0.0.1", 0)
Thread.new do
  loop do
    Thread.new(SERVER.accept) do |io|
      io.write("220 mail.example.test\r\n")
      letter = nil
      while (line = io.gets)
        if letter
          next letter << line unless line == ".\r\n"
          RECEIVED << letter.join.force_encoding("UTF-8")
          letter = nil
          io.write("250 OK\r\n")
        elsif line.start_with?("DATA")
          letter = []
          io.write("354 go\r\n")
        else
          io.write(line.start_with?("QUIT") ? "221 bye\r\n" : "250 OK\r\n")
        end
      end
    end
  end
end
OPEN_PORT = SERVER.addr[1].to_s
CLOSED_PORT = TCPServer.new("127.0.0.1", 0).then { |s| s.addr[1].to_s.tap { s.close } }

require_relative "sending/mailboxes"
load File.join(HERE, "by_case/reservation.rb")
load File.join(HERE, "sending/injected.rb")
{"smtp" => OPEN_PORT, "stopped" => CLOSED_PORT, "screen" => OPEN_PORT, "list" => OPEN_PORT}.each do |target, port|
  ENV["SMTP_PORT"] = port
  reset_events
  RECEIVED.clear
  list = ListMailbox.new
  mailbox = {"screen" => ScreenMailbox.new, "list" => list}.fetch(target) { SmtpMailbox.new }
  screen = StringIO.new
  error = failure_of do
    ticket = BookingIntake.call(event: Event.find(7), account: Account.find(3), name: "森", source: "web")
    $stdout = screen
    BookingNotice.deliver(ticket, mailbox:)
  ensure
    $stdout = STDOUT
  end
  data[:sending] << {target:, booked: Reservation.where(account_id: 3).count, error: error&.sub(/ port \d+/, ""),
                     smtp: RECEIVED.map { |l| l.gsub("\r\n", "\n").strip }, screen: screen.string.lines(chomp: true), list: list.letters}
end

# 送信用のオブジェクトをメソッドの中で作るコードと、引数で受け取るコードを、同じ内容でテストする。
ENV["SMTP_PORT"] = CLOSED_PORT
%w[inside injected].each do |way|
  source = File.read(File.join(HERE, "sending/#{way}_spec.rb"))
  body = source[/#region spec\n(.*?)  #endregion/m, 1]
  [nil, "smtp_client"].each do |change|
    examples = Trial.run(base: File.join(HERE, "sending"), spec: File.join(HERE, "sending/#{way}_spec.rb"),
                         patches: change ? [File.join(HERE, "sending/#{change}.diff")] : [], lib: "{mailboxes,#{way}}.rb")
    data[:specs] << {way:, change:, setup: body[/do\n(.*?)\n\n/m, 1].lines.size, passed: examples.all? { |e| e[:passed] },
                     message: examples.filter_map { |e| e[:message] }.first&.lines&.first&.strip&.sub(/ port \d+/, "")}
  end
end

File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts "状態#{data[:states].size}通り、設計案#{data[:trials].size}回、送信#{data[:sending].size}通りを記録しました"
