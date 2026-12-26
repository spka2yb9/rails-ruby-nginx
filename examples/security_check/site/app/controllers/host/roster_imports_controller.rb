class Host::RosterImportsController < ApplicationController
  #region show
  def show
    event = @account.hosted_events.find(params[:event_id])
    @import = event.roster_imports.find(params[:id])
  end
  #endregion
end
