# frozen_string_literal: true

#region look
queue = Sidekiq::Queue.new("mailers")
queue.size
queue.latency.round
queue.map(&:display_class).tally
#endregion
