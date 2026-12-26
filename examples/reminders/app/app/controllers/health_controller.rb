#region health
class HealthController < ActionController::API
  def tasks
    late, missing = TaskRun.late, EventReminder.missing
    healthy = late.empty? && missing.zero?
    render json: {late:, missing:}, status: healthy ? :ok : :service_unavailable
  end
end
#endregion
