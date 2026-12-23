# frozen_string_literal: true

# 空席数を一定の間隔で数え直すスレッド
class Vacancy
  class << self
    attr_reader :count, :thread

    #region vacancy
    def start
      @count = 0
      @thread = Thread.new do
        loop { sleep 0.05; @count += 1 }
      end
    end
    #endregion
  end
end
