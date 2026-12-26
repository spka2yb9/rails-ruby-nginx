class AnnouncementRepository
  def find(event_id)
    record = AnnouncementRecord.find_by(event_id:)
    body = AnnouncementBody.new(record.body) if record
    Announcement.new(event_id:, body:)
  end

  def save(announcement)
    record = AnnouncementRecord.find_or_initialize_by(event_id: announcement.event_id)
    record.update!(body: announcement.body.value)
  end
end
