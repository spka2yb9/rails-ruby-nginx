# frozen_string_literal: true

#region report
class CacheErrorLogger
  def report(error, source:, **)
    return unless source == "redis_cache_store.active_support"

    Rails.logger.warn("cache_error #{error.class}")
  end
end
Rails.error.subscribe(CacheErrorLogger.new)
#endregion
