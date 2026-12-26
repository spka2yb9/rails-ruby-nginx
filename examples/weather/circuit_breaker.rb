# frozen_string_literal: true

#region breaker
class CircuitBreaker
  class Open < StandardError; end

  # limit 回続けて失敗したら、wait 秒の間は呼び出さない。
  def initialize(errors:, limit:, wait:)
    @errors = errors
    @limit = limit
    @wait = wait
    @lock = Mutex.new
    reset
  end

  def call
    raise Open unless allowed?
    result = yield
    @lock.synchronize { reset }
    result
  rescue *@errors
    @lock.synchronize { count_failure }
    raise
  end

  private

  # wait 秒たったら1件だけ通し、その結果が出るまで、ほかのスレッドには呼び出させない。
  def allowed?
    @lock.synchronize do
      next true unless @retry_at
      next false if now < @retry_at
      @retry_at = now + @wait
      true
    end
  end

  def reset
    @failures = 0
    @retry_at = nil
  end

  def count_failure
    @failures += 1
    @retry_at = now + @wait if @failures >= @limit
  end

  def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
end
#endregion
