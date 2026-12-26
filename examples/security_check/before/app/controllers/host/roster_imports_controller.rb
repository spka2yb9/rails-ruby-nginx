class Host::RosterImportsController < ApplicationController
  #region show
  def show
    @import = RosterImport.find(params[:id])
  end
  #endregion
end
