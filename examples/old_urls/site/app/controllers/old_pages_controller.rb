#region controller
class OldPagesController < ApplicationController
  SATOYAMA_ID = 3
  NEW_SITE = {host: "events.example.com", protocol: "https"}.freeze

  def walk
    row = LegacyRow.find_by(organization_id: SATOYAMA_ID, kind: "event",
                            old_id: params[:no])
    row&.record_id ? move_to(event_url(row.record_id, **NEW_SITE)) : missing
  end

  def top = move_to(events_url(organization_id: SATOYAMA_ID, **NEW_SITE))
  def missing = render(:missing, status: :not_found)

  private

  def move_to(url)
    redirect_to url, status: :moved_permanently, allow_other_host: true
  end
end
#endregion
