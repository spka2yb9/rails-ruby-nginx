class Host::AnnouncementsController < Host::BaseController
  before_action :set_announcement

  def edit; end

  def update
    if @announcement.update(announcement_params)
      redirect_to edit_host_event_announcement_path(@event), notice: "保存しました。"
    else
      render :edit, status: :unprocessable_content
    end
  end

  private

  def set_announcement
    @announcement = @event.announcement || @event.build_announcement
  end

  def announcement_params
    params.expect(announcement: [:body])
  end
end
