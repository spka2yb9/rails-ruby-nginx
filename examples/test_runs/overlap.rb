# 記録用。テストの途中で、同時に動く別の実行が終わるのを1回だけ待つ。
# OVERLAP は、待ち合わせに使うファイルを置くディレクトリ。OVERLAP_POINT は待つ場所。
module Overlap
  LOCK = Mutex.new
  def self.wait
    LOCK.synchronize do
      dir = ENV.fetch("OVERLAP")
      File.write("#{dir}/waiting", "")
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 30
      until File.exist?("#{dir}/go")
        raise "同時に動く別の実行が終わりません" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline
        sleep 0.02
      end
    end
  end
end
RSpec.configure do |config|
  if ENV["OVERLAP_POINT"] == "context"
    config.before(:context) { Overlap.wait }
  else
    # 行をコミットしてから予約の受付処理を呼び出すテストで待つ。
    config.before(:suite) do
      BookingIntake.singleton_class.prepend(Module.new do
        def call(...)
          Overlap.wait if ActiveRecord::Base.lease_connection.open_transactions.zero?
          super
        end
      end)
    end
  end
end
