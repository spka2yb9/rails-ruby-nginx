class EditAnnouncementHandler
  def initialize(repository: AnnouncementRepository.new, bus: EventBus)
    @repository = repository
    @bus = bus
  end

  def call(command)
    announcement = @repository.find(command.event_id)
    announcement.edit(body: AnnouncementBody.new(command.body))
    @repository.save(announcement)
    announcement.events.each { |event| @bus.publish(event) }
  end
end
