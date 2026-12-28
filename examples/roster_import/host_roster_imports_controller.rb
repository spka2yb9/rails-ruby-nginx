class Host::RosterImportsController < MemberController
  before_action :require_account

  #region create
  def create
    event = @account.hosted_events.find(params[:event_id])
    input = params.fetch(:roster_import, {}).permit(:file)
    import = event.roster_imports.create!(uploaded_by: @account, **input)
    import.read_rows!
    redirect_to host_event_roster_import_path(event, import), status: :see_other
  rescue ActiveRecord::RecordInvalid => e
    render plain: e.record.errors.map(&:message).join("\n"), status: :unprocessable_content
  rescue RosterImport::Unreadable => e
    import.file.purge
    import.destroy!
    render plain: e.message, status: :unprocessable_content
  end
  #endregion

  #region file
  def file
    event = @account.hosted_events.find(params[:event_id])
    import = event.roster_imports.find(params[:id])
    send_data import.file.download, filename: import.file.filename.to_s, type: "text/csv"
  end
  #endregion
end
