class Host::AnnouncementsController < Host::BaseController
  def edit
    @announcement = AnnouncementRepository.new.find(@event.id)
  end

  def update
    command = EditAnnouncement.new(event_id: @event.id, body: params[:body])
    EditAnnouncementHandler.new.call(command)
    redirect_to edit_host_event_announcement_path(@event), notice: "保存しました。"
  rescue AnnouncementBody::Invalid
    @announcement = AnnouncementRepository.new.find(@event.id)
    render :edit, status: :unprocessable_content
  end
end
