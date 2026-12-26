class Host::BookingExportsController < ApplicationController
  include ActiveStorage::SetCurrent

  #region create
  def create
    export = @account.booking_exports.find_by(state: %w[requested running])
    unless export
      export = BookingExport.request!(@account, params.expect(:year).to_i)
      BookingExportJob.perform_later(export.id)
    end
    redirect_to host_booking_export_path(export), status: :see_other
  end

  def show
    @export = @account.booking_exports.find(params[:id])
  end
  #endregion

  #region file
  def file
    export = @account.booking_exports.find(params[:id])
    raise ActiveRecord::RecordNotFound unless export.viewable?

    redirect_to export.file.url(expires_in: 1.minute, disposition: :attachment),
                allow_other_host: true
  end
  #endregion
end
