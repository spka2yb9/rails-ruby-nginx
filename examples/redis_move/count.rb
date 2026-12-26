#region count
stats = Sidekiq::Stats.new
[stats.enqueued, stats.scheduled_size, stats.retry_size, stats.workers_size]
#endregion
