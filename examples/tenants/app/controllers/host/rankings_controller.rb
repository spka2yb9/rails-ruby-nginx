class Host::RankingsController < Host::BaseController
  #region show
  def show
    counts = Event.joins(:reservations).group(:title).count
    render json: counts.max_by(3) { |_title, number| number }
  end
  #endregion
end
