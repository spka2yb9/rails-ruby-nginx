# frozen_string_literal: true

# 2つのコネクションのSQLを、指定した順番で1つずつ実行し、発行されたSQLを記録する。
class Duo
  # plan は [実行する処理, SQLの先頭の単語] の配列。:wait を付けたSQLは、完了を待たずに次へ進む。
  def initialize(plan)
    @plan, @log, @tick = plan.dup, [], 0
    @lock, @turn = Mutex.new, ConditionVariable.new
  end

  def run(jobs)
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") do
      jobs.map do |who, job|
        Thread.new do
          Thread.current.report_on_exception = false
          Thread.current.thread_variable_set(:who, who)
          job.call
        rescue Reservation::Conflict, ActiveRecord::StaleObjectError => e
          e.class.name
        ensure
          ActiveRecord::Base.connection_handler.clear_active_connections!
        end
      end.map(&:value)
    end.tap { raise "実行されなかったSQLがあります #{@plan}" if @plan.any? }
  end

  def log = @log.sort_by { |e| e[:start] }.map { |e| e.except(:id) }

  def start(_, id, payload)
    who, verb = watch(payload)
    return unless who
    @lock.synchronize do
      @turn.wait(@lock, 10) || raise("順番待ちがタイムアウトしました #{who} #{verb} #{@plan}") until verb == "BEGIN" || @plan.first&.first(2) == [who, verb]
      @log << {who:, sql: fill(payload), start: @tick += 1, id: [id, payload.object_id]}
      later if verb != "BEGIN" && @plan.first[2]
    end
  end

  def finish(_, id, payload)
    who, verb = watch(payload)
    return unless who
    @lock.synchronize do
      entry = @log.reverse.find { |e| e[:id] == [id, payload.object_id] }
      # 待っていたSQLは、相手のCOMMITが終わってから記録する。記録の順番を毎回同じにするため。
      @turn.wait(@lock, 10) while entry[:waited] && @log.any? { |e| e[:who] != who && !e[:finish] }
      entry.merge!(finish: @tick += 1, error: payload[:exception]&.last, rows: payload[:affected_rows] || payload[:row_count])
      pass if verb != "BEGIN" && !entry[:waited]
      @turn.broadcast
    end
  end

  private

  # 相手のコミットを待つSQLで使う。ロック待ちに入る時間を空けてから、相手のSQLを進める。
  def later
    @log.last[:waited] = true
    Thread.new do
      sleep 0.4
      @lock.synchronize { pass }
    end
  end

  def pass
    @plan.shift
    @turn.broadcast
  end

  def watch(payload)
    who = Thread.current.thread_variable_get(:who) or return
    return if payload[:name] == "SCHEMA"
    verb = payload[:sql][/\A\w+/]
    [who, verb] if %w[BEGIN COMMIT ROLLBACK SELECT INSERT UPDATE].include?(verb)
  end

  def fill(payload)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
                 .gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-08-01 09:00:00'")
  end
end
