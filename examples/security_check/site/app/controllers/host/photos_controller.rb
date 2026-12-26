class Host::PhotosController < ApplicationController
  #region create
  def create
    event = @account.hosted_events.find(params[:event_id])
    event.update!(photo: PhotoFetcher.new.call(params.expect(:url)))
    redirect_to event, status: :see_other
  rescue PhotoFetcher::Refused => e
    redirect_to event, alert: e.message, status: :see_other
  end
  #endregion
end
