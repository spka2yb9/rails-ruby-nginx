# frozen_string_literal: true

#region trace
class RequestTrace
  Span = Struct.new(:name, :parent, :from, :to, :payload)

  def self.record(pattern)
    trace = new
    ActiveSupport::Notifications.subscribed(trace, pattern) { yield }
    trace.spans
  end

  attr_reader :spans

  def initialize
    @spans, @open, @thread = [], [], Thread.current
  end

  # 処理が始まったら、まだ終わっていないスパンの子として追加する
  def start(name, _id, payload)
    return unless Thread.current == @thread

    @spans << Span.new(name, @open.last, now, nil, payload)
    @open << (@spans.size - 1)
  end

  def finish(_name, _id, _payload)
    @spans[@open.pop].to = now if Thread.current == @thread
  end

  private

  def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
end
#endregion
