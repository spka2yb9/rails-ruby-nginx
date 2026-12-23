# frozen_string_literal: true

#region sampler
# 別のスレッドから短い間隔で、実行中の行を記録する
def sample
  worker = Thread.current
  stacks, done = [], false
  watcher = Thread.new do
    until done
      stacks << worker.backtrace
      sleep 0.001
    end
  end
  yield
  done = true
  watcher.join
  stacks
end
#endregion
