class Announcement
  attr_reader :event_id, :body, :events

  def initialize(event_id:, body: nil)
    @event_id = event_id
    @body = body
    @events = []
  end

  def edit(body:)
    @body = body
    @events << AnnouncementEdited.new(event_id:, body: body.value)
  end
end
