# frozen_string_literal: true

require_relative "setup"
require_relative "trial"
require_relative "places"

HERE = __dir__
data = {**VERSIONS, trials: [], calls: [], places: []}
patch = ->(name) { File.join(HERE, "changes", "#{name}.diff") }

# 子プロセスで実行した結果を、JSONで受け取る。
def apart
  from, to = IO.pipe
  child = fork do
    $VERBOSE = nil
    from.close
    to.write(JSON.generate(yield))
    to.close
    exit!(0)
  end
  to.close
  JSON.parse(from.read, symbolize_names: true).tap { Process.wait(child) }
end

# 1つの仕様変更を、経路ごとに書いたコードと、共通化したコードに適用する。
[["none", "repeated", nil, "pause"], ["pause", "repeated", "pause_web", "pause"],
 ["pause", "repeated", "pause_repeated", "pause"], ["pause", "gathered", "pause_gathered", "pause"],
 ["trim", "repeated", "trim_repeated", "trim"], ["trim", "gathered", "trim_gathered", "trim"],
 ["late", "repeated", "late_repeated", "late"], ["late", "gathered", "late_gathered", "late"],
 ["visit", "repeated", "visit_repeated", "visit"], ["visit", "gathered", "visit_gathered", "visit"]].each do |change, design, name, tag|
  examples = Trial.run(base: File.join(HERE, design), spec: File.join(HERE, "windows_spec.rb"),
                       patches: [name && patch[name]].compact, tags: ["base", tag])
  data[:trials] << {change:, design:, patch: name, files: name ? Trial.numstat(patch[name]) : [], examples:}
end

# 呼び出された順番を記録する。SQLは予約の受付処理の中で発行したものだけを残す。
SHOW = {Event => ->(e) { "イベントID #{e.id}" }, Account => ->(a) { a.email[/\w+/] }, String => :inspect.to_proc}.freeze
class Calls
  attr_reader :log

  def initialize = (@log, @inside = [], false)

  def watch
    trace = TracePoint.new(:call, :return) do |tp|
      if tp.method_id == :create && tp.self.is_a?(ActionController::Base)
        @log << {at: "controller", kind: "start"} if tp.event == :call
      elsif tp.method_id == :call && tp.self.equal?(BookingIntake)
        @inside = tp.event == :call
        next if tp.event == :return
        args = tp.parameters.to_h { |_, name| [name, tp.binding.local_variable_get(name)] }
        @log << {at: "intake", kind: "start", args: args.transform_values { |v| SHOW.fetch(v.class)[v] }}
      end
    end
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") { trace.enable { yield } }
  end

  def call(*, payload)
    sql = payload[:sql].delete("`")
    return unless @inside && sql.match?(/\A(BEGIN|COMMIT|ROLLBACK|INSERT|SELECT .*(FOR UPDATE|COUNT|1 AS one))/)
    @log << {at: "table", kind: sql[/FOR UPDATE|COUNT|1 AS one/] || sql[/\A\w+( INTO \w+)?/]}
  end
end

data[:calls] = apart do
  Dir[File.join(HERE, "gathered", "*.rb")].sort.each { |f| load f }
  %w[web host console].product(%w[open full closed blank]).map do |from, scene|
    reset_events(capacity: scene == "full" ? 1 : 3, closes_at: scene == "closed" ? 1.minute.ago : 1.year.from_now)
    name = scene == "blank" ? "" : "森"
    client = Screen.new(from == "web" ? 3 : 4) unless from == "console"
    calls = Calls.new
    result = nil
    calls.watch do
      result = case from
               when "web" then client.post("/events/7/reservations", reservation: {name:})
               when "host" then client.post("/host/events/7/reservations", reservation: {email: "mori@example.test", name:})
               else
                 BookingIntake.call(event: Event.find(7), account: Account.find(3), name:, source: "host").id
               end
    rescue Reservation::Closed, Reservation::Conflict, ActiveRecord::RecordInvalid => e
      result = "#{e.class}: #{e.message}"
    end
    ticket = Reservation.find_by(event_id: 7, account_id: 3)
    {from:, scene:, result:, log: calls.log,
     saved: ticket && {id: ticket.id, name: ticket.name, source: ticket.source, actor: ticket.changes_log.pluck(:actor_id)}}
  end
end

# ルールを書く場所を1つずつ変え、受付のほかの操作も試す。
%w[name closed log].product(%w[model intake]).each do |rule, place|
  data[:places] << {rule:, place:, results: apart do
    Reservation.clear_validators!
    at = {"name" => "model", "closed" => "intake", "log" => "intake", rule => place}
    at.each { |r, p| Reservation.class_eval(&Places.const_get(r.upcase)) if p == "model" }
    book = lambda do |event, name|
      event.with_lock do
        raise Reservation::Conflict, "blank_name" if at["name"] == "intake" && name.blank?
        raise Reservation::Closed, "closed" if at["closed"] == "intake" && !event.open_for_changes?
        ticket = event.reservations.create!(account_id: 3, name:, source: "host")
        ticket.changes_log.create!(action: "booked", actor: event.organizer) if at["log"] == "intake"
      end
    end
    jobs = {
      "host" => -> { book.call(Event.find(7), "森") },
      "blank" => -> { Event.find(7).reservations.create!(account_id: 3, name: "") },
      "move" => -> { Event.find(8).reservations.create!(account_id: 3, name: "森") },
      "erase" => -> { Reservation.find(1).update!(note: nil) }
    }
    jobs.map do |job, run|
      reset_events
      Reservation.where(id: 1).update_all(note: "双眼鏡", event_id: job == "erase" ? 8 : 7)
      Event.where(id: 8).update_all(closes_at: 1.year.ago)
      BookingChange.delete_all
      error = begin
        run.call
        nil
      rescue Reservation::Closed, Reservation::Conflict, ActiveRecord::RecordInvalid => e
        e.message
      end
      {job:, error:, log: BookingChange.pluck(:actor_id)}
    end
  end}
end

File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts "#{data[:trials].size}回のRSpec、#{data[:calls].size}通りの呼び出し、#{data[:places].size}通りのルールの置き場所を記録しました"
