# frozen_string_literal: true

# 第55章。キューに残っているジョブの件数と、最も古いジョブの待ち時間を調べる。
#region waiting
require "sidekiq/api"

queue = Sidekiq::Queue.new("mailers")
puts "#{queue.size}件、最も古いジョブは#{(queue.latency / 60).round}分待っています"
#endregion
