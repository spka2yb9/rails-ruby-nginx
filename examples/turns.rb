# frozen_string_literal: true

# 2つの処理のSQLを交互に実行し、発行されたSQLと結果を実行順に記録する。
# 片方がロックを待っている間は、もう片方を先に進める。
class Turns
  EDGE = %w[BEGIN COMMIT ROLLBACK].freeze

  # quiet に一致するSQLは記録せず、順番の制御もしない。
  def initialize(quiet: nil, pause: 0.12)
    @quiet, @pause = quiet, pause
    @gate, @log, @tick, @lock = {}, [], 0, Mutex.new
  end

  # jobs は {"A" => 処理, "B" => 処理}。例外が発生した処理は、例外のクラス名を結果に入れる。
  def run(jobs)
    threads = jobs.map do |who, job|
      go = @gate[who] = Queue.new
      Thread.new do
        Thread.current[:turn] = who
        go.pop
        begin
          job.call
          "ok"
        rescue ActiveRecord::ActiveRecordError, Reservation::Conflict => e
          e.class.name
        end
      ensure
        ActiveRecord::Base.connection_handler.clear_active_connections!
      end
    end
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") do
      turns = jobs.keys.cycle
      400.times do
        break if threads.none?(&:alive?)
        @gate[turns.next] << true
        sleep @pause
      end
      threads.each { |t| t.join(10) || raise("処理がタイムアウトしました") }
    end
    {results: threads.map(&:value), beats:}
  end

  def start(_, id, payload)
    who = Thread.current[:turn]
    return if !who || payload[:name] == "SCHEMA" || @quiet&.match?(payload[:sql])
    @gate[who].pop unless EDGE.include?(payload[:sql])
    note(who:, sql: fill(payload), key: [id, payload.object_id], at: now)
  end

  def finish(_, id, payload)
    @lock.synchronize do
      entry = @log.find { |e| e[:key] == [id, payload.object_id] } or return
      entry.merge!(finish: @tick += 1, took: now - entry[:at], error: payload[:exception]&.last)
    end
  end

  private

  # 実行順の記録。ロックを待ったSQLは、待ち始め（waiting）と、相手の処理が終わった直後（resumed）の2件に分ける。
  def beats
    @log.flat_map do |e|
      others = @log.select { |o| o[:who] != e[:who] && o[:start] > e[:start] }
      waited = e[:took] > @pause / 2 && !EDGE.include?(e[:sql]) && others.any? { |o| o[:start] < e[:finish] }
      beat = e.slice(:who, :sql)
      # BEGINは最初のSQLの直前に発行される。
      outer = @log.find { |o| o[:who] == e[:who] && o[:start] < e[:start] && o[:finish] > e[:finish] }
      next [[outer ? outer[:start] - 0.5 : e[:start], {**beat, state: e[:error] ? "refused" : "done", error: e[:error]}]] unless waited
      release = others.sort_by { |o| o[:start] }.find { |o| o[:error] || EDGE.include?(o[:sql]) && o[:sql] != "BEGIN" }
      [[e[:start], {**beat, state: "waiting"}], [(release || e)[:start] + 0.5, {**beat, state: e[:error] ? "refused" : "resumed", error: e[:error]}]]
    end.sort_by(&:first).map { |_, beat| beat.compact }
  end

  def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)

  def note(**entry) = @lock.synchronize { @log << {**entry, start: @tick += 1} }

  def fill(payload)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
                 .gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-08-01 09:00:00'")
  end
end
