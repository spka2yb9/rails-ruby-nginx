class Host::SummariesController < Host::BaseController
  #region show
  def show
    key = "reservation_counts"
    counts = Rails.cache.fetch(key, expires_in: 5.minutes) do
      @organization.reservations.confirmed.group("events.title").count
    end
    render json: counts
  end
  #endregion
end
